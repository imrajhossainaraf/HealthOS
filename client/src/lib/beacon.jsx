"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  API_URL,
  getToken,
  alertApi,
  notificationApi,
  realtimeApi,
  reminderApi,
  sosApi,
  storeApi,
  userApi,
} from "@/lib/api";
import { KEYS, useLocalState, writeStorage } from "@/lib/storage";
import { distanceKm } from "@/lib/geo";
import { useLocation } from "@/lib/location";
import { useToast } from "@/lib/toast";
import { useAuth } from "@/lib/auth";
import { initAlertSound, playSiren, showAlertNotification } from "@/lib/siren";
import {
  enablePushWithPermission,
  initPwaLifecycle,
  isStandalonePwa,
  registerPush,
} from "@/lib/push";

const PUSHER_KEY = process.env.NEXT_PUBLIC_PUSHER_KEY || "";
const PUSHER_CLUSTER = process.env.NEXT_PUBLIC_PUSHER_CLUSTER || "ap2";
const PUSHER_HOST = process.env.NEXT_PUBLIC_PUSHER_HOST || "";
const PUSHER_PORT = process.env.NEXT_PUBLIC_PUSHER_PORT
  ? Number(process.env.NEXT_PUBLIC_PUSHER_PORT)
  : undefined;

const VOLUNTEER_HEARTBEAT_MS = 45_000;
const FALLBACK_POLL_MS = 15_000;
const SOS_LOC_MIN_INTERVAL_MS = 8_000;
const SOS_LOC_MIN_DISTANCE_KM = 0.015; // 15 meters
const REMINDER_POLL_MS = 60_000;

function upsertResponder(alert, responder) {
  if (!alert || !responder) return alert;
  const existing = Array.isArray(alert.responders) ? alert.responders : [];
  if (!responder.userId) {
    return { ...alert, responders: [...existing, responder] };
  }
  const idx = existing.findIndex((r) => r.userId && r.userId === responder.userId);
  if (idx === -1) {
    return { ...alert, responders: [...existing, responder] };
  }
  const merged = { ...existing[idx], ...responder };
  const next = [...existing];
  next[idx] = merged;
  return { ...alert, responders: next };
}

function patchResponderLocation(alert, payload) {
  if (!alert || !payload?.id || !payload?.responder || alert.id !== payload.id) return alert;
  return upsertResponder(alert, payload.responder);
}

function patchAlertLocation(alert, loc) {
  if (!alert || !loc || alert.id !== loc.id) return alert;
  return {
    ...alert,
    lat: loc.lat,
    lng: loc.lng,
    accuracy: loc.accuracy ?? alert.accuracy ?? null,
    locationUpdatedAt: loc.locationUpdatedAt || new Date().toISOString(),
  };
}

const BeaconContext = createContext(null);

/**
 * App-wide serverless realtime SOS beacon, live GPS streamer, and unified
 * Navbar Notification Center store powered by Pusher Channels + Next.js Route
 * Handlers (with automatic REST polling fallback when Pusher keys are unset).
 */
export function BeaconProvider({ children }) {
  const { push } = useToast();
  const { gpsCoords, liveFix, startLiveWatch, stopLiveWatch } = useLocation();
  const { user, status } = useAuth();
  const pusherRef = useRef(null);
  const socketIdRef = useRef(null);
  const coordsRef = useRef(gpsCoords);
  const activeAlertRef = useRef(null);
  const lastLocPushRef = useRef({ at: 0, lat: null, lng: null });
  const lastResponderPushRef = useRef({ at: 0, lat: null, lng: null, key: "" });

  const [connected, setConnected] = useState(false);
  const [incomingAlert, setIncomingAlert] = useState(null);
  const [myActiveAlert, setMyActiveAlert] = useState(null);
  const [recentAlerts, setRecentAlerts] = useState([]);
  const [onlineVolunteers, setOnlineVolunteers] = useState([]);
  const [sosStage, setSosStage] = useState(null);

  // Unified Navbar Notification Center state
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadUrgentCount, setUnreadUrgentCount] = useState(0);

  const [optedIn] = useLocalState(KEYS.community + ":volunteerOptIn", false);

  useEffect(() => {
    coordsRef.current = gpsCoords;
  }, [gpsCoords]);
  const optedInRef = useRef(optedIn);
  useEffect(() => {
    optedInRef.current = optedIn;
  }, [optedIn]);

  const refreshNotifications = useCallback(async () => {
    if (status !== "authed" || !user?.id) return;
    try {
      const res = await notificationApi.list({ limit: 40 });
      setNotifications(res.notifications || []);
      setUnreadCount(Number(res.unreadCount) || 0);
      setUnreadUrgentCount(Number(res.unreadUrgentCount) || 0);
    } catch {
      /* offline or unavailable */
    }
  }, [status, user?.id]);

  const markNotificationRead = useCallback(async (id) => {
    if (!id) return;
    setNotifications((list) =>
      list.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
    try {
      const res = await notificationApi.markRead(id);
      if (typeof res?.unreadCount === "number") setUnreadCount(res.unreadCount);
      if (typeof res?.unreadUrgentCount === "number") {
        setUnreadUrgentCount(res.unreadUrgentCount);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((list) => list.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
    setUnreadUrgentCount(0);
    try {
      await notificationApi.markAllRead();
    } catch {
      /* ignore */
    }
  }, []);

  const deleteNotification = useCallback(async (id) => {
    if (!id) return;
    setNotifications((list) => list.filter((n) => n.id !== id));
    try {
      const res = await notificationApi.remove(id);
      if (typeof res?.unreadCount === "number") setUnreadCount(res.unreadCount);
      if (typeof res?.unreadUrgentCount === "number") {
        setUnreadUrgentCount(res.unreadUrgentCount);
      }
    } catch {
      /* ignore */
    }
  }, []);

  // PWA Service Worker + Web Push + Timezone sync
  useEffect(() => {
    initAlertSound();
    initPwaLifecycle();

    const syncPush = ({ forceWelcome = false } = {}) => {
      if (status !== "authed" || !user?.id) return;
      const welcomeKey = `healthos:pwa-welcome:${user.id}`;
      let shouldWelcome = forceWelcome;
      if (!shouldWelcome && isStandalonePwa()) {
        try {
          shouldWelcome = !window.localStorage.getItem(welcomeKey);
        } catch {
          shouldWelcome = false;
        }
      }
      registerPush({ sendWelcome: shouldWelcome }).then((res) => {
        if (res?.ok && shouldWelcome) {
          try {
            window.localStorage.setItem(welcomeKey, new Date().toISOString());
          } catch {
            /* ignore */
          }
        }
      });
    };

    const promptPushEnableToast = (title, body) => {
      push({
        variant: "success",
        title,
        body,
        duration: 15000,
        actionLabel: "Enable Push Alerts",
        onAction: () => {
          enablePushWithPermission({ sendWelcome: true }).then((res) => {
            if (res?.ok) {
              try {
                if (user?.id) {
                  window.localStorage.setItem(
                    `healthos:pwa-welcome:${user.id}`,
                    new Date().toISOString()
                  );
                }
              } catch {
                /* ignore */
              }
              push({
                variant: "success",
                title: "Push Alerts Active",
                body: res.welcomeSent
                  ? "Confirmation notification sent! You'll get Family Care Circle, Medicine & SOS alerts even when the app is closed."
                  : "Push alerts are now active on this device.",
              });
            } else if (res?.reason === "denied") {
              push({
                variant: "emergency",
                title: "Notifications Blocked",
                body: "Allow notifications for HealthORE in your device/browser settings to receive background alerts.",
              });
            }
          });
        },
      });
    };

    if (status === "authed" && user?.id) {
      syncPush();
      // Sync user's browser IANA timezone once per session so medicine reminders fire in local time.
      try {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        const tzKey = `healthos:tz-synced:${user.id}`;
        if (tz && window.sessionStorage.getItem(tzKey) !== tz) {
          window.sessionStorage.setItem(tzKey, tz);
          userApi.updateTimezone(tz).catch(() => {});
        }
      } catch {
        /* ignore */
      }

      if (
        isStandalonePwa() &&
        "Notification" in window &&
        "PushManager" in window &&
        Notification.permission === "default"
      ) {
        const promptKey = `healthos:pwa-prompted:${user.id}`;
        let alreadyPrompted = false;
        try {
          alreadyPrompted = Boolean(window.sessionStorage.getItem(promptKey));
          if (!alreadyPrompted) window.sessionStorage.setItem(promptKey, "1");
        } catch {
          alreadyPrompted = false;
        }
        if (!alreadyPrompted) {
          promptPushEnableToast(
            "Turn On HealthORE Push Alerts",
            "Enable notifications so Family Care Circle check-ins, medicine reminders, and SOS dispatches reach this installed app."
          );
        }
      }
    }

    const onReady = () => syncPush();
    const onPwaInstalled = () => {
      if (status !== "authed" || !user?.id) return;
      if ("Notification" in window && Notification.permission === "granted") {
        syncPush({ forceWelcome: true });
      } else if ("Notification" in window && Notification.permission === "default") {
        promptPushEnableToast(
          "HealthORE App Installed",
          "Tap Enable Push Alerts so Family Care Circle, medicine reminders, and SOS alerts wake this device."
        );
      }
    };

    window.addEventListener("healthos:push-ready", onReady);
    window.addEventListener("healthos:pwa-installed", onPwaInstalled);

    const onSwMessage = (e) => {
      if (e?.data?.type === "healthos:push-siren") playSiren();
      if (e?.data?.type === "healthos:push-resubscribe") syncPush();
    };
    navigator.serviceWorker?.addEventListener?.("message", onSwMessage);

    return () => {
      window.removeEventListener("healthos:push-ready", onReady);
      window.removeEventListener("healthos:pwa-installed", onPwaInstalled);
      navigator.serviceWorker?.removeEventListener?.("message", onSwMessage);
    };
  }, [status, user?.id, push]);

  const describe = useCallback((alert) => {
    const here = coordsRef.current;
    if (here && typeof alert.lat === "number" && typeof alert.lng === "number") {
      const km = distanceKm([here.lat, here.lng], [alert.lat, alert.lng]);
      return km < 1 ? "less than 1 km away" : `${km.toFixed(1)} km away`;
    }
    return alert.area ? `in ${alert.area}` : "in your network";
  }, []);

  // Live GPS streaming whenever the signed-in user has an ongoing SOS OR is actively responding.
  const myActiveAlertId = myActiveAlert?.status === "active" ? myActiveAlert.id : null;
  const respondingAlertIds = useMemo(() => {
    if (!user?.id) return [];
    return recentAlerts
      .filter(
        (a) =>
          a.status === "active" &&
          a.userId !== user.id &&
          Array.isArray(a.responders) &&
          a.responders.some((r) => r.userId === user.id)
      )
      .map((a) => a.id);
  }, [recentAlerts, user]);
  const respondingAlertKey = respondingAlertIds.join(",");
  const needsLiveGps = Boolean(myActiveAlertId || respondingAlertIds.length > 0);

  useEffect(() => {
    if (!needsLiveGps) {
      stopLiveWatch();
      lastLocPushRef.current = { at: 0, lat: null, lng: null };
      lastResponderPushRef.current = { at: 0, lat: null, lng: null, key: "" };
      return;
    }
    startLiveWatch();
    return () => stopLiveWatch();
  }, [needsLiveGps, startLiveWatch, stopLiveWatch]);

  useEffect(() => {
    if (!myActiveAlertId || !liveFix || typeof liveFix.lat !== "number") return;
    const now = Date.now();
    const prev = lastLocPushRef.current;
    const elapsed = now - prev.at;
    const movedKm =
      prev.lat !== null && prev.lng !== null
        ? distanceKm([prev.lat, prev.lng], [liveFix.lat, liveFix.lng])
        : 999;

    if (elapsed < SOS_LOC_MIN_INTERVAL_MS && movedKm < SOS_LOC_MIN_DISTANCE_KM) return;
    lastLocPushRef.current = { at: now, lat: liveFix.lat, lng: liveFix.lng };

    sosApi
      .updateLocation(myActiveAlertId, {
        lat: liveFix.lat,
        lng: liveFix.lng,
        accuracy: liveFix.accuracy ?? null,
        heading: liveFix.heading ?? null,
        speed: liveFix.speed ?? null,
      })
      .then((res) => {
        if (res?.location) {
          setMyActiveAlert((cur) => patchAlertLocation(cur, res.location));
          setRecentAlerts((list) => list.map((a) => patchAlertLocation(a, res.location)));
        }
      })
      .catch(() => {});
  }, [myActiveAlertId, liveFix]);

  useEffect(() => {
    if (!respondingAlertKey || !liveFix || typeof liveFix.lat !== "number") return;
    const ids = respondingAlertKey.split(",").filter(Boolean);
    if (!ids.length) return;
    const now = Date.now();
    const prev = lastResponderPushRef.current;
    const elapsed = now - prev.at;
    const movedKm =
      prev.lat !== null && prev.lng !== null
        ? distanceKm([prev.lat, prev.lng], [liveFix.lat, liveFix.lng])
        : 999;
    const keyChanged = prev.key !== respondingAlertKey;

    if (!keyChanged && elapsed < SOS_LOC_MIN_INTERVAL_MS && movedKm < SOS_LOC_MIN_DISTANCE_KM) {
      return;
    }
    lastResponderPushRef.current = {
      at: now,
      lat: liveFix.lat,
      lng: liveFix.lng,
      key: respondingAlertKey,
    };

    const telemetry = {
      lat: liveFix.lat,
      lng: liveFix.lng,
      accuracy: liveFix.accuracy ?? null,
      heading: liveFix.heading ?? null,
      speed: liveFix.speed ?? null,
    };

    for (const alertId of ids) {
      sosApi
        .updateResponderLocation(alertId, telemetry)
        .then((res) => {
          if (res?.responder) {
            const payload = { id: alertId, responder: res.responder };
            setRecentAlerts((list) => list.map((a) => patchResponderLocation(a, payload)));
            setIncomingAlert((cur) => patchResponderLocation(cur, payload));
          }
        })
        .catch(() => {});
    }
  }, [respondingAlertKey, liveFix]);

  // Lightweight due-reminder safety check while the app is open (ensures localhost dev reminders
  // fire even when QStash public webhooks cannot reach localhost).
  useEffect(() => {
    if (status !== "authed" || !user?.id) return;
    const runCheck = () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      reminderApi.checkDue().catch(() => {});
    };
    runCheck();
    const timer = setInterval(runCheck, REMINDER_POLL_MS);
    return () => clearInterval(timer);
  }, [status, user?.id]);

  // Main realtime subscription + snapshot refresh lifecycle
  useEffect(() => {
    if (status !== "authed" || !user?.id) {
      pusherRef.current?.disconnect();
      pusherRef.current = null;
      socketIdRef.current = null;
      activeAlertRef.current = null;
      queueMicrotask(() => {
        setConnected(false);
        setRecentAlerts([]);
        setIncomingAlert(null);
        setMyActiveAlert(null);
        setOnlineVolunteers([]);
        setSosStage(null);
        setNotifications([]);
        setUnreadCount(0);
        setUnreadUrgentCount(0);
      });
      return;
    }

    let cancelled = false;
    const refreshSnapshots = () => {
      alertApi
        .list()
        .then((r) => {
          if (cancelled) return;
          const list = r.alerts || [];
          setRecentAlerts(list);
          const own = r.myActiveAlert || list.find((a) => a.userId === user.id && a.status === "active") || null;
          setMyActiveAlert(own);
          activeAlertRef.current = own?.id || null;
          if (own) {
            setSosStage({ id: own.id, stage: own.stage || 1, reachedCount: own.notifiedCount || 0 });
          } else {
            setSosStage(null);
          }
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
      refreshNotifications();
    };

    refreshSnapshots();

    const handleSosMapSync = (alert) => {
      if (!alert || alert.status === "cancelled") return;
      if (alert.userId === user.id) {
        setMyActiveAlert(alert);
        activeAlertRef.current = alert.id || null;
      }
      setRecentAlerts((list) =>
        [alert, ...list.filter((a) => a.id !== alert.id)].slice(0, 50)
      );
    };

    const handleSosIncoming = (alert) => {
      if (!alert) return;
      // Never show the creator's own SOS as an "incoming respondable emergency".
      if (alert.userId === user.id) {
        setMyActiveAlert(alert);
        activeAlertRef.current = alert.id || null;
        setRecentAlerts((list) =>
          [alert, ...list.filter((a) => a.id !== alert.id)].slice(0, 50)
        );
        return;
      }

      const where = describe(alert);
      setIncomingAlert({ ...alert, where, receivedAt: Date.now() });
      setRecentAlerts((list) =>
        [alert, ...list.filter((a) => a.id !== alert.id)].slice(0, 50)
      );
      push({
        variant: "emergency",
        title: `🚨 Emergency SOS: ${alert.victim}`,
        body: `${alert.reason} · ${where}.`,
        href: alert.id ? `/emergency/${alert.id}` : "/emergency#live-map",
        actionLabel: "Open SOS",
      });
      if (optedInRef.current) {
        playSiren();
        showAlertNotification(
          `🚨 Emergency SOS: ${alert.victim}`,
          `${alert.reason} · ${where}.`
        );
      }
    };

    const handleSosCancelled = (payload = {}) => {
      const { id, victim, reason } = payload;
      if (!id) return;
      let wasMyAlert = false;
      setMyActiveAlert((cur) => {
        if (cur && cur.id === id) {
          wasMyAlert = true;
          return null;
        }
        return cur;
      });
      if (activeAlertRef.current === id) {
        activeAlertRef.current = null;
        setSosStage(null);
        wasMyAlert = true;
      }

      let sawThisAlert = false;
      setRecentAlerts((list) => {
        if (list.some((a) => a.id === id && a.userId !== user.id)) sawThisAlert = true;
        return list.filter((a) => a.id !== id);
      });
      setIncomingAlert((cur) => {
        if (cur && cur.id === id) {
          sawThisAlert = true;
          return null;
        }
        return cur;
      });

      if (!wasMyAlert && (sawThisAlert || payload.direct)) {
        push({
          variant: "info",
          title: "Emergency SOS Cancelled",
          body: `${victim || "The caller"} cancelled their emergency${reason ? ` (${reason})` : ""}. No further response is needed.`,
          href: `/emergency/${id}`,
          actionLabel: "Details",
        });
      }
      refreshNotifications();
    };

    const handleSosLocation = (loc) => {
      if (!loc?.id) return;
      setRecentAlerts((list) => list.map((a) => patchAlertLocation(a, loc)));
      setIncomingAlert((cur) => patchAlertLocation(cur, loc));
      setMyActiveAlert((cur) => patchAlertLocation(cur, loc));
    };

    const handleResponderLocation = (payload) => {
      if (!payload?.id || !payload?.responder) return;
      setRecentAlerts((list) => list.map((a) => patchResponderLocation(a, payload)));
      setIncomingAlert((cur) => patchResponderLocation(cur, payload));
      setMyActiveAlert((cur) => patchResponderLocation(cur, payload));
    };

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
        authedCh.bind("sos:active", handleSosMapSync);
        authedCh.bind("sos:alert", handleSosIncoming);
        authedCh.bind("sos:location", handleSosLocation);
        authedCh.bind("sos:responder-location", handleResponderLocation);
        authedCh.bind("sos:responded", ({ id, responder } = {}) => {
          if (!id || !responder) return;
          setRecentAlerts((list) =>
            list.map((a) => (a.id === id ? upsertResponder(a, responder) : a))
          );
          setIncomingAlert((cur) =>
            cur && cur.id === id ? upsertResponder(cur, responder) : cur
          );
          setMyActiveAlert((cur) =>
            cur && cur.id === id ? upsertResponder(cur, responder) : cur
          );
        });
        authedCh.bind("sos:cancel", (payload) => handleSosCancelled(payload));

        // Priority 1 family alerts & direct updates on private user channel
        userCh.bind("sos:alert", handleSosIncoming);
        userCh.bind("sos:location", handleSosLocation);
        userCh.bind("sos:responder-location", handleResponderLocation);
        userCh.bind("sos:responded", ({ id, responder } = {}) => {
          if (!id || !responder) return;
          setMyActiveAlert((cur) =>
            cur && cur.id === id ? upsertResponder(cur, responder) : cur
          );
          setRecentAlerts((list) =>
            list.map((a) => (a.id === id ? upsertResponder(a, responder) : a))
          );
        });
        userCh.bind("sos:cancelled", (payload) =>
          handleSosCancelled({ ...(payload || {}), direct: true })
        );
        userCh.bind("sos:stage", (info) => {
          if (info) {
            setSosStage(info);
            setMyActiveAlert((cur) =>
              cur && cur.id === info.id ? { ...cur, stage: info.stage } : cur
            );
          }
        });
        userCh.bind("sos:responder-incoming", ({ id, responder } = {}) => {
          push({
            variant: "success",
            title: "🚑 Help is on the way",
            body: `${responder?.name || "A volunteer"} is responding to your SOS and is incoming.`,
            href: id ? `/emergency/${id}` : "/emergency",
            actionLabel: "View",
          });
        });
        userCh.bind("alert:incoming", ({ id, title, body, url } = {}) => {
          push({
            variant: "emergency",
            title: title || "🚨 Emergency alert",
            body: body || "An emergency alert was triggered.",
            href: url || (id ? `/emergency/${id}` : "/emergency"),
            actionLabel: "Open",
          });
          playSiren();
          showAlertNotification(
            title || "🚨 Emergency alert",
            body || "An emergency alert was triggered."
          );
        });
        userCh.bind("notification:new", ({ notification } = {}) => {
          if (!notification?.id) return;
          setNotifications((list) =>
            [notification, ...list.filter((n) => n.id !== notification.id)].slice(0, 50)
          );
          if (!notification.read) {
            setUnreadCount((c) => c + 1);
            if (notification.urgent || notification.category === "emergency") {
              setUnreadUrgentCount((c) => c + 1);
            }
          }
        });
        userCh.bind("medicine:reminder", ({ medicineName, dose, slot, meal } = {}) => {
          push({
            variant: "info",
            title: `💊 Medicine Reminder: ${medicineName || "Dose due"}`,
            body: `${dose ? `${dose} · ` : ""}${meal ? `${meal} · ` : ""}Scheduled for ${slot || "now"}.`,
            href: "/dashboard",
            actionLabel: "Mark Taken",
          });
        });
        userCh.bind("prescription:added", ({ doctorName, title } = {}) => {
          push({
            variant: "success",
            title: "New Doctor Prescription",
            body: `${doctorName || "Your doctor"} added "${title || "Prescription"}" to your medical records.`,
            href: "/docs",
            actionLabel: "View",
          });
          // Sync the new prescription immediately into localStorage Care Vault
          storeApi
            .get(KEYS.prescriptions)
            .then((r) => {
              if (Array.isArray(r?.value)) {
                writeStorage(KEYS.prescriptions, r.value, { sync: false });
              }
            })
            .catch(() => {});
          storeApi
            .get(KEYS.medHistory)
            .then((r) => {
              if (Array.isArray(r?.value)) {
                writeStorage(KEYS.medHistory, r.value, { sync: false });
              }
            })
            .catch(() => {});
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
  }, [status, user?.id, push, describe, refreshNotifications]);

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
    async ({ lat, lng, accuracy = null, reason, area, radiusKm = 5, escalationDelaySec }) => {
      const oLat = typeof lat === "number" ? lat : null;
      const oLng = typeof lng === "number" ? lng : null;
      try {
        const ack = await sosApi.activate({
          lat: oLat,
          lng: oLng,
          accuracy,
          reason,
          area,
          radiusKm,
          ...(typeof escalationDelaySec === "number" ? { escalationDelaySec } : {}),
          ...(socketIdRef.current ? { socketId: socketIdRef.current } : {}),
        });
        const alertObj = ack?.alert || null;
        activeAlertRef.current = alertObj?.id || null;
        if (alertObj) {
          setMyActiveAlert(alertObj);
          setRecentAlerts((list) =>
            [alertObj, ...list.filter((a) => a.id !== alertObj.id)].slice(0, 50)
          );
        }
        if (ack?.stage) {
          setSosStage({
            id: alertObj?.id,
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

  const cancel = useCallback(async (explicitId) => {
    const id = explicitId || activeAlertRef.current || myActiveAlert?.id;
    activeAlertRef.current = null;
    setSosStage(null);
    setMyActiveAlert(null);
    if (!id) return { ok: false };
    setRecentAlerts((list) => list.filter((a) => a.id !== id));
    setIncomingAlert((cur) => (cur && cur.id === id ? null : cur));
    try {
      return await sosApi.cancel(id);
    } catch {
      return { ok: false };
    }
  }, [myActiveAlert?.id]);

  const clearAlert = useCallback(() => setIncomingAlert(null), []);

  const respond = useCallback(
    async (id) => {
      if (!id || !user?.id) return { ok: false };
      // Strict client-side guard matching server: creator can NEVER respond to their own SOS.
      const target =
        recentAlerts.find((a) => a.id === id) ||
        (incomingAlert?.id === id ? incomingAlert : null);
      if (target?.userId === user.id || myActiveAlert?.id === id) {
        push({
          variant: "info",
          title: "Cannot respond to your own SOS",
          body: "Your SOS is ongoing. You can only cancel it from the Emergency console.",
        });
        return { ok: false };
      }
      if (target && target.status !== "active") {
        push({
          variant: "info",
          title: "SOS Cancelled",
          body: "This emergency was already cancelled and no longer accepts responses.",
        });
        return { ok: false };
      }

      const here = coordsRef.current;
      const initGeo =
        here && typeof here.lat === "number" && typeof here.lng === "number"
          ? { lat: here.lat, lng: here.lng, accuracy: here.accuracy ?? null }
          : null;
      const me = {
        userId: user.id,
        name: user.name || "A responder",
        at: new Date().toISOString(),
        status: "en_route",
        ...(initGeo
          ? {
              lat: initGeo.lat,
              lng: initGeo.lng,
              accuracy: initGeo.accuracy,
              locationUpdatedAt: new Date().toISOString(),
            }
          : {}),
      };
      setRecentAlerts((list) =>
        list.map((a) => (a.id === id ? upsertResponder(a, me) : a))
      );
      setIncomingAlert((cur) =>
        cur && cur.id === id ? upsertResponder(cur, me) : cur
      );
      try {
        const res = await sosApi.respond(id, initGeo ? { ...initGeo, status: "en_route" } : undefined);
        if (res?.responder) {
          const payload = { id, responder: res.responder };
          setRecentAlerts((list) => list.map((a) => patchResponderLocation(a, payload)));
          setIncomingAlert((cur) => patchResponderLocation(cur, payload));
        }
        return res;
      } catch (err) {
        push({
          variant: "emergency",
          title: "Could not respond",
          body: err?.message || "This SOS may have been cancelled.",
        });
        // Roll back optimistic responder update on error
        setRecentAlerts((list) =>
          list.map((a) =>
            a.id === id
              ? { ...a, responders: (a.responders || []).filter((r) => r.userId !== user.id) }
              : a
          )
        );
        return { ok: false, error: err?.message };
      }
    },
    [user, recentAlerts, incomingAlert, myActiveAlert?.id, push]
  );

  const updateResponderStatus = useCallback(
    async (id, nextStatus) => {
      if (!id || !user?.id || !nextStatus) return { ok: false };
      const here = coordsRef.current;
      const payload = {
        status: nextStatus,
        ...(here && typeof here.lat === "number" && typeof here.lng === "number"
          ? { lat: here.lat, lng: here.lng, accuracy: here.accuracy ?? null }
          : {}),
      };
      const optimistic = {
        id,
        responder: {
          userId: user.id,
          name: user.name || "Responder",
          status: nextStatus,
          ...(typeof payload.lat === "number" ? { lat: payload.lat, lng: payload.lng } : {}),
          locationUpdatedAt: new Date().toISOString(),
        },
      };
      setRecentAlerts((list) => list.map((a) => patchResponderLocation(a, optimistic)));
      setIncomingAlert((cur) => patchResponderLocation(cur, optimistic));
      try {
        const res = await sosApi.updateResponderLocation(id, payload);
        if (res?.responder) {
          const confirmed = { id, responder: res.responder };
          setRecentAlerts((list) => list.map((a) => patchResponderLocation(a, confirmed)));
          setIncomingAlert((cur) => patchResponderLocation(cur, confirmed));
        }
        return res;
      } catch (err) {
        push({
          variant: "emergency",
          title: "Status update failed",
          body: err?.message || "Could not update responder status.",
        });
        return { ok: false, error: err?.message };
      }
    },
    [user, push]
  );

  const value = {
    connected,
    activate,
    cancel,
    respond,
    updateResponderStatus,
    incomingAlert,
    myActiveAlert,
    clearAlert,
    recentAlerts,
    onlineVolunteers,
    sosStage,
    notifications,
    unreadCount,
    unreadUrgentCount,
    refreshNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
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
