import "server-only";
// Real-time Healthcare Places Engine (Hospitals, Clinics, Medical Stores/Pharmacies).
// Hybrid multi-provider chain:
//   1. Google Places API (New) when GOOGLE_PLACES_API_KEY is configured (or PLACES_PROVIDER=google)
//   2. Geoapify Places & Geocoding (3,000 req/day free tier) when GEOAPIFY_API_KEY is configured
//   3. OpenStreetMap Overpass API + Photon/Nominatim zero-key fallback (works out of the box)
// Automatically merges HealthORE-registered doctors/chambers with coordinates.
import { getConfig } from "./config.js";
import { getCollections, toObjectId } from "./db.js";
import { sanitizePhotoDataUrl } from "./photo.js";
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
  if (list.some((t) => t === "pharmacy" || t === "drugstore" || t.includes("pharmacy"))) {
    return "pharmacy";
  }
  if (list.some((t) => t === "hospital" || t.includes("hospital"))) {
    return "hospital";
  }
  return "clinic";
}

export function resolvePlacesProvider(cfg = getConfig()) {
  const pref = String(cfg?.placesProvider || "auto").toLowerCase();
  const hasGoogle = Boolean(cfg?.googlePlaces?.enabled);
  const hasGeoapify = Boolean(cfg?.geoapify?.enabled);

  if (pref === "google" && hasGoogle) return "google";
  if (pref === "geoapify" && hasGeoapify) return "geoapify";
  if (pref === "osm") return "osm";

  if (hasGoogle) return "google";
  if (hasGeoapify) return "geoapify";
  return "osm";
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
    source: "google",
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

export function normalizeGeoapifyFeature(feature, originLat, originLng) {
  const props = feature?.properties || {};
  const coords = feature?.geometry?.coordinates;
  const lng = typeof props.lon === "number" ? props.lon : coords?.[0];
  const lat = typeof props.lat === "number" ? props.lat : coords?.[1];
  if (typeof lat !== "number" || typeof lng !== "number") return null;

  const cats = Array.isArray(props.categories) ? props.categories : [];
  const category = classifyCategory(cats[0] || "", cats);
  const rawPhone = props.contact?.phone || props.datasource?.raw?.phone || "";
  const address =
    props.formatted ||
    [props.address_line1, props.address_line2].filter(Boolean).join(", ") ||
    "";

  return {
    id: `geo:${props.place_id || `${lat.toFixed(5)},${lng.toFixed(5)}`}`,
    name: props.name || props.address_line1 || `Nearby ${category}`,
    category,
    primaryType: category,
    lat,
    lng,
    distanceKm: Math.round(haversineKm(originLat, originLng, lat, lng) * 100) / 100,
    address,
    phone: String(rawPhone || ""),
    rating: null,
    userRatingCount: null,
    openNow: null,
    weekdayHours: props.opening_hours ? [String(props.opening_hours)] : [],
    photoName: null,
    mapsUrl: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
    website: props.website || props.datasource?.raw?.website || null,
    source: "geoapify",
  };
}

export function normalizeOverpassElement(el, originLat, originLng) {
  const lat = typeof el?.lat === "number" ? el.lat : el?.center?.lat;
  const lng = typeof el?.lon === "number" ? el.lon : el?.center?.lon;
  if (typeof lat !== "number" || typeof lng !== "number") return null;

  const tags = el.tags || {};
  const amenity = String(tags.amenity || tags.healthcare || "").toLowerCase();
  const category = classifyCategory(amenity, [tags.healthcare]);
  const name = tags.name || tags["name:en"] || tags["name:bn"] || `Nearby ${category}`;
  const addressParts = [
    tags["addr:housenumber"],
    tags["addr:street"],
    tags["addr:suburb"] || tags["addr:neighbourhood"],
    tags["addr:city"],
  ].filter(Boolean);
  const address = tags["addr:full"] || addressParts.join(", ");
  const phone = tags.phone || tags["contact:phone"] || tags["contact:mobile"] || "";

  return {
    id: `osm:${el.type || "node"}:${el.id || `${lat.toFixed(5)},${lng.toFixed(5)}`}`,
    name,
    category,
    primaryType: amenity || category,
    lat,
    lng,
    distanceKm: Math.round(haversineKm(originLat, originLng, lat, lng) * 100) / 100,
    address,
    phone: String(phone),
    rating: null,
    userRatingCount: null,
    openNow:
      typeof tags.opening_hours === "string" && tags.opening_hours.trim() === "24/7"
        ? true
        : null,
    weekdayHours: tags.opening_hours ? [String(tags.opening_hours)] : [],
    photoName: null,
    mapsUrl: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
    website: tags.website || tags["contact:website"] || null,
    source: "osm",
  };
}

export function normalizeDoctorPlace(doc, originLat, originLng) {
  const lat = doc?.lat;
  const lng = doc?.lng;
  if (typeof lat !== "number" || typeof lng !== "number") return null;
  return {
    id: `doctor:${doc._id?.toString?.() || doc.id}`,
    healthoreDoctorId: doc._id?.toString?.() || doc.id,
    name: doc.chamberName ? `${doc.fullName} · ${doc.chamberName}` : doc.fullName,
    category: "clinic",
    primaryType: `HealthORE Doctor · ${doc.specialty || "Physician"}`,
    lat,
    lng,
    distanceKm: Math.round(haversineKm(originLat, originLng, lat, lng) * 100) / 100,
    address: [doc.chamberAddress, doc.area].filter(Boolean).join(", "),
    phone: doc.phone || "",
    rating: null,
    userRatingCount: null,
    openNow: null,
    weekdayHours: [],
    photoName: null,
    photoDataUrl: sanitizePhotoDataUrl(doc?.photoDataUrl) || null,
    mapsUrl: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
    website: null,
    source: "healthore",
    feeBdt: Number(doc.feeBdt) || 0,
    specialty: doc.specialty || "",
  };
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

/* ==================== GOOGLE PLACES ADAPTER ==================== */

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

/* ==================== GEOAPIFY ADAPTER ==================== */

const GEOAPIFY_CATS = {
  all: "healthcare.hospital,healthcare.clinic_or_praxis,healthcare.dentist,healthcare.pharmacy",
  hospital: "healthcare.hospital",
  clinic: "healthcare.clinic_or_praxis,healthcare.dentist",
  pharmacy: "healthcare.pharmacy",
};

function matchesTextFilter(place, cleanQ) {
  if (!cleanQ) return true;
  const qLower = cleanQ.toLowerCase();
  return [place.name, place.address, place.primaryType, place.specialty]
    .filter(Boolean)
    .some((field) => String(field).toLowerCase().includes(qLower));
}

async function fetchGeoapifyPlaces({ lat, lng, type, radius, limit, q, openNow, apiKey }) {
  const categories = GEOAPIFY_CATS[type] || GEOAPIFY_CATS.all;
  const qs = new URLSearchParams({
    categories,
    filter: `circle:${lng},${lat},${radius}`,
    bias: `proximity:${lng},${lat}`,
    limit: String(Math.min(Math.max(limit, 10), 40)),
    apiKey,
  });
  if (q) qs.set("name", q);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  let res;
  try {
    res = await fetch(`https://api.geoapify.com/v2/places?${qs.toString()}`, {
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    throw new Error(`Geoapify error (${res.status})`);
  }
  const data = await res.json();
  const normalized = (data.features || [])
    .map((f) => normalizeGeoapifyFeature(f, lat, lng))
    .filter(Boolean)
    .filter((p) => matchesTextFilter(p, q))
    .filter((p) => (!openNow ? true : p.openNow === true))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, limit);
  return normalized;
}

async function geocodeGeoapify(clean, apiKey) {
  const qs = new URLSearchParams({ text: clean, limit: "6", apiKey });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  let res;
  try {
    res = await fetch(`https://api.geoapify.com/v1/geocode/search?${qs.toString()}`, {
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw new Error(`Geoapify geocoding failed (${res.status})`);
  const data = await res.json();
  return (data.features || [])
    .filter((f) => typeof f?.properties?.lat === "number" && typeof f?.properties?.lon === "number")
    .map((f) => ({
      name: f.properties.name || f.properties.city || f.properties.formatted || clean,
      address: f.properties.formatted || "",
      lat: f.properties.lat,
      lng: f.properties.lon,
    }));
}

/* ==================== OPENSTREETMAP OVERPASS + PHOTON/NOMINATIM ADAPTER ==================== */

const OVERPASS_MIRRORS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

function buildOverpassQuery(lat, lng, radius, type) {
  const r = Math.min(25_000, Math.max(500, Math.round(radius)));
  const clauses = [];
  if (type === "all" || type === "hospital") {
    clauses.push(`nwr["amenity"="hospital"](around:${r},${lat},${lng});`);
  }
  if (type === "all" || type === "clinic") {
    clauses.push(`nwr["amenity"~"^(clinic|doctors|dentist)$"](around:${r},${lat},${lng});`);
  }
  if (type === "all" || type === "pharmacy") {
    clauses.push(`nwr["amenity"="pharmacy"](around:${r},${lat},${lng});`);
  }
  return `[out:json][timeout:10];(${clauses.join("")});out center 60;`;
}

async function fetchOverpassPlaces({ lat, lng, type, radius, limit, q, openNow }) {
  const query = buildOverpassQuery(lat, lng, radius, type);
  let lastErr = null;
  for (const endpoint of OVERPASS_MIRRORS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 11_000);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "HealthORE/1.0",
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      if (!res.ok) {
        lastErr = new Error(`Overpass error (${res.status})`);
        continue;
      }
      const data = await res.json();
      const normalized = (data.elements || [])
        .map((el) => normalizeOverpassElement(el, lat, lng))
        .filter(Boolean)
        .filter((p) => matchesTextFilter(p, q))
        .filter((p) => (!openNow ? true : p.openNow === true));
      return mergeAndDedupePlaces([normalized], { limit, openNow });
    } catch (err) {
      lastErr = err;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr || new Error("OpenStreetMap Overpass request failed");
}

async function geocodeOsm(clean) {
  // Primary: Photon (fast, OSM-backed). Fallback: Nominatim.
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7_000);
    try {
      const res = await fetch(
        `https://photon.komoot.io/api/?q=${encodeURIComponent(clean)}&limit=6`,
        {
          headers: { "User-Agent": "HealthORE/1.0" },
          signal: controller.signal,
        }
      );
      if (res.ok) {
        const data = await res.json();
        const results = (data.features || [])
          .filter((f) => Array.isArray(f?.geometry?.coordinates))
          .map((f) => {
            const p = f.properties || {};
            return {
              name: p.name || p.city || p.state || clean,
              address: [p.street, p.district, p.city, p.country].filter(Boolean).join(", "),
              lat: f.geometry.coordinates[1],
              lng: f.geometry.coordinates[0],
            };
          });
        if (results.length > 0) return results;
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    /* fallback to Nominatim */
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=6&q=${encodeURIComponent(clean)}`,
      {
        headers: { "User-Agent": "HealthORE/1.0" },
        signal: controller.signal,
      }
    );
    if (!res.ok) throw new Error(`Geocoding failed (${res.status})`);
    const rows = await res.json();
    return (Array.isArray(rows) ? rows : [])
      .map((r) => ({
        name: r.display_name?.split(",")?.[0] || clean,
        address: r.display_name || "",
        lat: Number(r.lat),
        lng: Number(r.lon),
      }))
      .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng));
  } finally {
    clearTimeout(timer);
  }
}

/* ==================== HEALTHORE REGISTERED DOCTORS MERGE ==================== */

async function fetchNearbyRegisteredDoctors({ lat, lng, radius, q, type }) {
  if (type !== "all" && type !== "clinic") return [];
  try {
    const { doctors, users, documents } = await getCollections();
    const rawRows = await doctors
      .find({
        active: { $ne: false },
        lat: { $type: "number" },
        lng: { $type: "number" },
      })
      .limit(50)
      .toArray();

    const missingUserIds = [
      ...new Set(
        rawRows
          .filter((d) => !sanitizePhotoDataUrl(d.photoDataUrl) && !d.customPhoto && d.userId)
          .map((d) => String(d.userId))
      ),
    ];
    const photoByUserId = new Map();
    if (missingUserIds.length > 0) {
      const oids = missingUserIds.map(toObjectId).filter(Boolean);
      const [userRows, profileDocs] = await Promise.all([
        oids.length > 0
          ? users.find({ _id: { $in: oids } }, { projection: { photoDataUrl: 1 } }).toArray()
          : [],
        documents.find({ userId: { $in: missingUserIds }, key: "healthos:profile" }).toArray(),
      ]);
      for (const u of userRows) {
        const p = sanitizePhotoDataUrl(u?.photoDataUrl);
        if (p) photoByUserId.set(u._id.toString(), p);
      }
      for (const doc of profileDocs) {
        if (!photoByUserId.has(doc.userId)) {
          const p = sanitizePhotoDataUrl(doc?.value?.photoDataUrl);
          if (p) photoByUserId.set(doc.userId, p);
        }
      }
    }

    const rows = rawRows.map((d) => {
      if (sanitizePhotoDataUrl(d.photoDataUrl) || d.customPhoto) return d;
      const fallback = photoByUserId.get(String(d.userId || ""));
      return fallback ? { ...d, photoDataUrl: fallback } : d;
    });

    const maxKm = Math.max(1, radius / 1000);
    return rows
      .map((d) => normalizeDoctorPlace(d, lat, lng))
      .filter((p) => p && p.distanceKm <= maxKm)
      .filter((p) => matchesTextFilter(p, q));
  } catch {
    return [];
  }
}

/* ==================== PUBLIC ENTRYPOINTS ==================== */

export async function searchNearbyPlaces({
  lat,
  lng,
  type = "all",
  radius = 8000,
  limit = 20,
  q = "",
  openNow = false,
}) {
  const cfg = getConfig();
  const provider = resolvePlacesProvider(cfg);
  const cleanQ = String(q || "").trim();
  const cacheKey = `${lat.toFixed(2)},${lng.toFixed(2)}|${type}|${radius}|${limit}|${cleanQ.toLowerCase()}|${openNow ? 1 : 0}|${provider}`;
  const cached = await getCached(cacheKey);
  if (cached) {
    const doctorOverlay = await fetchNearbyRegisteredDoctors({ lat, lng, radius, q: cleanQ, type });
    const merged = mergeAndDedupePlaces([doctorOverlay, cached.places], { limit, openNow });
    return { ...cached, places: merged, cached: true };
  }

  let places = [];
  let activeSource = provider;
  let error = null;

  try {
    if (provider === "google" && cfg.googlePlaces.enabled) {
      places = await fetchGooglePlaces({
        lat,
        lng,
        type,
        radius,
        limit,
        q: cleanQ,
        openNow,
        apiKey: cfg.googlePlaces.apiKey,
      });
    } else if (provider === "geoapify" && cfg.geoapify.enabled) {
      try {
        places = await fetchGeoapifyPlaces({
          lat,
          lng,
          type,
          radius,
          limit,
          q: cleanQ,
          openNow,
          apiKey: cfg.geoapify.apiKey,
        });
      } catch {
        activeSource = "osm";
        places = await fetchOverpassPlaces({ lat, lng, type, radius, limit, q: cleanQ, openNow });
      }
    } else {
      activeSource = "osm";
      places = await fetchOverpassPlaces({ lat, lng, type, radius, limit, q: cleanQ, openNow });
    }
  } catch (err) {
    error = err?.message || "Nearby places request failed";
  }

  const doctorOverlay = await fetchNearbyRegisteredDoctors({ lat, lng, radius, q: cleanQ, type });
  const merged = mergeAndDedupePlaces([doctorOverlay, places], { limit, openNow });

  const out = {
    source: activeSource,
    provider: activeSource,
    configured: true,
    googleConfigured: cfg.googlePlaces.enabled,
    geoapifyConfigured: cfg.geoapify.enabled,
    places: merged,
    ...(error && merged.length === 0 ? { error } : {}),
  };

  if (!error) {
    await setCached(cacheKey, out);
  }
  return out;
}

export async function geocodeArea(q) {
  const cfg = getConfig();
  const provider = resolvePlacesProvider(cfg);
  const clean = String(q || "").trim();
  const cacheKey = `geo|${clean.toLowerCase()}|${provider}`;
  const cached = await getCached(cacheKey);
  if (cached) return cached;

  let results = [];
  let activeSource = provider;

  if (provider === "google" && cfg.googlePlaces.enabled) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    let res;
    try {
      res = await fetch("https://places.googleapis.com/v1/places:searchText", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": cfg.googlePlaces.apiKey,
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
    results = (data.places || [])
      .filter((p) => typeof p.location?.latitude === "number")
      .map((p) => ({
        name: p.displayName?.text || p.formattedAddress || clean,
        address: p.formattedAddress || "",
        lat: p.location.latitude,
        lng: p.location.longitude,
      }));
  } else if (provider === "geoapify" && cfg.geoapify.enabled) {
    try {
      results = await geocodeGeoapify(clean, cfg.geoapify.apiKey);
    } catch {
      activeSource = "osm";
      results = await geocodeOsm(clean);
    }
  } else {
    activeSource = "osm";
    results = await geocodeOsm(clean);
  }

  const out = {
    source: activeSource,
    provider: activeSource,
    configured: true,
    googleConfigured: cfg.googlePlaces.enabled,
    geoapifyConfigured: cfg.geoapify.enabled,
    results,
  };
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
