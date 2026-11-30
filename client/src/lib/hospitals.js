"use client";

import { API_URL, placesApi } from "@/lib/api";

/**
 * Fetch real-time Hospitals, Clinics, and Medical Stores from the server's
 * Google Places API (New) proxy (with live OpenStreetMap fallback if no key).
 */
export async function fetchNearbyPlaces({
  lat,
  lng,
  type = "all",
  radius = 8000,
  limit = 20,
  q = "",
  openNow = false,
}) {
  if (typeof lat !== "number" || typeof lng !== "number") {
    return { source: "none", googleConfigured: false, places: [] };
  }
  return placesApi.nearby({ lat, lng, type, radius, limit, q, openNow });
}

/** Resolve any free-text area, city, or address to real coordinates. */
export async function geocodeArea(q) {
  const clean = String(q || "").trim();
  if (clean.length < 2) return { results: [] };
  return placesApi.geocode(clean);
}

/** Proxied real Google Place photo URL (returns null when unavailable). */
export function placePhotoUrl(photoName, maxWidthPx = 480) {
  if (!photoName) return null;
  return `${API_URL}/api/places/photo?name=${encodeURIComponent(photoName)}&maxWidthPx=${maxWidthPx}`;
}

/** Real turn-by-turn directions link (prefers Google Maps URI). */
export function directionsUrl(place) {
  if (place?.mapsUrl) return place.mapsUrl;
  return `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}`;
}

/** Convenience wrapper for nearby hospitals around [lat, lng]. */
export async function fetchNearbyHospitals(origin, { radius = 10000, limit = 8 } = {}) {
  if (!Array.isArray(origin) || typeof origin[0] !== "number" || typeof origin[1] !== "number") {
    return { source: "none", googleConfigured: false, hospitals: [] };
  }
  const res = await fetchNearbyPlaces({
    lat: origin[0],
    lng: origin[1],
    type: "hospital",
    radius,
    limit,
  });
  return {
    source: res.source,
    googleConfigured: res.googleConfigured,
    hospitals: res.places || [],
    error: res.error,
  };
}
