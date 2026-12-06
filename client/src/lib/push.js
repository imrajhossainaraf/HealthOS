"use client";

// PWA Service Worker + Web Push registration engine.
// - Registers `/sw.js` eagerly on load (required for PWA installability & iOS/Android push).
// - Captures `beforeinstallprompt` & `appinstalled` globally so any page can trigger install.
// - Detects VAPID key rotation and re-subscribes cleanly.
// - Sends an optional welcome push on first-time PWA install or explicit enablement.
import { pushApi } from "@/lib/api";

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function bytesEqual(a, b) {
  if (!a || !b || a.byteLength !== b.byteLength) return false;
  const va = a instanceof Uint8Array ? a : new Uint8Array(a);
  const vb = b instanceof Uint8Array ? b : new Uint8Array(b);
  for (let i = 0; i < va.length; i++) {
    if (va[i] !== vb[i]) return false;
  }
  return true;
}

export function isStandalonePwa() {
  if (typeof window === "undefined") return false;
  return Boolean(
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
      window.matchMedia?.("(display-mode: fullscreen)")?.matches ||
      window.navigator?.standalone === true
  );
}

export function isIosBrowser() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

/* ---------------- Global PWA install & SW lifecycle store ---------------- */

let lifecycleInitialized = false;
let swRegisterPromise = null;
let deferredInstallPrompt = null;
let pwaSnapshot = {
  canInstall: false,
  installed: false,
  standalone: false,
  iosNeedsInstall: false,
};
const listeners = new Set();

function emitPwaChange() {
  const standalone = isStandalonePwa();
  const iosNeedsInstall =
    typeof window !== "undefined" &&
    isIosBrowser() &&
    !standalone &&
    !("PushManager" in window);

  pwaSnapshot = {
    canInstall: Boolean(deferredInstallPrompt) && !standalone,
    installed: pwaSnapshot.installed || standalone,
    standalone,
    iosNeedsInstall,
  };
  for (const fn of listeners) fn();
}

export function initPwaLifecycle() {
  if (typeof window === "undefined" || lifecycleInitialized) return;
  lifecycleInitialized = true;

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    emitPwaChange();
  });

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    pwaSnapshot = { ...pwaSnapshot, installed: true };
    emitPwaChange();
    window.dispatchEvent(new Event("healthos:pwa-installed"));
  });

  const mql = window.matchMedia?.("(display-mode: standalone)");
  mql?.addEventListener?.("change", emitPwaChange);

  emitPwaChange();
  registerServiceWorker().catch(() => {});
}

export function subscribePwaInstall(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const SERVER_SNAPSHOT = {
  canInstall: false,
  installed: false,
  standalone: false,
  iosNeedsInstall: false,
};

export function getPwaInstallSnapshot() {
  return typeof window === "undefined" ? SERVER_SNAPSHOT : pwaSnapshot;
}

export function getPwaInstallServerSnapshot() {
  return SERVER_SNAPSHOT;
}

/** Trigger the browser's native PWA install prompt (when available). */
export async function promptPwaInstall() {
  if (!deferredInstallPrompt) {
    return { outcome: "unavailable" };
  }
  const promptEvent = deferredInstallPrompt;
  deferredInstallPrompt = null;
  emitPwaChange();
  try {
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    return { outcome: choice?.outcome || "dismissed" };
  } catch {
    return { outcome: "dismissed" };
  }
}

/** Register `/sw.js` eagerly (does not require notification permission). */
export async function registerServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return null;
  if (!swRegisterPromise) {
    swRegisterPromise = navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .catch((err) => {
        swRegisterPromise = null;
        console.warn("[sw] registration failed:", err?.message || err);
        return null;
      });
  }
  return swRegisterPromise;
}

/* ---------------- Web Push subscription lifecycle ---------------- */

let activeRegister = null;

/** Inspect current browser + server Web Push status without prompting. */
export async function getPushStatus() {
  const standalone = isStandalonePwa();
  const iosNeedsInstall =
    typeof window !== "undefined" &&
    isIosBrowser() &&
    !standalone &&
    !("PushManager" in window);

  if (typeof window === "undefined") {
    return {
      supported: false,
      permission: "default",
      subscribed: false,
      serverEnabled: false,
      standalone: false,
      iosNeedsInstall: false,
      endpoint: null,
    };
  }

  const supported =
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;
  const permission = "Notification" in window ? Notification.permission : "unsupported";

  if (!supported) {
    return {
      supported: false,
      permission,
      subscribed: false,
      serverEnabled: false,
      standalone,
      iosNeedsInstall,
      endpoint: null,
    };
  }

  let serverEnabled = false;
  try {
    const keyRes = await pushApi.key();
    serverEnabled = Boolean(keyRes?.enabled && keyRes?.key);
  } catch {
    serverEnabled = false;
  }

  let endpoint = null;
  try {
    const reg =
      (await navigator.serviceWorker.getRegistration("/")) ||
      (await navigator.serviceWorker.getRegistration());
    const sub = await reg?.pushManager?.getSubscription();
    endpoint = sub?.endpoint || null;
  } catch {
    endpoint = null;
  }

  return {
    supported: true,
    permission,
    subscribed: Boolean(endpoint && permission === "granted" && serverEnabled),
    serverEnabled,
    standalone,
    iosNeedsInstall,
    endpoint,
  };
}

/**
 * Subscribe this browser/PWA to Web Push and persist to MongoDB.
 * Requires Notification.permission === "granted" (use `enablePushWithPermission`
 * from a user click/tap when permission is still "default").
 */
export async function registerPush({ sendWelcome = false } = {}) {
  if (typeof window === "undefined") {
    return { ok: false, reason: "ssr" };
  }

  const standalone = isStandalonePwa();
  if (isIosBrowser() && !standalone && !("PushManager" in window)) {
    return { ok: false, reason: "ios_install_required" };
  }
  if (
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    !("Notification" in window)
  ) {
    return { ok: false, reason: "unsupported" };
  }
  if (Notification.permission !== "granted") {
    return {
      ok: false,
      reason: Notification.permission === "denied" ? "denied" : "permission_required",
      permission: Notification.permission,
    };
  }

  if (activeRegister) return activeRegister;

  activeRegister = (async () => {
    try {
      const { enabled, key } = await pushApi.key();
      if (!enabled || !key) {
        return { ok: false, reason: "server_unconfigured", permission: "granted" };
      }

      const reg = (await registerServiceWorker()) || (await navigator.serviceWorker.ready);
      const readyReg = (await navigator.serviceWorker.ready) || reg;
      if (!readyReg?.pushManager) {
        return { ok: false, reason: "unsupported", permission: "granted" };
      }

      const appServerKey = urlBase64ToUint8Array(key);
      let sub = await readyReg.pushManager.getSubscription();

      // If VAPID key rotated since the old subscription, recreate cleanly.
      if (sub?.options?.applicationServerKey) {
        if (!bytesEqual(sub.options.applicationServerKey, appServerKey)) {
          await sub.unsubscribe().catch(() => {});
          sub = null;
        }
      }

      if (!sub) {
        sub = await readyReg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: appServerKey,
        });
      }

      const subJson = typeof sub.toJSON === "function" ? sub.toJSON() : sub;
      if (!subJson?.endpoint || !subJson?.keys?.p256dh || !subJson?.keys?.auth) {
        return { ok: false, reason: "invalid_subscription", permission: "granted" };
      }

      const res = await pushApi.subscribe(subJson, { sendWelcome });
      return {
        ok: true,
        reason: "subscribed",
        permission: "granted",
        subscribed: true,
        isNew: Boolean(res?.isNew),
        welcomeSent: Boolean(res?.welcomeSent),
        endpoint: subJson.endpoint,
      };
    } catch (err) {
      console.warn("[push] registration failed:", err?.message || err);
      return {
        ok: false,
        reason: "error",
        permission: Notification.permission,
        error: err?.message || "Push registration failed",
      };
    } finally {
      activeRegister = null;
    }
  })();

  return activeRegister;
}

/**
 * Request notification permission (must be called directly from a user click/tap),
 * subscribe this device, and send an immediate confirmation push notification.
 */
export async function enablePushWithPermission({ sendWelcome = true } = {}) {
  if (typeof window === "undefined") {
    return { ok: false, reason: "ssr" };
  }
  const standalone = isStandalonePwa();
  if (isIosBrowser() && !standalone && !("PushManager" in window)) {
    return { ok: false, reason: "ios_install_required" };
  }
  if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
    return { ok: false, reason: "unsupported" };
  }

  let permission = Notification.permission;
  if (permission === "default") {
    permission = await Notification.requestPermission();
  }
  if (permission !== "granted") {
    return {
      ok: false,
      reason: permission === "denied" ? "denied" : "dismissed",
      permission,
    };
  }

  return registerPush({ sendWelcome });
}

/** Send a real end-to-end test Web Push notification to this subscribed device. */
export async function sendTestPush() {
  let endpoint = null;
  try {
    const reg =
      (await navigator.serviceWorker?.getRegistration("/")) ||
      (await navigator.serviceWorker?.getRegistration());
    const sub = await reg?.pushManager?.getSubscription();
    endpoint = sub?.endpoint || null;
  } catch {
    endpoint = null;
  }
  return pushApi.test(endpoint);
}

/** Detach this browser's push endpoint from the signing-out user (best-effort). */
export async function unregisterPush() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    const reg =
      (await navigator.serviceWorker.getRegistration("/")) ||
      (await navigator.serviceWorker.getRegistration());
    const sub = await reg?.pushManager?.getSubscription();
    if (sub?.endpoint) {
      await pushApi.unsubscribe(sub.endpoint).catch(() => {});
    }
  } catch {
    /* ignore */
  }
}
