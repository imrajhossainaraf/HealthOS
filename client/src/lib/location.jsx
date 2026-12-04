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
import { KEYS, useLocalState, writeStorage } from "@/lib/storage";
import { MAP_FALLBACK_CENTER } from "@/lib/geo";
import { useAuth } from "@/lib/auth";
import { userApi } from "@/lib/api";

const LocationContext = createContext(null);

/**
 * App-wide location. Uses real browser GPS (persisted in KEYS.lastCoords) or an
 * explicit user-selected geocoded location. Never spoofs hardcoded coordinates.
 */
export function LocationProvider({ children }) {
  const [stored] = useLocalState(KEYS.lastCoords, null);
  const [live, setLive] = useState(null);
  const [manual, setManual] = useState(null); // { lat, lng, label }
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const requestedRef = useRef(false);

  const request = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setError("Geolocation not supported");
      return;
    }
    setManual(null);
    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setLive(next);
        writeStorage(KEYS.lastCoords, next);
        setLoading(false);
        setError(null);
      },
      (err) => {
        setError(err?.message || "Location unavailable");
        setLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }, []);

  // Silently refresh GPS only if the user previously granted permission.
  // Never prompt for geolocation on initial page load; explicit buttons call `request()`.
  useEffect(() => {
    if (requestedRef.current) return;
    requestedRef.current = true;
    if (typeof navigator === "undefined" || !navigator.permissions?.query) return;
    let cancelled = false;
    navigator.permissions
      .query({ name: "geolocation" })
      .then((perm) => {
        if (!cancelled && perm.state === "granted") {
          request();
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [request]);

  // Persist ONLY real GPS coordinates to the server for nearby SOS alerts.
  const { status } = useAuth();
  const sentRef = useRef(null);
  useEffect(() => {
    const fix = live || stored;
    if (status !== "authed" || !fix) return;
    const key = `${fix.lat.toFixed(4)},${fix.lng.toFixed(4)}`;
    if (sentRef.current === key) return;
    sentRef.current = key;
    userApi.updateLocation(fix).catch(() => {});
  }, [live, stored, status]);

  const setManualLocation = useCallback(({ lat, lng, label = "" }) => {
    if (typeof lat !== "number" || typeof lng !== "number") return;
    setManual({ lat, lng, label });
    setError(null);
  }, []);

  const clearManualLocation = useCallback(() => {
    setManual(null);
  }, []);

  const active = manual || live || stored || null;
  const lat = active?.lat ?? null;
  const lng = active?.lng ?? null;
  const label = manual?.label || (live || stored ? "Current GPS location" : "");
  const isManual = Boolean(manual);

  const value = useMemo(() => {
    const c = lat != null && lng != null ? { lat, lng } : null;
    return {
      coords: c,
      gpsCoords: live || stored || null,
      locationLabel: label,
      isManual,
      center: c ? [lat, lng] : MAP_FALLBACK_CENTER,
      error,
      loading,
      request,
      setManualLocation,
      clearManualLocation,
      located: Boolean(c),
    };
  }, [lat, lng, live, stored, label, isManual, error, loading, request, setManualLocation, clearManualLocation]);

  return (
    <LocationContext.Provider value={value}>{children}</LocationContext.Provider>
  );
}

export function useLocation() {
  const ctx = useContext(LocationContext);
  if (!ctx) throw new Error("useLocation must be used within LocationProvider");
  return ctx;
}
