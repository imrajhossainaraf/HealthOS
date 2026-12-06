// Shared Google Maps URL builders (used across client components and server emails).

/** Open a pin at exact latitude/longitude in Google Maps. */
export function googleMapsPinUrl(lat, lng) {
  if (typeof lat !== "number" || typeof lng !== "number") return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`;
}

/** Open turn-by-turn Google Maps directions to a coordinate or place. */
export function googleMapsDirectionsUrl(lat, lng, label = "") {
  if (typeof lat === "number" && typeof lng === "number") {
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lng}`)}`;
  }
  if (label) {
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(label)}`;
  }
  return null;
}

/** Keyless Google Maps iframe embed URL used only if NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is unset. */
export function googleMapsEmbedUrl(lat, lng, zoom = 15) {
  if (typeof lat !== "number" || typeof lng !== "number") return null;
  const z = Math.min(20, Math.max(3, Number(zoom) || 15));
  return `https://maps.google.com/maps?q=${encodeURIComponent(`${lat},${lng}`)}&z=${z}&output=embed`;
}
