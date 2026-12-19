// Pure helpers for live responder ETA, distance formatting, and status labels.
import { distanceKm } from "./geo.js";

export const RESPONDER_STATUS_META = {
  en_route: {
    label: "En Route",
    labelBn: "পথে আছেন",
    tone: "blue",
  },
  arrived: {
    label: "Arrived",
    labelBn: "পৌঁছে গেছেন",
    tone: "emerald",
  },
  assisting: {
    label: "Assisting",
    labelBn: "সহায়তা করছেন",
    tone: "purple",
  },
};

export function getResponderStatusMeta(status, lang = "en") {
  const entry = RESPONDER_STATUS_META[status] || RESPONDER_STATUS_META.en_route;
  return {
    status: RESPONDER_STATUS_META[status] ? status : "en_route",
    label: lang === "bn" ? entry.labelBn : entry.label,
    tone: entry.tone,
  };
}

/**
 * Estimate live distance and arrival time between a responder GPS coordinate and an SOS coordinate.
 * Accepts either `[lat, lng]` arrays or `{ lat, lng }` objects.
 */
export function estimateResponderEta(from, to, speedMps = null) {
  const fromLat = Array.isArray(from) ? from[0] : from?.lat;
  const fromLng = Array.isArray(from) ? from[1] : from?.lng;
  const toLat = Array.isArray(to) ? to[0] : to?.lat;
  const toLng = Array.isArray(to) ? to[1] : to?.lng;

  if (
    typeof fromLat !== "number" ||
    typeof fromLng !== "number" ||
    typeof toLat !== "number" ||
    typeof toLng !== "number" ||
    !Number.isFinite(fromLat) ||
    !Number.isFinite(fromLng) ||
    !Number.isFinite(toLat) ||
    !Number.isFinite(toLng)
  ) {
    return null;
  }

  const km = distanceKm([fromLat, fromLng], [toLat, toLng]);
  const meters = Math.round(km * 1000);
  const distanceLabel = meters < 1000 ? `${meters}m` : `${km.toFixed(1)} km`;

  if (meters < 40) {
    return {
      distanceKm: km,
      distanceMeters: meters,
      distanceLabel: meters < 10 ? "On site" : `${meters}m`,
      etaMinutes: 0,
      etaLabel: "Arrived",
      mode: "arrived",
    };
  }

  let speedKmh;
  let mode;
  if (typeof speedMps === "number" && Number.isFinite(speedMps) && speedMps > 3) {
    speedKmh = Math.min(speedMps * 3.6, 60);
    mode = "gps";
  } else if (km > 0.6) {
    speedKmh = 18; // urban emergency travel average
    mode = "driving";
  } else {
    speedKmh = 5; // brisk walking speed
    mode = "walking";
  }

  const etaMinutes = Math.max(1, Math.ceil((km / speedKmh) * 60));
  return {
    distanceKm: km,
    distanceMeters: meters,
    distanceLabel,
    etaMinutes,
    etaLabel: `~${etaMinutes} min`,
    mode,
  };
}
