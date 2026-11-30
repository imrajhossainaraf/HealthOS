import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { config } from "../config.js";
import {
  searchNearbyPlaces,
  geocodeArea,
  fetchPlacePhoto,
  PLACE_PHOTO_NAME_RE,
} from "../places.js";

export const placesRouter = Router();

const placesLimiter = rateLimit({
  windowMs: 60_000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
});
placesRouter.use(placesLimiter);

const VALID_TYPES = new Set(["all", "hospital", "clinic", "pharmacy"]);

placesRouter.get("/status", (req, res) => {
  res.json({ googleConfigured: config.googlePlaces.enabled });
});

placesRouter.get("/nearby", async (req, res, next) => {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (
      req.query.lat === undefined ||
      req.query.lng === undefined ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return res.status(400).json({ error: "Valid lat and lng query parameters are required" });
    }

    const type = String(req.query.type || "all").toLowerCase();
    if (!VALID_TYPES.has(type)) {
      return res.status(400).json({ error: "type must be one of: all, hospital, clinic, pharmacy" });
    }

    const rawRadius = Number(req.query.radius);
    const radius = Number.isFinite(rawRadius)
      ? Math.min(50_000, Math.max(500, rawRadius))
      : 8000;

    const rawLimit = Number(req.query.limit);
    const defaultLimit = type === "all" ? 24 : 20;
    const limit = Number.isFinite(rawLimit)
      ? Math.min(30, Math.max(1, Math.round(rawLimit)))
      : defaultLimit;

    const q = String(req.query.q || "").trim().slice(0, 120);
    const openNow = req.query.openNow === "true";

    const result = await searchNearbyPlaces({ lat, lng, type, radius, limit, q, openNow });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

placesRouter.get("/geocode", async (req, res, next) => {
  try {
    const q = String(req.query.q || "").trim();
    if (q.length < 2 || q.length > 120) {
      return res.status(400).json({ error: "Query q must be between 2 and 120 characters" });
    }
    const result = await geocodeArea(q);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

placesRouter.get("/photo", async (req, res, next) => {
  try {
    const name = String(req.query.name || "").trim();
    if (!PLACE_PHOTO_NAME_RE.test(name)) {
      return res.status(400).json({ error: "Invalid photo reference" });
    }
    const maxWidthPx = Number(req.query.maxWidthPx) || 480;
    const { buffer, contentType } = await fetchPlacePhoto(name, maxWidthPx);
    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.send(buffer);
  } catch (err) {
    if (err?.status === 400 || err?.status === 404 || err?.status === 502 || err?.status === 503) {
      return res.status(err.status).json({ error: err.message });
    }
    next(err);
  }
});
