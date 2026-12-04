"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { API_URL, getToken, alertApi, sosApi, realtimeApi } from "@/lib/api";
import { KEYS, useLocalState } from "@/lib/storage";
import { distanceKm } from "@/lib/geo";
import { useLocation } from "@/lib/location";
import { useToast } from "@/lib/toast";
import { useAuth } from "@/lib/auth";
import { initAlertSound, playSiren, showAlertNotification } from "@/lib/siren";
import { registerPush } from "@/lib/push";

const PUSHER_KEY = process.env.NEXT_PUBLIC_PUSHER_KEY || "";
const PUSHER_CLUSTER = process.env.NEXT_PUBLIC_PUSHER_CLUSTER || "ap2";
const PUSHER_HOST = process.env.NEXT_PUBLIC_PUSHER_HOST || "";
const PUSHER_PORT = process.env.NEXT_PUBLIC_PUSHER_PORT
  ? Number(process.env.NEXT_PUBLIC_PUSHER_PORT)
  : undefined;

const VOLUNTEER_HEARTBEAT_MS = 45_000;
const FALLBACK_POLL_MS = 20_000;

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
 * App-wide serverless realtime SOS beacon powered by Pusher Channels +
 * Next.js Route Handlers (with automatic REST polling fallback when Pusher
 * keys are not configured). Uses ONLY real GPS coordinates when sharing
 * responder presence or sending an SOS.
 */
export function BeaconProvider({ children }) {
  const { push } = useToast();
  const { gpsCoords } = useLocation();
  const { user, status } = useAuth();
  const pusherRef = useRef(null);
  const socketIdRef = useRef(null);
  const coordsRef = useRef(gpsCoords);
  const activeAlertRef = useRef(null);
  const [connected, setConnected] = useState(false);
  const [incomingAlert, setIncomingAlert] = useState(null);
  const [recentAlerts, setRecentAlerts] = useState([]);
  const [onlineVolunteers, setOnlineVolunteers] = useState([]);
  const [sosStage, setSosStage] = useState(null);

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
      pusherRef.current?.disconnect();
      pusherRef.current = null;
      socketIdRef.current = null;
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
    const refreshSnapshots = () => {
      alertApi
        .list()
        .then((r) => {
          if (!cancelled) setRecentAlerts(r.alerts || []);
        })
        .catch(() => {});
      realtimeApi
        .listVolunteers()
        .then((r) => {
          if (!cancelled) {
            setOnlineVolunteers(
              (Array.isArray(r.volunteers) ? r.volunteers : []).filter(
                (v) => v.userId !== user.id
              )
            );
          }
        })
        .catch(() => {});
    };

    refreshSnapshots();

    // If Pusher is not configured (e.g. local dev without keys), keep full REST
    // SOS functionality active with lightweight visibility-gated polling.
    if (!PUSHER_KEY) {
      queueMicrotask(() => {
        if (!cancelled) setConnected(true);
      });
      const pollTimer = setInterval(() => {
        if (typeof document !== "undefined" && document.visibilityState === "visible") {
          refreshSnapshots();
        }
      }, FALLBACK_POLL_MS);
      return () => {
        cancelled = true;
        clearInterval(pollTimer);
      };
    }

    let activePusher = null;

    import("pusher-js")
      .then(({ default: Pusher }) => {
        if (cancelled) return;

        const token = getToken();
        const pusherOpts = {
          cluster: PUSHER_CLUSTER,
          channelAuthorization: {
            endpoint: `${API_URL}/api/realtime/auth`,
            transport: "ajax",
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          },
        };
        if (PUSHER_HOST) {
          pusherOpts.wsHost = PUSHER_HOST;
          if (PUSHER_PORT) {
            pusherOpts.wsPort = PUSHER_PORT;
            pusherOpts.wssPort = PUSHER_PORT;
          }
          pusherOpts.forceTLS = process.env.NEXT_PUBLIC_PUSHER_USE_TLS !== "false";
          pusherOpts.enabledTransports = ["ws", "wss"];
        }

        const pusher = new Pusher(PUSHER_KEY, pusherOpts);
        activePusher = pusher;
        pusherRef.current = pusher;

        pusher.connection.bind("connected", () => {
          socketIdRef.current = pusher.connection.socket_id || null;
          if (!cancelled) setConnected(true);
        });
        pusher.connection.bind("disconnected", () => {
          socketIdRef.current = null;
          if (!cancelled) setConnected(false);
        });
        pusher.connection.bind("unavailable", () => {
          socketIdRef.current = null;
          if (!cancelled) setConnected(false);
        });

        const authedCh = pusher.subscribe("private-authed");
        const userCh = pusher.subscribe(`private-user-${user.id}`);

        authedCh.bind("volunteers:update", (list) => {
          setOnlineVolunteers(
            (Array.isArray(list) ? list : []).filter((v) => v.userId !== user.id)
          );
        });
        authedCh.bind("sos:alert", (alert) => {
          const where = describe(alert);
          setIncomingAlert({ ...alert, where, receivedAt: Date.now() });
          setRecentAlerts((list) =>
            [alert, ...list.filter((a) => a.id !== alert.id)].slice(0, 50)
          );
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
        authedCh.bind("sos:responded", ({ id, responder } = {}) => {
          if (!id || !responder) return;
          setRecentAlerts((list) =>
            list.map((a) => (a.id === id ? withResponder(a, responder) : a))
          );
          setIncomingAlert((cur) =>
            cur && cur.id === id ? withResponder(cur, responder) : cur
          );
        });
        authedCh.bind("sos:cancel", ({ id } = {}) => {
          if (!id) return;
          setRecentAlerts((list) => list.filter((a) => a.id !== id));
          setIncomingAlert((cur) => (cur && cur.id === id ? null : cur));
        });

        userCh.bind("sos:stage", (info) => {
          if (info) setSosStage(info);
        });
        userCh.bind("sos:responder-incoming", ({ responder } = {}) => {
          push({
            variant: "success",
            title: "🚑 Help is on the way",
            body: `${responder?.name || "A volunteer"} is responding to your SOS and is incoming.`,
          });
        });
        userCh.bind("alert:incoming", ({ title, body } = {}) => {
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
        userCh.bind("card:scanned", () => {
          push({
            variant: "info",
            title: "Health ID Scanned",
            body: "Someone just viewed your public emergency Health ID QR card.",
            href: "/profile",
            actionLabel: "View",
          });
        });
        userCh.bind("vital:alert", ({ vital, memberName } = {}) => {
          push({
            variant: "emergency",
            title: memberName ? `Urgent Vital: ${memberName}` : "High-Risk Vital Logged",
            body: vital?.riskReason || "Please review and contact your family member.",
            href: "/family",
            actionLabel: "Open",
          });
        });
        userCh.bind("care:joined", ({ memberName, relation } = {}) => {
          push({
            variant: "success",
            title: "Care Circle Joined",
            body: `${memberName || "A family member"} joined your Care Circle${relation ? ` (${relation})` : ""}.`,
            href: "/family",
            actionLabel: "Open",
          });
        });
        userCh.bind("care:checkin", ({ name, checkIn } = {}) => {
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
        userCh.bind("blood:urgent", ({ request } = {}) => {
          if (!request) return;
          push({
            variant: "emergency",
            title: `Urgent ${request.bloodGroup} Blood Needed`,
            body: `${request.unitsNeeded || 1} unit(s) at ${request.hospitalName} (${request.area})`,
            href: `/blood/${request.id}`,
            actionLabel: "Respond",
          });
        });
        userCh.bind("blood:pledged", ({ requestId, donorName, bloodGroup } = {}) => {
          push({
            variant: "success",
            title: `Blood Donor Pledged (${bloodGroup || ""})`,
            body: `${donorName || "A volunteer"} pledged to donate for your request.`,
            href: requestId ? `/blood/${requestId}` : "/community",
            actionLabel: "View",
          });
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (activePusher) {
        activePusher.unsubscribe("private-authed");
        activePusher.unsubscribe(`private-user-${user.id}`);
        activePusher.disconnect();
      }
      pusherRef.current = null;
      socketIdRef.current = null;
    };
  }, [status, user?.id, push, describe]);

  // Announce / heartbeat / withdraw volunteer availability ONLY when real GPS exists.
  useEffect(() => {
    if (status !== "authed" || !user?.id) return;

    const goOfflineKeepalive = () => {
      const token = getToken();
      const headers = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;
      fetch(`${API_URL}/api/realtime/volunteer`, {
        method: "POST",
        headers,
        credentials: API_URL ? "include" : "same-origin",
        body: JSON.stringify({ online: false }),
        keepalive: true,
      }).catch(() => {});
    };

    if (!optedIn) {
      realtimeApi.setVolunteerPresence({ online: false }).catch(() => {});
      return;
    }

    if (typeof gpsCoords?.lat !== "number" || typeof gpsCoords?.lng !== "number") {
      realtimeApi.setVolunteerPresence({ online: false }).catch(() => {});
      push({
        variant: "info",
        title: "GPS needed for responder mode",
        body: "Share your location so nearby SOS alerts can calculate distance accurately.",
      });
      return;
    }

    const sendHeartbeat = () => {
      realtimeApi
        .setVolunteerPresence({ online: true, lat: gpsCoords.lat, lng: gpsCoords.lng })
        .catch(() => {});
    };

    sendHeartbeat();
    const timer = setInterval(sendHeartbeat, VOLUNTEER_HEARTBEAT_MS);
    window.addEventListener("pagehide", goOfflineKeepalive);

    return () => {
      clearInterval(timer);
      window.removeEventListener("pagehide", goOfflineKeepalive);
    };
  }, [optedIn, gpsCoords, status, user?.id, push]);

  const activate = useCallback(
    async ({ lat, lng, reason, area, radiusKm = 5 }) => {
      const oLat = typeof lat === "number" ? lat : null;
      const oLng = typeof lng === "number" ? lng : null;
      try {
        const ack = await sosApi.activate({
          lat: oLat,
          lng: oLng,
          reason,
          area,
          radiusKm,
          ...(socketIdRef.current ? { socketId: socketIdRef.current } : {}),
        });
        activeAlertRef.current = ack?.alert?.id || null;
        if (ack?.stage) {
          setSosStage({
            id: ack?.alert?.id,
            stage: ack.stage,
            reachedCount: ack.reachedCount,
          });
        }
        return ack;
      } catch (err) {
        if (err?.status === 401) {
          push({
            variant: "emergency",
            title: "SOS unavailable",
            body: "Sign in to broadcast a live SOS beacon. For immediate help call 999.",
          });
        }
        return { reachedCount: 0, offline: !err?.status };
      }
    },
    [push]
  );

  const cancel = useCallback(() => {
    const id = activeAlertRef.current;
    activeAlertRef.current = null;
    setSosStage(null);
    if (!id) return;
    sosApi.cancel(id).catch(() => {});
    setRecentAlerts((list) => list.filter((a) => a.id !== id));
    setIncomingAlert((cur) => (cur && cur.id === id ? null : cur));
  }, []);

  const clearAlert = useCallback(() => setIncomingAlert(null), []);

  const respond = useCallback(
    (id) => {
      if (!id || !user?.id) return;
      const me = {
        userId: user.id,
        name: user.name || "A responder",
        at: new Date().toISOString(),
      };
      setRecentAlerts((list) =>
        list.map((a) => (a.id === id ? withResponder(a, me) : a))
      );
      setIncomingAlert((cur) =>
        cur && cur.id === id ? withResponder(cur, me) : cur
      );
      sosApi.respond(id).catch(() => {});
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
