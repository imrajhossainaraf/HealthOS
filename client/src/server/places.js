import "server-only";
// Real-time Healthcare Places Engine (Hospitals, Clinics, Medical Stores/Pharmacies).
// Prefers Google Places API (New) when GOOGLE_PLACES_API_KEY is configured, and
// falls back ONLY to live OpenStreetMap Overpass/Nominatim queries when unset.
// Uses Upstash Redis shared cache when available, falling back to bounded in-memory LRU.
import { getConfig } from "./config.js";
import { getRedis } from "./redis.js";

const CACHE_TTL_SEC = 600; // 10 minutes
const CACHE_TTL_MS = CACHE_TTL_SEC * 1000;
const CACHE_MAX = 200;

const memCache =
  globalThis.__healthosPlacesCache || (globalThis.__healthosPlacesCache = new Map());

export const PLACE_PHOTO_NAME_RE = /^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/;

const GOOGLE_FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.types",
  "places.primaryType",
  "places.primaryTypeDisplayName",
  "places.location",
  "places.formattedAddress",
  "places.nationalPhoneNumber",
  "places.internationalPhoneNumber",
  "places.rating",
  "places.userRatingCount",
  "places.currentOpeningHours.openNow",
  "places.currentOpeningHours.weekdayDescriptions",
  "places.googleMapsUri",
  "places.websiteUri",
  "places.photos",
].join(",");

async function getCached(key) {
  const redis = getRedis();
  if (redis) {
    try {
      const hit = await redis.get(`healthos:places:${key}`);
      if (hit) return hit;
    } catch (err) {
      console.error("[places] Redis get failed:", err?.message || err);
    }
  }
  const entry = memCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memCache.delete(key);
    return null;
  }
  return entry.value;
}

async function setCached(key, value) {
  const redis = getRedis();
  if (redis) {
    try {
      await redis.set(`healthos:places:${key}`, value, { ex: CACHE_TTL_SEC });
      return;
    } catch (err) {
      console.error("[places] Redis set failed:", err?.message || err);
    }
  }
  if (memCache.size >= CACHE_MAX) {
    const oldest = memCache.keys().next().value;
    if (oldest) memCache.delete(oldest);
  }
  memCache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

export function haversineKm(aLat, aLng, bLat, bLng) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function classifyCategory(primaryType = "", types = []) {
  const list = [primaryType, ...(Array.isArray(types) ? types : [])]
    .filter(Boolean)
    .map((t) => String(t).toLowerCase());
  if (list.some((t) => t === "pharmacy" || t === "drugstore")) return "pharmacy";
  if (list.some((t) => t === "hospital")) return "hospital";
  return "clinic";
}

export function normalizeGooglePlace(place, originLat, originLng) {
  const lat = place?.location?.latitude;
  const lng = place?.location?.longitude;
  if (typeof lat !== "number" || typeof lng !== "number") return null;

  const primaryType = place.primaryType || "";
  const category = classifyCategory(primaryType, place.types);
  const photoName = place.photos?.[0]?.name;

  return {
    id: String(place.id || `${lat},${lng}`),
    name: place.displayName?.text || "Healthcare Facility",
    category,
    primaryType: place.primaryTypeDisplayName?.text || primaryType || category,
    lat,
    lng,
    distanceKm: Math.round(haversineKm(originLat, originLng, lat, lng) * 100) / 100,
    address: place.formattedAddress || "",
    phone: place.nationalPhoneNumber || place.internationalPhoneNumber || "",
    rating: typeof place.rating === "number" ? place.rating : null,
    userRatingCount: typeof place.userRatingCount === "number" ? place.userRatingCount : null,
    openNow:
      typeof place.currentOpeningHours?.openNow === "boolean"
        ? place.currentOpeningHours.openNow
        : null,
    weekdayHours: Array.isArray(place.currentOpeningHours?.weekdayDescriptions)
      ? place.currentOpeningHours.weekdayDescriptions
      : [],
    photoName: photoName && PLACE_PHOTO_NAME_RE.test(photoName) ? photoName : null,
    mapsUrl:
      place.googleMapsUri ||
      `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
    website: place.websiteUri || null,
  };
}

export function normalizeGooglePlacesResponse(
  placesArray,
  originLat,
  originLng,
  { openNow = false } = {}
) {
  return (Array.isArray(placesArray) ? placesArray : [])
    .map((p) => normalizeGooglePlace(p, originLat, originLng))
    .filter(Boolean)
    .filter((p) => (!openNow ? true : p.openNow === true))
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

export function mergeAndDedupePlaces(placeLists, { limit = 30, openNow = false } = {}) {
  const seen = new Map();
  for (const list of Array.isArray(placeLists) ? placeLists : []) {
    for (const p of Array.isArray(list) ? list : []) {
      if (!p || !p.id) continue;
      if (openNow && p.openNow !== true) continue;
      if (!seen.has(p.id)) seen.set(p.id, p);
    }
  }
  return [...seen.values()].sort((a, b) => a.distanceKm - b.distanceKm).slice(0, limit);
}

const TYPE_LABEL = {
  hospital: "hospital",
  clinic: "medical clinic",
  pharmacy: "pharmacy medical store",
};

const NEARBY_INCLUDED_TYPES = {
  hospital: ["hospital"],
  pharmacy: ["pharmacy", "drugstore"],
  clinic: ["doctor", "medical_lab", "dental_clinic", "physiotherapist"],
};

async function postGooglePlaces(url, body, apiKey) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  let res;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": GOOGLE_FIELD_MASK,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Google Places API error (${res.status}): ${detail.slice(0, 200)}`);
  }

  const data = await res.json();
  return data.places || [];
}

async function fetchGooglePlaces({ lat, lng, type, radius, limit, q, openNow, apiKey }) {
  const cleanQ = String(q || "").trim();

  if (!cleanQ && type === "all") {
    const perCategory = Math.min(10, Math.max(4, limit));
    const circle = { center: { latitude: lat, longitude: lng }, radius };
    const calls = [
      postGooglePlaces(
        "https://places.googleapis.com/v1/places:searchNearby",
        {
          includedTypes: NEARBY_INCLUDED_TYPES.hospital,
          maxResultCount: perCategory,
          rankPreference: "DISTANCE",
          locationRestriction: { circle },
        },
        apiKey
      ),
      postGooglePlaces(
        "https://places.googleapis.com/v1/places:searchNearby",
        {
          includedTypes: NEARBY_INCLUDED_TYPES.pharmacy,
          maxResultCount: perCategory,
          rankPreference: "DISTANCE",
          locationRestriction: { circle },
        },
        apiKey
      ),
      postGooglePlaces(
        "https://places.googleapis.com/v1/places:searchNearby",
        {
          includedTypes: NEARBY_INCLUDED_TYPES.clinic,
          maxResultCount: perCategory,
          rankPreference: "DISTANCE",
          locationRestriction: { circle },
        },
        apiKey
      ),
    ];

    const settled = await Promise.allSettled(calls);
    const fulfilled = settled.filter((r) => r.status === "fulfilled");
    if (fulfilled.length === 0) {
      const firstErr = settled.find((r) => r.status === "rejected")?.reason;
      throw firstErr || new Error("Google Places request failed");
    }

    const normalizedLists = fulfilled.map((r) =>
      normalizeGooglePlacesResponse(r.value, lat, lng, { openNow })
    );
    return mergeAndDedupePlaces(normalizedLists, {
      limit: Math.min(30, Math.max(limit, 24)),
      openNow,
    });
  }

  const maxResultCount = Math.min(Math.max(1, limit), 20);
  if (cleanQ) {
    const label = TYPE_LABEL[type];
    const textQuery =
      !label || type === "all" || cleanQ.toLowerCase().includes(type)
        ? cleanQ
        : `${cleanQ} ${label}`;
    const places = await postGooglePlaces(
      "https://places.googleapis.com/v1/places:searchText",
      {
        textQuery,
        maxResultCount,
        locationBias: { circle: { center: { latitude: lat, longitude: lng }, radius } },
        ...(openNow ? { openNow: true } : {}),
      },
      apiKey
    );
    return normalizeGooglePlacesResponse(places, lat, lng, { openNow });
  }

  if (type === "clinic") {
    const circle = { center: { latitude: lat, longitude: lng }, radius };
    const settled = await Promise.allSettled([
      postGooglePlaces(
        "https://places.googleapis.com/v1/places:searchNearby",
        {
          includedTypes: NEARBY_INCLUDED_TYPES.clinic,
          maxResultCount,
          rankPreference: "DISTANCE",
          locationRestriction: { circle },
        },
        apiKey
      ),
      postGooglePlaces(
        "https://places.googleapis.com/v1/places:searchText",
        {
          textQuery: "medical clinic OR diagnostic center",
          maxResultCount,
          locationBias: { circle },
          ...(openNow ? { openNow: true } : {}),
        },
        apiKey
      ),
    ]);
    const fulfilled = settled.filter((r) => r.status === "fulfilled");
    if (fulfilled.length === 0) {
      const firstErr = settled.find((r) => r.status === "rejected")?.reason;
      throw firstErr || new Error("Google Places clinic search failed");
    }
    const normalizedLists = fulfilled.map((r) =>
      normalizeGooglePlacesResponse(r.value, lat, lng, { openNow })
    );
    return mergeAndDedupePlaces(normalizedLists, { limit: maxResultCount, openNow });
  }

  const places = await postGooglePlaces(
    "https://places.googleapis.com/v1/places:searchNearby",
    {
      includedTypes: NEARBY_INCLUDED_TYPES[type] || NEARBY_INCLUDED_TYPES.hospital,
      maxResultCount,
      rankPreference: "DISTANCE",
      locationRestriction: {
        circle: { center: { latitude: lat, longitude: lng }, radius },
      },
    },
    apiKey
  );
  return normalizeGooglePlacesResponse(places, lat, lng, { openNow });
}

async function fetchOverpassPlaces({ lat, lng, type, radius, limit, q }) {
  const queryParts =
    type === "hospital"
      ? `node["amenity"="hospital"](around:${radius},${lat},${lng});way["amenity"="hospital"](around:${radius},${lat},${lng});`
      : type === "pharmacy"
      ? `node["amenity"="pharmacy"](around:${radius},${lat},${lng});way["amenity"="pharmacy"](around:${radius},${lat},${lng});`
      : type === "clinic"
      ? `node["amenity"~"^(clinic|doctors)$"](around:${radius},${lat},${lng});way["amenity"~"^(clinic|doctors)$"](around:${radius},${lat},${lng});node["healthcare"~"^(clinic|doctor|centre|laboratory)$"](around:${radius},${lat},${lng});way["healthcare"~"^(clinic|doctor|centre|laboratory)$"](around:${radius},${lat},${lng});`
      : `node["amenity"~"^(hospital|clinic|doctors|pharmacy)$"](around:${radius},${lat},${lng});way["amenity"~"^(hospital|clinic|doctors|pharmacy)$"](around:${radius},${lat},${lng});node["healthcare"~"^(clinic|doctor|centre|laboratory)$"](around:${radius},${lat},${lng});way["healthcare"~"^(clinic|doctor|centre|laboratory)$"](around:${radius},${lat},${lng});`;

  const query = `[out:json][timeout:15];(${queryParts});out center ${limit * 4};`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14_000);
  let res;
  try {
    res = await fetch(
      `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`,
      { signal: controller.signal }
    );
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) throw new Error(`OpenStreetMap Overpass error (${res.status})`);
  const data = await res.json();

  const needle = String(q || "").trim().toLowerCase();
  const seen = new Set();
  return (data.elements || [])
    .filter((e) => e.tags?.name)
    .map((e) => {
      const c = e.center || e;
      const amenity = String(e.tags.amenity || "").toLowerCase();
      const healthcare = String(e.tags.healthcare || "").toLowerCase();
      const category =
        amenity === "pharmacy"
          ? "pharmacy"
          : amenity === "hospital"
          ? "hospital"
          : "clinic";
      const address = [
        e.tags["addr:housenumber"],
        e.tags["addr:street"],
        e.tags["addr:suburb"] || e.tags["addr:city"],
      ]
        .filter(Boolean)
        .join(", ");

      return {
        id: `osm-${e.type}-${e.id}`,
        name: e.tags.name,
        category,
        primaryType: amenity || healthcare || category,
        lat: c.lat,
        lng: c.lon,
        distanceKm: Math.round(haversineKm(lat, lng, c.lat, c.lon) * 100) / 100,
        address,
        phone: e.tags.phone || e.tags["contact:phone"] || "",
        rating: null,
        userRatingCount: null,
        openNow: null,
        weekdayHours: e.tags.opening_hours ? [e.tags.opening_hours] : [],
        photoName: null,
        mapsUrl: `https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lon}`,
        website: e.tags.website || e.tags["contact:website"] || null,
      };
    })
    .filter((p) => {
      if (seen.has(p.id)) return false;
      seen.add(p.id);
      if (!needle) return true;
      return (
        p.name.toLowerCase().includes(needle) ||
        p.address.toLowerCase().includes(needle)
      );
    })
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, limit);
}

export async function searchNearbyPlaces({
  lat,
  lng,
  type = "all",
  radius = 8000,
  limit = 20,
  q = "",
  openNow = false,
}) {
  const { googlePlaces } = getConfig();
  const cleanQ = String(q || "").trim();
  const cacheKey = `${lat.toFixed(2)},${lng.toFixed(2)}|${type}|${radius}|${limit}|${cleanQ.toLowerCase()}|${openNow ? 1 : 0}|${googlePlaces.enabled ? "g" : "o"}`;
  const cached = await getCached(cacheKey);
  if (cached) return { ...cached, cached: true };

  if (googlePlaces.enabled) {
    try {
      const places = await fetchGooglePlaces({
        lat,
        lng,
        type,
        radius,
        limit,
        q: cleanQ,
        openNow,
        apiKey: googlePlaces.apiKey,
      });
      const out = { source: "google", googleConfigured: true, places };
      await setCached(cacheKey, out);
      return out;
    } catch (err) {
      return {
        source: "google",
        googleConfigured: true,
        places: [],
        error: err?.message || "Google Places request failed",
      };
    }
  }

  try {
    const places = await fetchOverpassPlaces({
      lat,
      lng,
      type,
      radius,
      limit,
      q: cleanQ,
    });
    const out = { source: "osm", googleConfigured: false, places };
    await setCached(cacheKey, out);
    return out;
  } catch (err) {
    return {
      source: "osm",
      googleConfigured: false,
      places: [],
      error: err?.message || "Live place lookup temporarily unavailable",
    };
  }
}

export async function geocodeArea(q) {
  const { googlePlaces } = getConfig();
  const clean = String(q || "").trim();
  const cacheKey = `geo|${clean.toLowerCase()}|${googlePlaces.enabled ? "g" : "o"}`;
  const cached = await getCached(cacheKey);
  if (cached) return cached;

  if (googlePlaces.enabled) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    let res;
    try {
      res = await fetch("https://places.googleapis.com/v1/places:searchText", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": googlePlaces.apiKey,
          "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.location",
        },
        body: JSON.stringify({ textQuery: clean, maxResultCount: 6 }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) throw new Error(`Geocoding failed (${res.status})`);
    const data = await res.json();
    const results = (data.places || [])
      .filter((p) => typeof p.location?.latitude === "number")
      .map((p) => ({
        name: p.displayName?.text || p.formattedAddress || clean,
        address: p.formattedAddress || "",
        lat: p.location.latitude,
        lng: p.location.longitude,
      }));
    const out = { source: "google", results };
    await setCached(cacheKey, out);
    return out;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  let res;
  try {
    res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&q=${encodeURIComponent(clean)}`,
      {
        headers: { "User-Agent": "HealthOS/1.0 (community-health)" },
        signal: controller.signal,
      }
    );
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw new Error(`Geocoding failed (${res.status})`);
  const rows = await res.json();
  const results = (Array.isArray(rows) ? rows : [])
    .map((r) => ({
      name: r.name || String(r.display_name || "").split(",")[0] || clean,
      address: r.display_name || "",
      lat: Number(r.lat),
      lng: Number(r.lon),
    }))
    .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng));
  const out = { source: "osm", results };
  await setCached(cacheKey, out);
  return out;
}

export async function fetchPlacePhoto(name, maxWidthPx = 480) {
  const { googlePlaces } = getConfig();
  if (!googlePlaces.enabled) {
    const err = new Error("Google Places is not configured");
    err.status = 503;
    throw err;
  }
  if (!PLACE_PHOTO_NAME_RE.test(name)) {
    const err = new Error("Invalid photo reference");
    err.status = 400;
    throw err;
  }
  const width = Math.min(800, Math.max(100, Number(maxWidthPx) || 480));
  const url = `https://places.googleapis.com/v1/${name}/media?maxWidthPx=${width}&key=${encodeURIComponent(googlePlaces.apiKey)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  let res;
  try {
    res = await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    const err = new Error(`Photo fetch failed (${res.status})`);
    err.status = res.status === 404 ? 404 : 502;
    throw err;
  }
  const buffer = Buffer.from(await res.arrayBuffer());
  const contentType = res.headers.get("content-type") || "image/jpeg";
  return { buffer, contentType };
}
