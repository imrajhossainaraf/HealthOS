"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Central registry of localStorage keys so features share one source of truth.
 */
export const KEYS = {
  profile: "healthos:profile",
  emergencyContacts: "healthos:emergencyContacts",
  emergencyHistory: "healthos:emergencyHistory",
  family: "healthos:family",
  community: "healthos:community",
  prescriptions: "healthos:prescriptions",
  medHistory: "healthos:medHistory",
  lastCoords: "healthos:lastCoords",
};

export const STORAGE_VERSION = 2;
const VERSION_KEY = "healthos:_schemaVersion";

/**
 * One-time data migration on app start. Safe to call repeatedly.
 */
export function migrateStorage() {
  if (typeof window === "undefined") return STORAGE_VERSION;
  let from = 0;
  try {
    from = Number(window.localStorage.getItem(VERSION_KEY)) || 0;
  } catch {
    return STORAGE_VERSION;
  }
  if (from === STORAGE_VERSION) return STORAGE_VERSION;
  if (from < 2) {
    // Clean up removed Phase 1 prototype keys if present on device.
    try {
      window.localStorage.removeItem("healthos:herbalSubmissions");
      window.localStorage.removeItem("healthos:outbreakReports");
      window.localStorage.removeItem("healthos:profile:fitness");
      window.localStorage.removeItem("healthos:profile:mental");
    } catch {
      /* ignore */
    }
  }
  try {
    window.localStorage.setItem(VERSION_KEY, String(STORAGE_VERSION));
  } catch {
    /* ignore */
  }
  return STORAGE_VERSION;
}

/** Read + parse a key. Returns `fallback` on miss or parse error (SSR-safe). */
export function readStorage(key, fallback = null) {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

// Per-key snapshot cache so getSnapshot returns a stable reference until the
// underlying raw string actually changes (required by useSyncExternalStore).
const snapshotCache = new Map();

/**
 * Serialize + write a key. Pass `{ sync: false }` when hydrating from the
 * server or performing local-only resets so the sync bridge does not echo back.
 */
export function writeStorage(key, value, { sync = true } = {}) {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new CustomEvent("healthos:storage", { detail: { key, sync } }));
    return true;
  } catch (err) {
    const quota =
      err?.name === "QuotaExceededError" ||
      err?.name === "NS_ERROR_DOM_QUOTA_REACHED";
    if (quota) {
      window.dispatchEvent(
        new CustomEvent("healthos:storage-error", { detail: { key, reason: "quota" } })
      );
    }
    return false;
  }
}

/**
 * Remove all local health data from this browser without triggering remote
 * server overwrites (used on logout, account deletion, and "Clear local data").
 */
export function clearAllHealthStorage() {
  if (typeof window === "undefined") return;
  const toRemove = [];
  for (let i = 0; i < window.localStorage.length; i++) {
    const k = window.localStorage.key(i);
    if (k && k.startsWith("healthos:") && k !== "healthos:token" && k !== VERSION_KEY) {
      toRemove.push(k);
    }
  }
  for (const k of toRemove) {
    window.localStorage.removeItem(k);
    snapshotCache.delete(k);
    window.dispatchEvent(
      new CustomEvent("healthos:storage", { detail: { key: k, sync: false } })
    );
  }
}

function getSnapshot(key, initialValue) {
  const raw =
    typeof window === "undefined" ? null : window.localStorage.getItem(key);
  const cached = snapshotCache.get(key);
  if (cached && cached.raw === raw) return cached.parsed;
  let parsed;
  if (raw === null) {
    // Only reuse cached reference if the cache entry was already for null.
    parsed = cached && cached.raw === null ? cached.parsed : initialValue;
  } else {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = initialValue;
    }
  }
  snapshotCache.set(key, { raw, parsed });
  return parsed;
}

function subscribe(callback) {
  window.addEventListener("healthos:storage", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("healthos:storage", callback);
    window.removeEventListener("storage", callback);
  };
}

/** True only after client hydration — SSR-safe, no setState-in-effect. */
function useHydrated() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
}

/**
 * State that mirrors a localStorage key via useSyncExternalStore.
 */
export function useLocalState(key, initialValue) {
  const value = useSyncExternalStore(
    subscribe,
    () => getSnapshot(key, initialValue),
    () => initialValue
  );
  const hydrated = useHydrated();

  const setValue = useCallback(
    (updater) => {
      const current = getSnapshot(key, initialValue);
      const next = typeof updater === "function" ? updater(current) : updater;
      writeStorage(key, next);
    },
    [key, initialValue]
  );

  return [value, setValue, hydrated];
}

/** Append an event to the Emergency Timeline; returns the new entry. */
export function logEmergencyEvent(entry) {
  const history = readStorage(KEYS.emergencyHistory, []);
  const record = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    timestamp: new Date().toISOString(),
    type: "SOS Activated",
    location: "Not shared",
    reason: "Other",
    outcome: "Ongoing",
    notes: "",
    beaconLevels: [],
    ...entry,
  };
  writeStorage(KEYS.emergencyHistory, [record, ...history]);
  return record;
}

/** BMI helper shared by Profile and Dashboard. */
export function calcBMI(heightCm, weightKg) {
  const h = parseFloat(heightCm);
  const w = parseFloat(weightKg);
  if (!h || !w || h <= 0 || w <= 0) return null;
  const bmi = w / (h / 100) ** 2;
  const rounded = Math.round(bmi * 10) / 10;
  let category = "Normal";
  if (bmi < 18.5) category = "Underweight";
  else if (bmi < 25) category = "Normal";
  else if (bmi < 30) category = "Overweight";
  else category = "Obese";
  return { value: rounded, category };
}
