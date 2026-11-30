import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { collections, toObjectId } from "../db.js";
import { requireAuth } from "../auth.js";
import { validate, donorSchema, donorAvailabilitySchema } from "../validation.js";

export const donorsRouter = Router();

const contactRevealLimiter = rateLimit({
  windowMs: 60 * 60_000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many contact reveals — please wait before requesting more." },
});

function maskPhone(phone) {
  const s = String(phone || "").trim();
  if (!s) return "";
  if (s.length <= 4) return "••••";
  const prefix = s.startsWith("+") ? s.slice(0, 4) : s.slice(0, 2);
  const suffix = s.slice(-2);
  return `${prefix}••••••${suffix}`;
}

function coarseCoord(v) {
  return typeof v === "number" ? Math.round(v * 200) / 200 : null;
}

const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;

function toClient(row, viewerId) {
  const lastDonatedAt = row.lastDonatedAt || null;
  const nextEligibleMs = lastDonatedAt ? new Date(lastDonatedAt).getTime() + NINETY_DAYS_MS : 0;
  const eligible = !lastDonatedAt || Number.isNaN(nextEligibleMs) || Date.now() >= nextEligibleMs;
  const nextEligibleDate = !eligible ? new Date(nextEligibleMs).toISOString().slice(0, 10) : null;

  return {
    id: row._id?.toString(),
    name: row.name,
    group: row.blood_group,
    area: row.area,
    phone: maskPhone(row.phone),
    hasPhone: Boolean(row.phone),
    available: row.available !== false,
    lastDonatedAt,
    eligible,
    nextEligibleDate,
    isOwner: Boolean(viewerId && row.userId === viewerId),
    lat: coarseCoord(row.lat),
    lng: coarseCoord(row.lng),
  };
}

// Authenticated read: prevents anonymous scraping of donor network.
donorsRouter.get("/", requireAuth, async (req, res, next) => {
  try {
    const query = {};
    if (req.query.group && req.query.group !== "All") {
      query.blood_group = req.query.group;
    }
    if (req.query.availableOnly === "true") {
      query.available = { $ne: false };
    }
    const area = (req.query.area || "").toString().trim();
    if (area) query.area = { $regex: escapeRegex(area), $options: "i" };

    const rows = await collections
      .donors()
      .find(query)
      .sort({ createdAt: -1 })
      .limit(500)
      .toArray();
    res.json({ donors: rows.map((r) => toClient(r, req.user.id)) });
  } catch (err) {
    next(err);
  }
});

// Reveal a donor's full phone number with rate limiting + audit trail.
donorsRouter.post("/:id/contact", requireAuth, contactRevealLimiter, async (req, res, next) => {
  try {
    const _id = toObjectId(req.params.id);
    if (!_id) return res.status(400).json({ error: "Invalid donor id" });
    const row = await collections.donors().findOne({ _id });
    if (!row) return res.status(404).json({ error: "Donor not found" });

    collections
      .auditLogs()
      .insertOne({
        type: "donor_contact_reveal",
        userId: req.user.id,
        donorId: row._id.toString(),
        createdAt: new Date(),
      })
      .catch(() => {});

    res.json({ name: row.name, phone: row.phone || "" });
  } catch (err) {
    next(err);
  }
});

donorsRouter.post("/", requireAuth, validate(donorSchema), async (req, res, next) => {
  try {
    const d = req.valid;
    const doc = {
      userId: req.user.id,
      name: d.name,
      blood_group: d.blood_group,
      area: d.area,
      phone: d.phone || "",
      available: true,
      lat: d.lat ?? null,
      lng: d.lng ?? null,
      createdAt: new Date().toISOString(),
    };
    const result = await collections.donors().insertOne(doc);
    res.status(201).json({ donor: toClient({ ...doc, _id: result.insertedId }, req.user.id) });
  } catch (err) {
    next(err);
  }
});

// Toggle availability (owner only).
donorsRouter.patch("/:id", requireAuth, validate(donorAvailabilitySchema), async (req, res, next) => {
  try {
    const _id = toObjectId(req.params.id);
    if (!_id) return res.status(400).json({ error: "Invalid donor id" });

    const updated = await collections.donors().findOneAndUpdate(
      { _id, userId: req.user.id },
      { $set: { available: req.valid.available, updatedAt: new Date().toISOString() } },
      { returnDocument: "after" }
    );
    const doc = updated?.value ?? updated;
    if (!doc) return res.status(404).json({ error: "Donor listing not found" });
    res.json({ donor: toClient(doc, req.user.id) });
  } catch (err) {
    next(err);
  }
});

// Log a completed donation (starts 90-day cooldown & pauses listing).
donorsRouter.post("/:id/log-donation", requireAuth, async (req, res, next) => {
  try {
    const _id = toObjectId(req.params.id);
    if (!_id) return res.status(400).json({ error: "Invalid donor id" });
    const now = new Date().toISOString();
    const updated = await collections.donors().findOneAndUpdate(
      { _id, userId: req.user.id },
      { $set: { lastDonatedAt: now, available: false, updatedAt: now } },
      { returnDocument: "after" }
    );
    const doc = updated?.value ?? updated;
    if (!doc) return res.status(404).json({ error: "Donor listing not found" });
    res.json({ donor: toClient(doc, req.user.id) });
  } catch (err) {
    next(err);
  }
});

// Remove own donor listing (owner only).
donorsRouter.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    const _id = toObjectId(req.params.id);
    if (!_id) return res.status(400).json({ error: "Invalid donor id" });
    const result = await collections.donors().deleteOne({ _id, userId: req.user.id });
    if (result.deletedCount === 0) {
      return res.status(404).json({ error: "Donor listing not found" });
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
