"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import {
  AlertTriangle,
  Bell,
  BellRing,
  CheckCircle2,
  Download,
  Send,
  Smartphone,
} from "lucide-react";
import {
  enablePushWithPermission,
  getPushStatus,
  getPwaInstallServerSnapshot,
  getPwaInstallSnapshot,
  promptPwaInstall,
  sendTestPush,
  subscribePwaInstall,
} from "@/lib/push";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/lib/toast";
import { StatusBadge } from "@/components/ui/WorkspacePrimitives";

/**
 * Reusable PWA install + Web Push alert setup card for Family Care Circle
 * and Account & Security. Reports real browser/VAPID status and delivers an
 * immediate confirmation push when enabled or when tested.
 */
export default function PwaPushCard({ compact = false }) {
  const { status: authStatus } = useAuth();
  const { push } = useToast();

  const pwa = useSyncExternalStore(
    subscribePwaInstall,
    getPwaInstallSnapshot,
    getPwaInstallServerSnapshot
  );

  const [pushState, setPushState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const refreshStatus = useCallback(async () => {
    const next = await getPushStatus();
    setPushState(next);
    return next;
  }, []);

  useEffect(() => {
    let cancelled = false;
    getPushStatus().then((next) => {
      if (!cancelled) setPushState(next);
    });

    const onRefresh = () => {
      getPushStatus().then((next) => {
        if (!cancelled) setPushState(next);
      });
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") onRefresh();
    };

    window.addEventListener("healthos:pwa-installed", onRefresh);
    window.addEventListener("healthos:push-ready", onRefresh);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      window.removeEventListener("healthos:pwa-installed", onRefresh);
      window.removeEventListener("healthos:push-ready", onRefresh);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [authStatus]);

  const handleInstall = async () => {
    setInstalling(true);
    setFeedback(null);
    try {
      const res = await promptPwaInstall();
      if (res.outcome === "accepted") {
        setFeedback({
          tone: "success",
          text:
            pushState?.permission === "granted"
              ? "App installed! A welcome push notification is on its way to this device."
              : "App installed! Now tap Enable Push Alerts so check-ins and SOS alerts wake this device.",
        });
      }
    } finally {
      setInstalling(false);
      await refreshStatus();
    }
  };

  const handleEnablePush = async () => {
    if (authStatus !== "authed") {
      setFeedback({ tone: "warn", text: "Sign in first to link push alerts to your account." });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await enablePushWithPermission({ sendWelcome: true });
      await refreshStatus();

      if (res.ok) {
        const msg = res.welcomeSent
          ? "Push alerts enabled — a confirmation notification was just sent to this device."
          : "Push alerts enabled on this device.";
        setFeedback({ tone: "success", text: msg });
        push({
          variant: "success",
          title: "Push Alerts Active",
          body: msg,
        });
      } else if (res.reason === "ios_install_required") {
        setFeedback({
          tone: "warn",
          text: "On iPhone/iPad, tap Share → Add to Home Screen, open HealthORE from your Home Screen, then tap Enable Push Alerts.",
        });
      } else if (res.reason === "denied") {
        setFeedback({
          tone: "warn",
          text: "Notifications are blocked in browser/OS settings. Allow notifications for HealthORE and try again.",
        });
      } else if (res.reason === "server_unconfigured") {
        setFeedback({
          tone: "warn",
          text: "Web Push is not configured on the server yet (missing VAPID keys).",
        });
      } else if (res.reason === "unsupported") {
        setFeedback({
          tone: "warn",
          text: "This browser does not support Web Push notifications.",
        });
      } else if (res.reason !== "dismissed") {
        setFeedback({
          tone: "warn",
          text: res.error || "Could not activate push notifications. Please try again.",
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleTestPush = async () => {
    setTesting(true);
    setFeedback(null);
    try {
      const res = await sendTestPush();
      const msg = `Test push delivered to ${res?.sent || 1} device subscription.`;
      setFeedback({ tone: "success", text: msg });
      push({ variant: "success", title: "Test Push Sent", body: msg });
    } catch (err) {
      const msg = err?.message || "Could not send test push notification.";
      setFeedback({ tone: "warn", text: msg });
      push({ variant: "emergency", title: "Test Push Failed", body: msg });
    } finally {
      setTesting(false);
    }
  };

  const iosNeedsInstall = Boolean(pwa.iosNeedsInstall || pushState?.iosNeedsInstall);
  const isActive = Boolean(pushState?.subscribed);
  const isDenied = pushState?.permission === "denied";
  const serverOff = pushState?.supported && pushState?.serverEnabled === false;

  const statusBadge = isActive ? (
    <StatusBadge tone="emerald" dot>
      Push Active
    </StatusBadge>
  ) : iosNeedsInstall ? (
    <StatusBadge tone="amber">Add to Home Screen</StatusBadge>
  ) : isDenied ? (
    <StatusBadge tone="rose">Blocked</StatusBadge>
  ) : serverOff ? (
    <StatusBadge tone="neutral">VAPID Unset</StatusBadge>
  ) : (
    <StatusBadge tone="indigo">Setup Needed</StatusBadge>
  );

  return (
    <div
      className={
        compact
          ? "mt-4 rounded-2xl border border-black/[0.07] bg-black/[0.02] p-4 dark:border-white/[0.08] dark:bg-white/[0.025]"
          : "app-inset mb-5 p-4"
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl border ${
              isActive
                ? "border-emerald-500/25 bg-emerald-500/[0.1] text-emerald-600 dark:border-emerald-400/25 dark:text-emerald-400"
                : "border-violet-500/25 bg-violet-500/[0.08] text-violet-600 dark:border-violet-400/25 dark:text-violet-400"
            }`}
          >
            {isActive ? <BellRing className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[13.5px] font-semibold text-zinc-950 dark:text-white">
                Installed App &amp; Background Push Alerts
              </p>
              {statusBadge}
              {pwa.standalone && (
                <StatusBadge tone="blue" mono>
                  PWA Installed
                </StatusBadge>
              )}
            </div>
            <p className="mt-1 text-[12px] leading-relaxed text-zinc-500 dark:text-zinc-400">
              {iosNeedsInstall
                ? "On iPhone/iPad, tap Share → Add to Home Screen first, then open HealthORE from your Home Screen to turn on push notifications."
                : isActive
                ? "This device receives real-time push notifications for Care Circle check-ins, new members, high-risk vitals, and Stage 1 SOS alerts even when the app is closed."
                : "Install HealthORE on your phone or desktop and enable push notifications so family check-ins, high-risk vitals, and SOS dispatches wake this device."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {pwa.canInstall && (
            <button
              type="button"
              disabled={installing}
              onClick={handleInstall}
              className="app-btn-secondary px-3.5 py-1.5 text-[12px]"
            >
              <Download className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <span>{installing ? "Installing…" : "Install App"}</span>
            </button>
          )}

          {!iosNeedsInstall && !isActive && (
            <button
              type="button"
              disabled={busy || serverOff}
              onClick={handleEnablePush}
              className="app-btn-accent px-3.5 py-1.5 text-[12px]"
            >
              <Bell className="h-3.5 w-3.5" />
              <span>{busy ? "Enabling…" : "Enable Push Alerts"}</span>
            </button>
          )}

          {isActive && (
            <button
              type="button"
              disabled={testing}
              onClick={handleTestPush}
              className="app-btn-secondary px-3.5 py-1.5 text-[12px]"
            >
              <Send className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
              <span>{testing ? "Sending…" : "Send Test Push"}</span>
            </button>
          )}
        </div>
      </div>

      {iosNeedsInstall && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-500/20 bg-amber-500/[0.07] px-3 py-2 text-[12px] text-amber-800 dark:text-amber-200">
          <Smartphone className="h-3.5 w-3.5 shrink-0" />
          <span>
            Safari → <strong>Share</strong> → <strong>Add to Home Screen</strong> → Open the
            installed icon → tap <strong>Enable Push Alerts</strong>.
          </span>
        </div>
      )}

      {feedback && (
        <p
          className={`mt-3 flex items-center gap-1.5 text-[12px] font-medium ${
            feedback.tone === "success"
              ? "text-emerald-700 dark:text-emerald-400"
              : "text-amber-700 dark:text-amber-300"
          }`}
        >
          {feedback.tone === "success" ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </p>
      )}
    </div>
  );
}
