"use client";

import { io } from "socket.io-client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { API_URL, getToken, alertApi } from "@/lib/api";
import { KEYS, useLocalState } from "@/lib/storage";
import { distanceKm } from "@/lib/geo";
import { useLocation } from "@/lib/location";
import { useToast } from "@/lib/toast";
import { useAuth } from "@/lib/auth";
import { initAlertSound, playSiren, showAlertNotification } from "@/lib/siren";
import { registerPush } from "@/lib/push";

function withResponder(alert, responder) {
  if (!alert || !responder) return alert;
  const existing = Array.isArray(alert.responders) ? alert.responders : [];
  if (
    responder.userId &&
    existing.some((r) => r.userId && r.userId === responder.userId)
  ) {
    return alert;
  }
  return { ...alert, responders: [...existing, responder] };
}

const BeaconContext = createContext(null);

/**
 * App-wide realtime SOS beacon. Uses ONLY real GPS coordinates when sharing
 * responder presence or sending an SOS — never spoofs fallback coordinates.
 */
export function BeaconProvider({ children }) {
  const { push } = useToast();
  const { gpsCoords } = useLocation();
  const { user, status } = useAuth();
  const socketRef = useRef(null);
  const coordsRef = useRef(gpsCoords);
  const activeAlertRef = useRef(null);
  const [connected, setConnected] = useState(false);
  const [incomingAlert, setIncomingAlert] = useState(null);
  const [recentAlerts, setRecentAlerts] = useState([]);
  const [onlineVolunteers, setOnlineVolunteers] = useState([]);
  const [sosStage, setSosStage] = useState(null);
  const selfIdRef = useRef(null);

  const [optedIn] = useLocalState(KEYS.community + ":volunteerOptIn", false);

  useEffect(() => {
    coordsRef.current = gpsCoords;
  }, [gpsCoords]);
  const optedInRef = useRef(optedIn);
  useEffect(() => {
    optedInRef.current = optedIn;
  }, [optedIn]);

  useEffect(() => {
    initAlertSound();
    if (user) registerPush();
    const onReady = () => registerPush();
    window.addEventListener("healthos:push-ready", onReady);

    const onSwMessage = (e) => {
      if (e?.data?.type === "healthos:push-siren") playSiren();
    };
    navigator.serviceWorker?.addEventListener?.("message", onSwMessage);

    return () => {
      window.removeEventListener("healthos:push-ready", onReady);
      navigator.serviceWorker?.removeEventListener?.("message", onSwMessage);
    };
  }, [user]);

  const describe = useCallback((alert) => {
    const here = coordsRef.current;
    if (here && typeof alert.lat === "number" && typeof alert.lng === "number") {
      const km = distanceKm([here.lat, here.lng], [alert.lat, alert.lng]);
      return km < 1 ? "less than 1 km away" : `${km.toFixed(1)} km away`;
    }
    return alert.area ? `in ${alert.area}` : "in your network";
  }, []);

  useEffect(() => {
    if (status !== "authed" || !user?.id) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      selfIdRef.current = null;
      queueMicrotask(() => {
        setConnected(false);
        setRecentAlerts([]);
        setIncomingAlert(null);
        setOnlineVolunteers([]);
        setSosStage(null);
      });
      return;
    }

    let cancelled = false;
    alertApi
      .list()
      .then((r) => {
        if (!cancelled) setRecentAlerts(r.alerts || []);
      })
      .catch(() => {});

    const socket = io(API_URL, {
      auth: { token: getToken() },
      autoConnect: true,
      reconnectionAttempts: 5,
      timeout: 5000,
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      selfIdRef.current = socket.id;
      setConnected(true);
    });
    socket.on("disconnect", () => {
      setConnected(false);
      setOnlineVolunteers([]);
    });
    socket.on("volunteers:update", (list) => {
      setOnlineVolunteers(
        (Array.isArray(list) ? list : []).filter((v) => v.id !== selfIdRef.current)
      );
    });
    socket.on("sos:stage", (info) => {
      if (info) setSosStage(info);
    });
    socket.on("sos:error", (err) => {
      push({
        variant: "emergency",
        title: "SOS unavailable",
        body: err?.error || "Could not send live SOS beacon.",
      });
    });
    socket.on("sos:alert", (alert) => {
      const where = describe(alert);
      setIncomingAlert({ ...alert, where, receivedAt: Date.now() });
      setRecentAlerts((list) => [alert, ...list.filter((a) => a.id !== alert.id)].slice(0, 50));
      push({
        variant: "emergency",
        title: "🚨 Emergency alert",
        body: `${alert.victim} needs help — ${alert.reason} · ${where}.`,
        href: "/emergency#live-map",
        actionLabel: "Respond",
      });
      if (optedInRef.current) {
        playSiren();
        showAlertNotification(
          "🚨 Emergency alert",
          `${alert.victim} needs help — ${alert.reason} · ${where}.`
        );
      }
    });
    socket.on("sos:responded", ({ id, responder } = {}) => {
      if (!id || !responder) return;
      setRecentAlerts((list) =>
        list.map((a) => (a.id === id ? withResponder(a, responder) : a))
      );
      setIncomingAlert((cur) => (cur && cur.id === id ? withResponder(cur, responder) : cur));
    });
    socket.on("sos:responder-incoming", ({ responder } = {}) => {
      push({
        variant: "success",
        title: "🚑 Help is on the way",
        body: `${responder?.name || "A volunteer"} is responding to your SOS and is incoming.`,
      });
    });
    socket.on("alert:incoming", ({ title, body } = {}) => {
      push({
        variant: "emergency",
        title: title || "🚨 Emergency alert",
        body: body || "An emergency alert was triggered.",
        href: "/emergency",
        actionLabel: "Open",
      });
      playSiren();
      showAlertNotification(
        title || "🚨 Emergency alert",
        body || "An emergency alert was triggered."
      );
    });
    socket.on("sos:cancel", ({ id } = {}) => {
      if (!id) return;
      setRecentAlerts((list) => list.filter((a) => a.id !== id));
      setIncomingAlert((cur) => (cur && cur.id === id ? null : cur));
    });
    socket.on("card:scanned", () => {
      push({
        variant: "info",
        title: "Health ID Scanned",
        body: "Someone just viewed your public emergency Health ID QR card.",
        href: "/profile",
        actionLabel: "View",
      });
    });
    socket.on("vital:alert", ({ vital, memberName } = {}) => {
      push({
        variant: "emergency",
        title: memberName ? `Urgent Vital: ${memberName}` : "High-Risk Vital Logged",
        body: vital?.riskReason || "Please review and contact your family member.",
        href: "/family",
        actionLabel: "Open",
      });
    });
    socket.on("care:checkin", ({ name, checkIn } = {}) => {
      const urgent = checkIn?.status && checkIn.status !== "ok";
      push({
        variant: urgent ? "emergency" : "success",
        title: `Care Circle · ${name || "Member"}`,
        body:
          checkIn?.status === "need_help"
            ? `Requested help${checkIn.note ? `: ${checkIn.note}` : ""}`
            : checkIn?.status === "unwell"
            ? `Feeling unwell${checkIn.note ? `: ${checkIn.note}` : ""}`
            : `Checked in: I'm Okay`,
        href: "/family",
        actionLabel: "Open",
      });
    });
    socket.on("blood:urgent", ({ request } = {}) => {
      if (!request) return;
      push({
        variant: "emergency",
        title: `Urgent ${request.bloodGroup} Blood Needed`,
        body: `${request.unitsNeeded || 1} unit(s) at ${request.hospitalName} (${request.area})`,
        href: `/blood/${request.id}`,
        actionLabel: "Respond",
      });
    });
    socket.on("blood:pledged", ({ requestId, donorName, bloodGroup } = {}) => {
      push({
        variant: "success",
        title: `Blood Donor Pledged (${bloodGroup || ""})`,
        body: `${donorName || "A volunteer"} pledged to donate for your request.`,
        href: requestId ? `/blood/${requestId}` : "/community",
        actionLabel: "View",
      });
    });

    return () => {
      cancelled = true;
      socket.disconnect();
      socketRef.current = null;
    };
  }, [status, user?.id, push, describe]);

  // Announce / withdraw volunteer availability ONLY when real GPS exists.
  useEffect(() => {
    const socket = socketRef.current;
    if (!socket || status !== "authed" || !connected) return;
    if (optedIn) {
      if (typeof gpsCoords?.lat === "number" && typeof gpsCoords?.lng === "number") {
        socket.emit("volunteer:online", { lat: gpsCoords.lat, lng: gpsCoords.lng });
      } else {
        socket.emit("volunteer:offline");
        push({
          variant: "info",
          title: "GPS needed for responder mode",
          body: "Share your location so nearby SOS alerts can calculate distance accurately.",
        });
      }
    } else {
      socket.emit("volunteer:offline");
    }
  }, [optedIn, gpsCoords, connected, status, push]);

  const activate = useCallback(({ lat, lng, reason, area, radiusKm = 5 }) => {
    return new Promise((resolve) => {
      const socket = socketRef.current;
      if (!socket || !socket.connected)
        return resolve({ reachedCount: 0, offline: true });
      const oLat = typeof lat === "number" ? lat : null;
      const oLng = typeof lng === "number" ? lng : null;
      socket.emit("sos:activate", { lat: oLat, lng: oLng, reason, area, radiusKm });
      let done = false;
      socket.once("sos:ack", (ack) => {
        done = true;
        activeAlertRef.current = ack?.alert?.id || null;
        if (ack?.stage) {
          setSosStage({ id: ack?.alert?.id, stage: ack.stage, reachedCount: ack.reachedCount });
        }
        resolve(ack);
      });
      setTimeout(() => {
        if (!done) resolve({ reachedCount: 0, timeout: true });
      }, 4000);
    });
  }, []);

  const cancel = useCallback(() => {
    const id = activeAlertRef.current;
    activeAlertRef.current = null;
    setSosStage(null);
    if (!id) return;
    const socket = socketRef.current;
    if (socket && socket.connected) socket.emit("sos:cancel", { id });
    setRecentAlerts((list) => list.filter((a) => a.id !== id));
    setIncomingAlert((cur) => (cur && cur.id === id ? null : cur));
  }, []);

  const clearAlert = useCallback(() => setIncomingAlert(null), []);

  const respond = useCallback(
    (id) => {
      if (!id || !user?.id) return;
      const socket = socketRef.current;
      const me = {
        userId: user.id,
        name: user.name || "A responder",
        at: new Date().toISOString(),
      };
      setRecentAlerts((list) => list.map((a) => (a.id === id ? withResponder(a, me) : a)));
      setIncomingAlert((cur) => (cur && cur.id === id ? withResponder(cur, me) : cur));
      if (socket && socket.connected) socket.emit("sos:respond", { id });
    },
    [user]
  );

  const value = {
    connected,
    activate,
    cancel,
    respond,
    incomingAlert,
    clearAlert,
    recentAlerts,
    onlineVolunteers,
    sosStage,
  };
  return (
    <BeaconContext.Provider value={value}>{children}</BeaconContext.Provider>
  );
}

export function useBeaconContext() {
  const ctx = useContext(BeaconContext);
  if (!ctx) throw new Error("useBeaconContext must be used within BeaconProvider");
  return ctx;
}
