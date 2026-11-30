// Public & self-service medical card routes.
// Public scans use an opaque, revocable `publicCardToken` and obey per-field
// privacy toggles. Sensitive PII (NID, Guardian NID, DOB, Home Address,
// Guardian Email) is NEVER returned on public endpoints.
import { createHash } from "node:crypto";
import { Router } from "express";
import {
  collections,
  toObjectId,
  newRandomToken,
  DEFAULT_CARD_PRIVACY,
  ensureUserTokens,
} from "../db.js";
import { requireAuth } from "../auth.js";
import { getUserEntitlements } from "../entitlements.js";
import { emitToUser } from "../realtime.js";
import { sendPushToUser } from "../push.js";
import {
  validate,
  cardPrivacySchema,
  rotateTokensSchema,
} from "../validation.js";

export const usersRouter = Router();

const PROFILE_KEY = "healthos:profile";
const CONTACTS_KEY = "healthos:emergencyContacts";

function hashIp(ip) {
  if (!ip) return "";
  return createHash("sha256").update(String(ip)).digest("hex").slice(0, 16);
}

async function docValue(userId, key) {
  const row = await collections.documents().findOne({ userId, key });
  return row?.value ?? null;
}

/** Assemble the privacy-filtered public emergency card for a user document. */
async function publicEmergencyCard(user) {
  const userId = user._id.toString();
  const privacy = { ...DEFAULT_CARD_PRIVACY, ...(user.cardPrivacy || {}) };
  const [profile, contacts] = await Promise.all([
    docValue(userId, PROFILE_KEY),
    docValue(userId, CONTACTS_KEY),
  ]);
  const p = profile || {};
  const list = Array.isArray(contacts) ? contacts : [];

  return {
    name: privacy.showName ? (p.name || user.name || "") : "HealthOS Member",
    bloodGroup: privacy.showBloodGroup ? (p.bloodGroup || "") : "",
    area: p.area || p.city || "",
    allergies: privacy.showAllergies && Array.isArray(p.allergies) ? p.allergies : [],
    conditions: privacy.showConditions && Array.isArray(p.conditions) ? p.conditions : [],
    medications: privacy.showMedications && Array.isArray(p.medications) ? p.medications : [],
    guardian:
      privacy.showGuardianPhone && (p.guardianName || p.guardianPhone)
        ? {
            name: p.guardianName || "",
            phone: p.guardianPhone || "",
          }
        : null,
    contacts: privacy.showContacts
      ? list.map((c) => ({
          name: c.name || "",
          relation: c.relation || "",
          phone: c.phone || "",
        }))
      : [],
    updatedAt: p.updatedAt || null,
  };
}

// POST /api/users/location — persist the signed-in user's latest coordinates.
usersRouter.post("/location", requireAuth, async (req, res, next) => {
  try {
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return res.status(400).json({ error: "Invalid coordinates" });
    }
    await collections.users().updateOne(
      { _id: toObjectId(req.user.id) },
      {
        $set: {
          lastLocation: { type: "Point", coordinates: [lng, lat] },
          lastLocationAt: new Date(),
        },
      }
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// GET /api/users/me/card-meta — tokens & privacy settings for the signed-in user.
usersRouter.get("/me/card-meta", requireAuth, async (req, res, next) => {
  try {
    const doc = await ensureUserTokens(req.userDoc);
    res.json({
      publicCardToken: doc.publicCardToken,
      panicToken: doc.panicToken,
      cardPrivacy: { ...DEFAULT_CARD_PRIVACY, ...(doc.cardPrivacy || {}) },
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/users/me/card-privacy — update what appears on the public QR card.
usersRouter.put(
  "/me/card-privacy",
  requireAuth,
  validate(cardPrivacySchema),
  async (req, res, next) => {
    try {
      const doc = await ensureUserTokens(req.userDoc);
      const nextPrivacy = {
        ...DEFAULT_CARD_PRIVACY,
        ...(doc.cardPrivacy || {}),
        ...req.valid,
      };
      await collections.users().updateOne(
        { _id: doc._id },
        { $set: { cardPrivacy: nextPrivacy } }
      );
      res.json({ cardPrivacy: nextPrivacy });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/users/me/rotate-tokens — immediately invalidate old QR / panic stickers.
usersRouter.post(
  "/me/rotate-tokens",
  requireAuth,
  validate(rotateTokensSchema),
  async (req, res, next) => {
    try {
      const doc = await ensureUserTokens(req.userDoc);
      const { target } = req.valid;
      const patch = {};
      if (target === "card" || target === "both") patch.publicCardToken = newRandomToken();
      if (target === "panic" || target === "both") patch.panicToken = newRandomToken();

      await collections.users().updateOne({ _id: doc._id }, { $set: patch });
      res.json({
        publicCardToken: patch.publicCardToken || doc.publicCardToken,
        panicToken: patch.panicToken || doc.panicToken,
        cardPrivacy: { ...DEFAULT_CARD_PRIVACY, ...(doc.cardPrivacy || {}) },
      });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/users/me/card-scans — recent QR scan & panic trigger events for owner.
usersRouter.get("/me/card-scans", requireAuth, async (req, res, next) => {
  try {
    const rows = await collections
      .auditLogs()
      .find({
        userId: req.user.id,
        type: { $in: ["card_scan", "panic_link_triggered"] },
      })
      .sort({ createdAt: -1 })
      .limit(20)
      .toArray();
    res.json({
      scans: rows.map((r) => ({
        id: r._id?.toString(),
        type: r.type,
        createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/users/me/entitlements — plan limits and current usage metrics.
usersRouter.get("/me/entitlements", requireAuth, async (req, res, next) => {
  try {
    const uid = req.user.id;
    const entitlements = getUserEntitlements(req.userDoc);
    const [careCircleMembers, vitalsCount, activeBloodRequests] = await Promise.all([
      collections
        .careMemberships()
        .countDocuments({ $or: [{ ownerUserId: uid }, { memberUserId: uid }] }),
      collections.vitals().countDocuments({ userId: uid }),
      collections.bloodRequests().countDocuments({ userId: uid, status: "open" }),
    ]);
    res.json({
      entitlements,
      usage: {
        careCircleMembers,
        vitalsCount,
        activeBloodRequests,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/users/card/:token — public QR scan lookup (opaque token only).
usersRouter.get("/card/:token", async (req, res, next) => {
  try {
    const token = String(req.params.token || "").trim();
    if (!token || token.length < 16) {
      return res.status(404).json({ error: "Card not found" });
    }
    const user = await collections.users().findOne({ publicCardToken: token });
    if (!user) return res.status(404).json({ error: "Card not found" });

    const privacy = { ...DEFAULT_CARD_PRIVACY, ...(user.cardPrivacy || {}) };
    if (!privacy.enabled) {
      return res.status(404).json({ error: "Public card is disabled by owner" });
    }

    const userId = user._id.toString();
    // Best-effort scan audit log + live owner notification.
    collections
      .auditLogs()
      .insertOne({
        type: "card_scan",
        userId,
        ipHash: hashIp(req.ip),
        createdAt: new Date(),
      })
      .catch(() => {});

    if (privacy.notifyOnScan !== false) {
      emitToUser(userId, "card:scanned", { scannedAt: new Date().toISOString() });
      sendPushToUser(userId, {
        title: "Health ID Scanned",
        body: "Your public emergency Health ID QR card was just viewed.",
        url: "/profile",
      }).catch(() => {});
    }

    res.json({ card: await publicEmergencyCard(user) });
  } catch (err) {
    next(err);
  }
});
