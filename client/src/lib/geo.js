"use client";

/**
 * Neutral initial map camera used ONLY when neither GPS nor a user-searched
 * location is set yet. Never treated as the user's actual coordinates.
 */
export const MAP_FALLBACK_CENTER = [23.8103, 90.4125];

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
