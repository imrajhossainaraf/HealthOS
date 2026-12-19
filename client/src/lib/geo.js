"use client";

/**
 * Neutral initial map camera used ONLY when neither GPS nor a user-searched
 * location is set yet. Never treated as the user's actual coordinates.
 */
export const MAP_FALLBACK_CENTER = [23.8103, 90.4125];

/**
 * Normalizes either a `[lat, lng]` tuple or a `{ lat, lng }` object into a
 * validated `[lat, lng]` numeric tuple, or `null` if invalid/out of range.
 */
export function normalizeLatLng(point) {
  if (!point) return null;
  let rawLat;
  let rawLng;
  if (Array.isArray(point)) {
    rawLat = point[0];
    rawLng = point[1];
  } else if (typeof point === "object") {
    rawLat = point.lat;
    rawLng = point.lng;
  } else {
    return null;
  }
  if (rawLat === null || rawLat === undefined || rawLat === "") return null;
  if (rawLng === null || rawLng === undefined || rawLng === "") return null;
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return [lat, lng];
}

/** Haversine distance in km between two [lat,lng] points. */
export function distanceKm(a, b) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
