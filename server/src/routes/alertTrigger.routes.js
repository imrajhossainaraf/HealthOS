// Confirmation-gated revocable panic-link endpoints:
//   GET  /api/alert/p/:token -> validates token & returns display name without firing.
//   POST /api/alert/p/:token -> requires { confirm: true }, enforces 5-min cooldown,
//                               and notifies guardian + emergency contacts.
import { Router } from "express";
import { collections } from "../db.js";
import { sendSosEmail } from "../email.js";
import { emitToUser } from "../realtime.js";
import { sendPushToUsers } from "../push.js";
import { normalizePhone } from "../phone.js";
import { validate, panicConfirmSchema } from "../validation.js";

export const alertTriggerRouter = Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PANIC_COOLDOWN_MS = 5 * 60_000;

// Validate a panic token without sending alerts (safe for crawlers & link previews).
alertTriggerRouter.get("/p/:token", async (req, res, next) => {
  try {
    const token = String(req.params.token || "").trim();
    if (!token || token.length < 16) {
      return res.status(404).json({ error: "Invalid panic link" });
    }
    const owner = await collections
      .users()
      .findOne({ panicToken: token, verified: true }, { projection: { _id: 1, name: 1 } });
    if (!owner) return res.status(404).json({ error: "Panic link not found or expired" });

    const profileDoc = await collections
      .documents()
      .findOne({ userId: owner._id.toString(), key: "healthos:profile" });
    const displayName = profileDoc?.value?.name || owner.name || "this HealthOS member";

    res.json({ valid: true, displayName });
  } catch (err) {
    next(err);
  }
});

// Explicitly confirmed panic trigger with 5-minute per-user cooldown.
alertTriggerRouter.post("/p/:token", validate(panicConfirmSchema), async (req, res, next) => {
  try {
    const token = String(req.params.token || "").trim();
    if (!token || token.length < 16) {
      return res.status(404).json({ error: "Invalid panic link" });
    }

    const cutoff = new Date(Date.now() - PANIC_COOLDOWN_MS);
    const updated = await collections.users().findOneAndUpdate(
      {
        panicToken: token,
        verified: true,
        $or: [
          { lastPanicAlertAt: { $exists: false } },
          { lastPanicAlertAt: null },
          { lastPanicAlertAt: { $lt: cutoff } },
        ],
      },
      { $set: { lastPanicAlertAt: new Date() } },
      { returnDocument: "after" }
    );
    const owner = updated?.value ?? updated;
    if (!owner) {
      const existing = await collections
        .users()
        .findOne({ panicToken: token, verified: true }, { projection: { _id: 1 } });
      if (existing) {
        return res.status(429).json({
          error: "An alert was already sent recently. Call 999 if immediate help is needed.",
        });
      }
      return res.status(404).json({ error: "Panic link not found or revoked" });
    }

    const userId = owner._id.toString();
    const [profileDoc, contactsDoc] = await Promise.all([
      collections.documents().findOne({ userId, key: "healthos:profile" }),
      collections.documents().findOne({ userId, key: "healthos:emergencyContacts" }),
    ]);
    const profile = profileDoc?.value || {};
    const contacts = Array.isArray(contactsDoc?.value) ? contactsDoc.value : [];
    const ownerName = profile.name || owner.name || "A HealthOS user";

    const hasLatLng = typeof req.valid.lat === "number" && typeof req.valid.lng === "number";
    const alert = {
      victim: ownerName,
      reason: req.valid.note
        ? `Emergency alert via panic link — ${req.valid.note}`
        : "Emergency alert triggered via panic link",
      area: profile.area || profile.city || "",
      lat: hasLatLng ? req.valid.lat : null,
      lng: hasLatLng ? req.valid.lng : null,
      createdAt: new Date(),
    };

    const emails = new Map();
    const phones = new Set();
    if (EMAIL_RE.test(profile.guardianEmail || "")) {
      emails.set(
        profile.guardianEmail.toLowerCase(),
        profile.guardianName ? `guardian (${profile.guardianName})` : "guardian"
      );
    }
    if (profile.guardianPhone) {
      const p = normalizePhone(profile.guardianPhone);
      if (p) phones.add(p);
    }
    for (const c of contacts) {
      if (EMAIL_RE.test(c.email || "")) {
        emails.set(
          c.email.toLowerCase(),
          c.relation ? `emergency contact (${c.relation})` : "emergency contact"
        );
      }
      if (c.phone) {
        const p = normalizePhone(c.phone);
        if (p) phones.add(p);
      }
    }

    if (emails.size === 0 && phones.size === 0) {
      return res.json({
        ok: true,
        name: ownerName,
        notified: 0,
        toasted: 0,
        message: "No guardian or emergency contacts on file.",
      });
    }

    await Promise.all(
      [...emails].map(([email, relationship]) =>
        sendSosEmail(email, alert, { relationship })
      )
    );

    // Indexed lookup by email or normalized E.164 phone (no full-collection scan).
    const queryOr = [];
    if (emails.size > 0) queryOr.push({ email: { $in: [...emails.keys()] } });
    if (phones.size > 0) queryOr.push({ phone: { $in: [...phones] } });

    const matchedIds = new Set();
    if (queryOr.length > 0) {
      const matchedUsers = await collections
        .users()
        .find({ verified: true, $or: queryOr })
        .project({ _id: 1 })
        .toArray();
      for (const u of matchedUsers) matchedIds.add(u._id.toString());
    }
    matchedIds.delete(userId);

    const toastBody = `${ownerName} may need help — an emergency alert was triggered for them.`;
    for (const id of matchedIds) {
      emitToUser(id, "alert:incoming", { title: "🚨 Emergency alert", body: toastBody });
    }
    sendPushToUsers([...matchedIds], {
      title: "🚨 Emergency alert",
      body: toastBody,
      url: "/emergency",
    }).catch(() => {});

    collections
      .auditLogs()
      .insertOne({
        type: "panic_link_triggered",
        userId,
        notifiedCount: emails.size,
        toastedCount: matchedIds.size,
        createdAt: new Date(),
      })
      .catch(() => {});

    res.json({ ok: true, name: ownerName, notified: emails.size, toasted: matchedIds.size });
  } catch (err) {
    next(err);
  }
});
