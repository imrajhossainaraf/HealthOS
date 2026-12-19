import "server-only";
// Durable priority-based SOS orchestration:
// - Priority 1 (t=0s): Family Care Circle + Primary Guardian + Dependent family emails
// - Priority 2 (configurable escalation delay): Emergency Contacts & Nearby Community Volunteers
// Uses Upstash QStash delayed signed callbacks in prod, tracked local timers in dev/test.
import { Client as QStashClient, Receiver as QStashReceiver } from "@upstash/qstash";
import { timingSafeEqual } from "node:crypto";
import { getConfig } from "./config.js";
import { getCollections, toObjectId } from "./db.js";
import { sendSosEmail } from "./email.js";
import { createNotifications } from "./notifications.js";
import { sendPushToUsers } from "./push.js";
import { normalizePhone } from "./phone.js";
import { emitToAuthed, emitToUser, listRawVolunteers } from "./realtime.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NEARBY_MEMBER_LIMIT = 80;
const LOCATION_FRESHNESS_MS = 30 * 24 * 3600_000;
export const SOS_COOLDOWN_MS = 2 * 60_000;

const globalSos =
  globalThis.__healthosSos ||
  (globalThis.__healthosSos = { localTimers: new Map(), qstash: null, qstashToken: "" });

function getQStash() {
  const { qstash } = getConfig();
  if (!qstash.enabled) return null;
  const sig = `${qstash.url}|${qstash.token}`;
  if (!globalSos.qstash || globalSos.qstashToken !== sig) {
    globalSos.qstash = new QStashClient({
      token: qstash.token,
      ...(qstash.url ? { baseUrl: qstash.url } : {}),
    });
    globalSos.qstashToken = sig;
  }
  return globalSos.qstash;
}

function isPublicCallbackUrl(url) {
  try {
    const u = new URL(url);
    return (
      (u.protocol === "https:" || u.protocol === "http:") &&
      u.hostname !== "localhost" &&
      u.hostname !== "127.0.0.1" &&
      u.hostname !== "::1"
    );
  } catch {
    return false;
  }
}

function calcAgeFromDob(dob) {
  if (!dob) return null;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  const diff = Date.now() - d.getTime();
  const years = Math.floor(diff / (365.25 * 24 * 3600 * 1000));
  return years >= 0 && years <= 130 ? years : null;
}

function sanitizeAvatarDataUrl(raw) {
  if (typeof raw !== "string") return "";
  if (raw.length > 180_000) return "";
  if (
    raw.startsWith("data:image/jpeg;base64,") ||
    raw.startsWith("data:image/png;base64,") ||
    raw.startsWith("data:image/webp;base64,")
  ) {
    return raw;
  }
  return "";
}

function toCleanStringArray(val, max = 20) {
  if (!Array.isArray(val)) return [];
  return val
    .map((x) => String(x || "").trim())
    .filter(Boolean)
    .slice(0, max);
}

/**
 * Assemble the privacy-scoped SOS medical & personal snapshot attached to an alert.
 * Gives responders essential clinical context without exposing NID, street address, or private emails.
 */
export async function buildSosMedicalSnapshot(userId, userDoc = null) {
  const { documents, careMemberships, users } = await getCollections();
  const [profileDoc, contactsDoc, memberships] = await Promise.all([
    documents.findOne({ userId, key: "healthos:profile" }),
    documents.findOne({ userId, key: "healthos:emergencyContacts" }),
    careMemberships
      .find({ $or: [{ ownerUserId: userId }, { memberUserId: userId }] })
      .toArray(),
  ]);

  const profile = profileDoc?.value || {};
  const contacts = Array.isArray(contactsDoc?.value) ? contactsDoc.value : [];

  const peerMeta = [];
  const peerOids = [];
  const peerRelMap = new Map();
  for (const m of memberships) {
    const peerId = m.ownerUserId === userId ? m.memberUserId : m.ownerUserId;
    if (!peerId || peerId === userId) continue;
    peerRelMap.set(peerId, m.relation || "family");
    const oid = toObjectId(peerId);
    if (oid) peerOids.push(oid);
  }
  if (peerOids.length > 0) {
    const peerDocs = await users
      .find({ _id: { $in: peerOids } }, { projection: { name: 1, phone: 1 } })
      .toArray();
    for (const peer of peerDocs) {
      peerMeta.push({
        name: peer.name || "Family member",
        relation: peerRelMap.get(peer._id.toString()) || "family",
        phone: peer.phone || "",
      });
    }
  }

  return {
    identity: {
      name: profile.name || userDoc?.name || "HealthORE Member",
      age: calcAgeFromDob(profile.dob),
      gender: profile.gender || "",
      photoDataUrl: sanitizeAvatarDataUrl(profile.photoDataUrl),
    },
    contacts: {
      guardian:
        profile.guardianName || profile.guardianPhone
          ? {
              name: profile.guardianName || "Guardian",
              phone: profile.guardianPhone || "",
            }
          : null,
      emergencyContacts: contacts.slice(0, 6).map((c) => ({
        name: c.name || "Emergency Contact",
        relation: c.relation || "",
        phone: c.phone || "",
      })),
      familyCircle: peerMeta.slice(0, 6),
    },
    medical: {
      bloodGroup: profile.bloodGroup || "",
      allergies: toCleanStringArray(profile.allergies, 20),
    },
    medicalHistory: {
      conditions: toCleanStringArray(profile.conditions, 20),
      medications: toCleanStringArray(profile.medications, 25),
    },
    safety: {
      criticalWarnings: toCleanStringArray(profile.criticalWarnings, 15),
    },
  };
}

export function alertToClient(row) {
  const created =
    row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt;
  const cancelledAt =
    row.cancelledAt instanceof Date
      ? row.cancelledAt.toISOString()
      : row.cancelledAt || null;
  const locationUpdatedAt =
    row.locationUpdatedAt instanceof Date
      ? row.locationUpdatedAt.toISOString()
      : row.locationUpdatedAt || created;

  return {
    id: row._id?.toString(),
    userId: row.userId || null,
    victim: row.victim || row.medicalSnapshot?.identity?.name || "Someone",
    reason: row.reason || "Emergency",
    area: row.area || "",
    lat: row.lat ?? null,
    lng: row.lng ?? null,
    accuracy: row.accuracy ?? null,
    stage: row.stage || 1,
    status: row.status || "active",
    escalationDelaySec: row.escalationDelaySec ?? null,
    medicalSnapshot: row.medicalSnapshot || null,
    notifiedCount: Array.isArray(row.notifiedUserIds) ? row.notifiedUserIds.length : 0,
    createdAt: created,
    cancelledAt,
    locationUpdatedAt,
    // Expose only userId, display name, live tracking telemetry, and timestamp — never leak responder emails.
    responders: Array.isArray(row.responders)
      ? row.responders.map((r) => ({
          userId: r.userId || null,
          name: r.name || "Responder",
          at: r.at instanceof Date ? r.at.toISOString() : r.at,
          status: r.status || "en_route",
          lat: typeof r.lat === "number" ? r.lat : null,
          lng: typeof r.lng === "number" ? r.lng : null,
          accuracy: typeof r.accuracy === "number" ? r.accuracy : null,
          heading: typeof r.heading === "number" ? r.heading : null,
          speed: typeof r.speed === "number" ? r.speed : null,
          locationUpdatedAt:
            r.locationUpdatedAt instanceof Date
              ? r.locationUpdatedAt.toISOString()
              : r.locationUpdatedAt || null,
        }))
      : [],
  };
}

function distanceKm(a, b) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export async function rememberUserLocation(userId, lat, lng) {
  if (!userId || typeof lat !== "number" || typeof lng !== "number") return;
  const oid = toObjectId(userId);
  if (!oid) return;
  try {
    const { users } = await getCollections();
    await users.updateOne(
      { _id: oid },
      {
        $set: {
          lastLocation: { type: "Point", coordinates: [lng, lat] },
          lastLocationAt: new Date(),
        },
      }
    );
  } catch (err) {
    console.error("[location] remember failed:", err?.message || err);
  }
}

async function nearbyByGeo(lat, lng, radiusKm, victimOid, out) {
  const { users } = await getCollections();
  const query = {
    verified: true,
    lastLocationAt: { $gte: new Date(Date.now() - LOCATION_FRESHNESS_MS) },
    lastLocation: {
      $near: {
        $geometry: { type: "Point", coordinates: [lng, lat] },
        $maxDistance: Math.max(1, radiusKm) * 1000,
      },
    },
  };
  if (victimOid) query._id = { $ne: victimOid };

  const matched = await users
    .find(query)
    .limit(NEARBY_MEMBER_LIMIT)
    .project({ email: 1 })
    .toArray();
  for (const u of matched) {
    if (EMAIL_RE.test(u.email || "")) {
      out.set(u.email.toLowerCase(), "nearby HealthOS member");
    }
  }
}

async function nearbyByArea(area, victimUserId, out) {
  const tokens = String(area || "")
    .split(/[^\p{L}\p{N}]+/u)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3);
  if (!tokens.length) return;

  const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const areaRe = new RegExp(escaped.join("|"), "i");

  const { documents, users } = await getCollections();
  const profiles = await documents
    .find({ key: "healthos:profile", "value.area": { $regex: areaRe } })
    .limit(NEARBY_MEMBER_LIMIT)
    .toArray();

  const userIds = profiles
    .map((p) => p.userId)
    .filter((id) => id && id !== victimUserId)
    .map((id) => toObjectId(id))
    .filter(Boolean);
  if (!userIds.length) return;

  const matched = await users
    .find({ _id: { $in: userIds }, verified: true })
    .project({ email: 1 })
    .toArray();
  for (const u of matched) {
    if (EMAIL_RE.test(u.email || "") && !out.has(u.email.toLowerCase())) {
      out.set(u.email.toLowerCase(), "nearby HealthOS member");
    }
  }
}

async function findNearbyMembers({ lat, lng, area }, victimUserId, radiusKm = 5) {
  const out = new Map();
  const victimOid = victimUserId ? toObjectId(victimUserId) : null;
  try {
    if (typeof lat === "number" && typeof lng === "number") {
      await nearbyByGeo(lat, lng, radiusKm, victimOid, out);
    }
    await nearbyByArea(area, victimUserId, out);
  } catch (err) {
    console.error("[sos] nearby member lookup failed:", err?.message || err);
  }
  return out;
}

async function recordNotifiedUsers(alertId, userIds) {
  const oid = toObjectId(alertId);
  if (!oid || !userIds?.length) return;
  try {
    const { alerts } = await getCollections();
    await alerts.updateOne(
      { _id: oid },
      { $addToSet: { notifiedUserIds: { $each: userIds } } }
    );
  } catch (err) {
    console.error("[sos] recordNotifiedUsers failed:", err?.message || err);
  }
}

async function dispatchAlertRecipients(
  victimUserId,
  payload,
  emailMap,
  phoneSet = new Set(),
  directUserIds = new Set(),
  { emitFullSos = false } = {}
) {
  if (emailMap.size === 0 && phoneSet.size === 0 && directUserIds.size === 0) return 0;

  if (emailMap.size > 0) {
    await Promise.all(
      [...emailMap].map(([email, relationship]) =>
        sendSosEmail(email, payload, { relationship })
      )
    ).catch((err) => console.error("[sos email] send failed:", err?.message || err));
  }

  const queryOr = [];
  if (emailMap.size > 0) queryOr.push({ email: { $in: [...emailMap.keys()] } });
  if (phoneSet.size > 0) queryOr.push({ phone: { $in: [...phoneSet] } });

  const matchedIds = new Set();
  for (const id of directUserIds) {
    if (id && id !== victimUserId) matchedIds.add(String(id));
  }
  if (queryOr.length > 0) {
    try {
      const { users } = await getCollections();
      const matched = await users
        .find({ verified: true, $or: queryOr })
        .project({ _id: 1 })
        .toArray();
      for (const u of matched) {
        const id = u._id.toString();
        if (id !== victimUserId) matchedIds.add(id);
      }
    } catch (err) {
      console.error("[sos] recipient match failed:", err?.message || err);
    }
  }

  const recipientIds = [...matchedIds];
  if (recipientIds.length > 0 && payload.id) {
    await recordNotifiedUsers(payload.id, recipientIds);
  }

  const detailsUrl = payload.id ? `/emergency/${payload.id}` : "/emergency";
  const bloodTag = payload.medicalSnapshot?.medical?.bloodGroup
    ? ` · Blood ${payload.medicalSnapshot.medical.bloodGroup}`
    : "";
  const noticeBody = `${payload.victim} needs help — ${payload.reason}${payload.area ? ` · ${payload.area}` : ""}${bloodTag}.`;

  await Promise.all([
    ...recipientIds.map((id) =>
      emitToUser(id, "alert:incoming", {
        id: payload.id || null,
        title: "🚨 Emergency SOS",
        body: noticeBody,
        url: detailsUrl,
      })
    ),
    ...(emitFullSos
      ? recipientIds.map((id) => emitToUser(id, "sos:alert", payload))
      : []),
    recipientIds.length > 0
      ? createNotifications(recipientIds, {
          category: "emergency",
          title: `🚨 Emergency SOS: ${payload.victim}`,
          body: noticeBody,
          url: detailsUrl,
          urgent: true,
          meta: { alertId: payload.id || null, reason: payload.reason },
        })
      : Promise.resolve(),
    recipientIds.length > 0
      ? sendPushToUsers(recipientIds, {
          title: `🚨 Emergency SOS: ${payload.victim}`,
          body: noticeBody,
          url: detailsUrl,
          tag: payload.id ? `sos-${payload.id}` : "healthos-sos",
          urgent: true,
        }).catch(() => {})
      : Promise.resolve(),
  ]);

  return Math.max(emailMap.size, recipientIds.length);
}

/** Priority 1 (t=0s): Guardian + Dependent Family Profiles + Connected Care Circle accounts. */
export async function runStage1(userId, payload) {
  const { documents, careMemberships, users } = await getCollections();
  const [profileDoc, familyDoc, memberships] = await Promise.all([
    documents.findOne({ userId, key: "healthos:profile" }),
    documents.findOne({ userId, key: "healthos:family" }),
    careMemberships
      .find({ $or: [{ ownerUserId: userId }, { memberUserId: userId }] })
      .toArray(),
  ]);
  const profile = profileDoc?.value || {};
  const family = Array.isArray(familyDoc?.value) ? familyDoc.value : [];

  const emails = new Map();
  const phones = new Set();
  const directUserIds = new Set();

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
  for (const m of family) {
    if (EMAIL_RE.test(m.email || "")) {
      emails.set(
        m.email.toLowerCase(),
        m.relation ? `family (${m.relation})` : "family member"
      );
    }
  }

  // Include all linked Family Care Circle accounts (both directions) so installed PWAs
  // always receive Priority 1 SOS push alerts, live SOS cards, sirens, and emails.
  const peerRelationById = new Map();
  const peerOids = [];
  for (const m of memberships) {
    const peerId = m.ownerUserId === userId ? m.memberUserId : m.ownerUserId;
    if (!peerId || peerId === userId) continue;
    directUserIds.add(peerId);
    peerRelationById.set(peerId, m.relation || "care circle");
    const oid = toObjectId(peerId);
    if (oid) peerOids.push(oid);
  }

  if (peerOids.length > 0) {
    const peerDocs = await users
      .find({ _id: { $in: peerOids } }, { projection: { email: 1, phone: 1 } })
      .toArray();
    for (const peer of peerDocs) {
      const pid = peer._id.toString();
      const rel = peerRelationById.get(pid);
      if (EMAIL_RE.test(peer.email || "") && !emails.has(peer.email.toLowerCase())) {
        emails.set(peer.email.toLowerCase(), `care circle (${rel})`);
      }
      if (peer.phone) {
        const p = normalizePhone(peer.phone);
        if (p) phones.add(p);
      }
    }
  }

  return dispatchAlertRecipients(userId, payload, emails, phones, directUserIds, {
    emitFullSos: true,
  });
}

/** Stage 2: Saved Emergency Contacts. */
export async function runStage2(userId, payload) {
  const { documents } = await getCollections();
  const contactsDoc = await documents.findOne({ userId, key: "healthos:emergencyContacts" });
  const contacts = Array.isArray(contactsDoc?.value) ? contactsDoc.value : [];

  const emails = new Map();
  const phones = new Set();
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

  return dispatchAlertRecipients(userId, payload, emails, phones, new Set(), {
    emitFullSos: true,
  });
}

/** Stage 3 (Community Volunteers): Nearby online volunteers & verified nearby network members. */
export async function runStage3(userId, payload, radiusKm = 5) {
  const emails = new Map();
  const directUserIds = new Set();
  let onlineReached = 0;

  const volunteers = await listRawVolunteers();
  for (const v of volunteers) {
    if (v.userId === userId) continue;
    if (
      typeof payload.lat === "number" &&
      typeof payload.lng === "number" &&
      distanceKm({ lat: payload.lat, lng: payload.lng }, v) <= radiusKm
    ) {
      onlineReached += 1;
      if (v.userId) directUserIds.add(v.userId);
      if (EMAIL_RE.test(v.email || "")) {
        emails.set(v.email.toLowerCase(), "nearby responder");
      }
    }
  }

  const nearby = await findNearbyMembers(payload, userId, radiusKm);
  for (const [email, relationship] of nearby) {
    if (!emails.has(email)) emails.set(email, relationship);
  }

  const offlineCount = await dispatchAlertRecipients(
    userId,
    payload,
    emails,
    new Set(),
    directUserIds,
    { emitFullSos: false }
  );
  return { onlineReached, offlineCount };
}

/**
 * Atomically advance an active alert to Stage 2 or Stage 3 and execute its notifications.
 * Fully idempotent: returns `{ skipped: true }` if alert was cancelled, deleted, or
 * already reached/passed `targetStage`.
 */
export async function executeEscalationStage(
  alertId,
  targetStage,
  { radiusKm = 5, excludeSocketId } = {}
) {
  const oid = toObjectId(alertId);
  if (!oid || (targetStage !== 2 && targetStage !== 3)) {
    return { skipped: true, reason: "invalid_args" };
  }

  const { alerts } = await getCollections();
  const updated = await alerts.findOneAndUpdate(
    { _id: oid, status: "active", stage: { $lt: targetStage } },
    { $set: { stage: targetStage, updatedAt: new Date() } },
    { returnDocument: "after" }
  );
  const doc = updated?.value ?? updated;
  if (!doc) {
    return { skipped: true, reason: "inactive_or_already_escalated" };
  }

  const payload = alertToClient(doc);

  if (targetStage === 2) {
    const stage2Count = await runStage2(doc.userId, payload);
    await emitToUser(doc.userId, "sos:stage", {
      id: alertId,
      stage: 2,
      label: "Emergency Contacts",
      notifiedCount: stage2Count,
    });
    return { skipped: false, stage: 2, notifiedCount: stage2Count };
  }

  await emitToAuthed("sos:alert", payload, { excludeSocketId });
  const { onlineReached, offlineCount } = await runStage3(doc.userId, payload, radiusKm);
  await emitToUser(doc.userId, "sos:stage", {
    id: alertId,
    stage: 3,
    label: "Community Volunteers & Responders",
    reachedCount: onlineReached,
  });
  return { skipped: false, stage: 3, onlineReached, offlineCount };
}

/**
 * Schedule configurable priority escalation:
 * - Stage 2 (Emergency Contacts): half of volunteer delay (or cfg.sosStage2Ms)
 * - Stage 3 (Community Volunteers & Responders): escalationDelaySec * 1000 (or cfg.sosStage3Ms)
 */
export async function scheduleSosEscalations({
  alertId,
  radiusKm = 5,
  origin,
  excludeSocketId,
  escalationDelaySec,
}) {
  const cfg = getConfig();
  const qstash = getQStash();
  const baseUrl = (origin || cfg.siteUrl).replace(/\/+$/, "");
  const targetUrl = `${baseUrl}/api/internal/sos/escalate`;

  const stage3Ms =
    typeof escalationDelaySec === "number" && escalationDelaySec >= 0
      ? escalationDelaySec * 1000
      : cfg.sosStage3Ms;
  const stage2Ms =
    typeof escalationDelaySec === "number" && escalationDelaySec >= 0
      ? Math.min(cfg.sosStage2Ms, Math.floor(stage3Ms / 2))
      : cfg.sosStage2Ms;

  // Immediate community escalation if user explicitly selected 0s escalation rule
  if (stage3Ms === 0) {
    await executeEscalationStage(alertId, 2, { radiusKm }).catch(() => {});
    await executeEscalationStage(alertId, 3, { radiusKm, excludeSocketId }).catch(() => {});
    return { mode: "immediate", messageIds: [] };
  }

  if (qstash && isPublicCallbackUrl(targetUrl)) {
    const delay2 = Math.max(1, Math.ceil(stage2Ms / 1000));
    const delay3 = Math.max(delay2 + 1, Math.ceil(stage3Ms / 1000));

    try {
      const [m2, m3] = await Promise.all([
        qstash.publishJSON({
          url: targetUrl,
          body: { alertId, stage: 2, radiusKm },
          delay: delay2,
          retries: 2,
        }),
        qstash.publishJSON({
          url: targetUrl,
          body: { alertId, stage: 3, radiusKm, excludeSocketId },
          delay: delay3,
          retries: 2,
        }),
      ]);
      const messageIds = [m2?.messageId, m3?.messageId].filter(Boolean);
      if (messageIds.length > 0) {
        const oid = toObjectId(alertId);
        if (oid) {
          const { alerts } = await getCollections();
          await alerts.updateOne({ _id: oid }, { $set: { qstashMessageIds: messageIds } });
        }
      }
      return { mode: "qstash", messageIds };
    } catch (err) {
      console.error("[sos] QStash scheduling failed:", err?.message || err);
    }
  }

  // Local dev/test timer fallback (unconfigured QStash or localhost).
  clearLocalTimers(alertId);
  const t2 = setTimeout(() => {
    executeEscalationStage(alertId, 2, { radiusKm }).catch((err) =>
      console.error("[sos] stage 2 failed:", err?.message || err)
    );
  }, stage2Ms);
  const t3 = setTimeout(() => {
    executeEscalationStage(alertId, 3, { radiusKm, excludeSocketId })
      .catch((err) => console.error("[sos] stage 3 failed:", err?.message || err))
      .finally(() => globalSos.localTimers.delete(String(alertId)));
  }, stage3Ms);

  t2.unref?.();
  t3.unref?.();
  globalSos.localTimers.set(String(alertId), [t2, t3]);
  return { mode: "local", messageIds: [] };
}

/**
 * Owner-only cancel: marks status="cancelled" (never hard-deletes), stops pending
 * escalations, and notifies every recipient & responder so no one can still respond.
 */
export async function cancelSosAlert(alertId, ownerUserId) {
  const oid = toObjectId(alertId);
  if (!oid) return { ok: false, status: 400, error: "Invalid alert id" };

  const { alerts } = await getCollections();
  const now = new Date();
  const updated = await alerts.findOneAndUpdate(
    { _id: oid, userId: ownerUserId, status: "active" },
    { $set: { status: "cancelled", cancelledAt: now, updatedAt: now } },
    { returnDocument: "after" }
  );
  const doc = updated?.value ?? updated;
  if (!doc) {
    const existing = await alerts.findOne(
      { _id: oid, userId: ownerUserId },
      { projection: { status: 1 } }
    );
    if (existing?.status === "cancelled") {
      return { ok: true, alreadyCancelled: true, id: alertId, doc: existing };
    }
    return { ok: false, status: 404, error: "Alert not found" };
  }

  await cancelSosEscalations(doc);

  const recipientSet = new Set();
  if (Array.isArray(doc.notifiedUserIds)) {
    for (const uid of doc.notifiedUserIds) {
      if (uid && uid !== ownerUserId) recipientSet.add(String(uid));
    }
  }
  if (Array.isArray(doc.responders)) {
    for (const r of doc.responders) {
      if (r?.userId && r.userId !== ownerUserId) recipientSet.add(String(r.userId));
    }
  }
  const recipientIds = [...recipientSet];
  const cancelBody = `${doc.victim || "The caller"} cancelled their emergency SOS (${doc.reason || "Emergency"}). No response is needed.`;
  const cancelPayload = {
    id: alertId,
    victim: doc.victim || "Caller",
    reason: doc.reason || "Emergency",
    status: "cancelled",
    cancelledAt: now.toISOString(),
  };

  const notifyWork = async () => {
    await Promise.all([
      emitToAuthed("sos:cancel", cancelPayload),
      ...recipientIds.map((uid) => emitToUser(uid, "sos:cancelled", cancelPayload)),
      recipientIds.length > 0
        ? createNotifications(recipientIds, {
            category: "emergency",
            title: `SOS Cancelled — ${doc.victim || "Emergency"}`,
            body: cancelBody,
            url: `/emergency/${alertId}`,
            urgent: false,
            meta: { alertId, cancelled: true },
          })
        : Promise.resolve(),
      recipientIds.length > 0
        ? sendPushToUsers(recipientIds, {
            title: `SOS Cancelled — ${doc.victim || "Emergency"}`,
            body: cancelBody,
            url: `/emergency/${alertId}`,
            tag: `sos-${alertId}`,
            urgent: false,
          }).catch(() => {})
        : Promise.resolve(),
    ]);
  };

  return { ok: true, id: alertId, doc, recipientIds, notifyWork };
}

/** Update live GPS coordinates on an active SOS and broadcast to authorized viewers. */
export async function updateSosLocation(
  alertId,
  ownerUserId,
  { lat, lng, accuracy = null, heading = null, speed = null }
) {
  const oid = toObjectId(alertId);
  if (!oid) return { ok: false, status: 400, error: "Invalid alert id" };

  const { alerts } = await getCollections();
  const now = new Date();
  const updated = await alerts.findOneAndUpdate(
    { _id: oid, userId: ownerUserId, status: "active" },
    {
      $set: {
        lat,
        lng,
        accuracy,
        heading,
        speed,
        locationUpdatedAt: now,
        updatedAt: now,
      },
    },
    { returnDocument: "after" }
  );
  const doc = updated?.value ?? updated;
  if (!doc) {
    return { ok: false, status: 404, error: "Active SOS alert not found" };
  }

  const locPayload = {
    id: alertId,
    lat,
    lng,
    accuracy,
    heading,
    speed,
    locationUpdatedAt: now.toISOString(),
  };

  const targetIds = new Set();
  for (const uid of doc.notifiedUserIds || []) {
    if (uid && uid !== ownerUserId) targetIds.add(String(uid));
  }
  for (const r of doc.responders || []) {
    if (r?.userId && r.userId !== ownerUserId) targetIds.add(String(r.userId));
  }

  const broadcastWork = async () => {
    await Promise.all([
      rememberUserLocation(ownerUserId, lat, lng),
      // Broadcast live GPS movement to every signed-in user's /emergency map while SOS is active.
      emitToAuthed("sos:location", locPayload),
      ...[...targetIds].map((uid) => emitToUser(uid, "sos:location", locPayload)),
    ]);
  };

  return { ok: true, location: locPayload, broadcastWork };
}

/**
 * Update an accepted responder's live GPS telemetry and/or arrival status on an active SOS
 * and broadcast `sos:responder-location` to the caller, notified recipients, and Command Radar.
 */
export async function updateResponderLocation(
  alertId,
  responderUserId,
  { lat, lng, accuracy = null, heading = null, speed = null, status }
) {
  const oid = toObjectId(alertId);
  if (!oid) return { ok: false, status: 400, error: "Invalid alert id" };

  const { alerts } = await getCollections();
  const existing = await alerts.findOne({ _id: oid });
  if (!existing) {
    return { ok: false, status: 404, error: "SOS alert not found" };
  }
  if (existing.status !== "active") {
    return {
      ok: false,
      status: 409,
      error: "This SOS alert has been cancelled and tracking has stopped.",
    };
  }
  const prevResponder = (existing.responders || []).find(
    (r) => r?.userId === responderUserId
  );
  if (!prevResponder) {
    return {
      ok: false,
      status: 403,
      error: "Respond to this SOS alert before sharing live responder location.",
    };
  }

  const now = new Date();
  const hasCoords = typeof lat === "number" && typeof lng === "number";
  const setFields = { updatedAt: now };
  if (hasCoords) {
    setFields["responders.$.lat"] = lat;
    setFields["responders.$.lng"] = lng;
    setFields["responders.$.accuracy"] = accuracy;
    setFields["responders.$.heading"] = heading;
    setFields["responders.$.speed"] = speed;
    setFields["responders.$.locationUpdatedAt"] = now;
  }
  if (status) {
    setFields["responders.$.status"] = status;
  }

  const updated = await alerts.findOneAndUpdate(
    { _id: oid, status: "active", "responders.userId": responderUserId },
    { $set: setFields },
    { returnDocument: "after" }
  );
  const doc = updated?.value ?? updated;
  if (!doc) {
    return { ok: false, status: 409, error: "Active SOS responder record could not be updated" };
  }

  const fresh =
    (doc.responders || []).find((r) => r?.userId === responderUserId) || prevResponder;
  const responderPayload = {
    id: alertId,
    userId: fresh.userId,
    name: fresh.name || "Responder",
    at: fresh.at instanceof Date ? fresh.at.toISOString() : fresh.at,
    status: fresh.status || "en_route",
    lat: typeof fresh.lat === "number" ? fresh.lat : null,
    lng: typeof fresh.lng === "number" ? fresh.lng : null,
    accuracy: typeof fresh.accuracy === "number" ? fresh.accuracy : null,
    heading: typeof fresh.heading === "number" ? fresh.heading : null,
    speed: typeof fresh.speed === "number" ? fresh.speed : null,
    locationUpdatedAt:
      fresh.locationUpdatedAt instanceof Date
        ? fresh.locationUpdatedAt.toISOString()
        : fresh.locationUpdatedAt || now.toISOString(),
  };

  const targetIds = new Set();
  if (doc.userId && doc.userId !== responderUserId) targetIds.add(String(doc.userId));
  for (const uid of doc.notifiedUserIds || []) {
    if (uid && uid !== responderUserId) targetIds.add(String(uid));
  }
  for (const r of doc.responders || []) {
    if (r?.userId && r.userId !== responderUserId) targetIds.add(String(r.userId));
  }

  const justArrived =
    status === "arrived" && prevResponder.status !== "arrived" && Boolean(doc.userId);
  const detailsUrl = `/emergency/${alertId}`;

  const broadcastWork = async () => {
    await Promise.all([
      hasCoords ? rememberUserLocation(responderUserId, lat, lng) : Promise.resolve(),
      emitToAuthed("sos:responder-location", { id: alertId, responder: responderPayload }),
      ...[...targetIds].map((uid) =>
        emitToUser(uid, "sos:responder-location", { id: alertId, responder: responderPayload })
      ),
      ...(justArrived
        ? [
            createNotifications([doc.userId], {
              category: "emergency",
              title: "Responder Arrived",
              body: `${responderPayload.name} has arrived at your emergency location.`,
              url: detailsUrl,
              urgent: true,
              meta: { alertId, responderUserId, status: "arrived" },
            }),
            sendPushToUsers([doc.userId], {
              title: "Responder Arrived",
              body: `${responderPayload.name} has arrived at your location.`,
              url: detailsUrl,
              tag: `sos-arrived-${alertId}`,
              urgent: true,
            }).catch(() => {}),
          ]
        : []),
    ]);
  };

  return { ok: true, responder: responderPayload, broadcastWork };
}

/** Check if an authenticated user is authorized to view a specific SOS alert. */
export async function canViewSosAlert(alertDoc, viewerUserId) {
  if (!alertDoc || !viewerUserId) return false;
  if (alertDoc.userId === viewerUserId) return true;
  // While an SOS is active, every signed-in user can see it on the /emergency map and help respond.
  if (alertDoc.status === "active") return true;
  if (alertDoc.stage >= 3) return true;
  if (Array.isArray(alertDoc.notifiedUserIds) && alertDoc.notifiedUserIds.includes(viewerUserId)) {
    return true;
  }
  if (
    Array.isArray(alertDoc.responders) &&
    alertDoc.responders.some((r) => r?.userId === viewerUserId)
  ) {
    return true;
  }
  const { careMemberships } = await getCollections();
  const linked = await careMemberships.findOne({
    $or: [
      { ownerUserId: alertDoc.userId, memberUserId: viewerUserId },
      { ownerUserId: viewerUserId, memberUserId: alertDoc.userId },
    ],
  });
  return Boolean(linked);
}

export function clearLocalTimers(alertId) {
  const key = String(alertId || "");
  const timers = globalSos.localTimers.get(key);
  if (timers) {
    for (const t of timers) clearTimeout(t);
    globalSos.localTimers.delete(key);
  }
}

export function clearAllLocalTimers() {
  for (const id of [...globalSos.localTimers.keys()]) clearLocalTimers(id);
}

/** Cancel any pending QStash messages and local timers for an alert. */
export async function cancelSosEscalations(alertDoc) {
  const alertId = alertDoc?._id?.toString?.() || String(alertDoc || "");
  clearLocalTimers(alertId);

  const qstash = getQStash();
  const ids = Array.isArray(alertDoc?.qstashMessageIds) ? alertDoc.qstashMessageIds : [];
  if (qstash && ids.length > 0) {
    await Promise.all(
      ids.map((msgId) => qstash.messages.delete(msgId).catch(() => {}))
    );
  }
}

function safeEqualStr(a, b) {
  if (!a || !b) return false;
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

/** Verify an incoming request to internal QStash webhooks (QStash signature or internal secret). */
export async function verifyEscalationRequest(request, rawBody, expectedPath = "/api/internal/sos/escalate") {
  const cfg = getConfig();

  const signature = request.headers.get("upstash-signature");
  if (signature && cfg.qstash.currentSigningKey) {
    try {
      const receiver = new QStashReceiver({
        currentSigningKey: cfg.qstash.currentSigningKey,
        nextSigningKey: cfg.qstash.nextSigningKey || cfg.qstash.currentSigningKey,
        devMode: false,
      });
      const expectedUrl = isPublicCallbackUrl(cfg.siteUrl)
        ? `${cfg.siteUrl.replace(/\/+$/, "")}${expectedPath}`
        : request.url;
      const valid = await receiver.verify({
        signature,
        body: rawBody,
        url: expectedUrl,
        upstashRegion: request.headers.get("upstash-region") || undefined,
      });
      if (valid) return true;
    } catch (err) {
      console.error("[sos] QStash signature verify failed:", err?.message || err);
      return false;
    }
  }

  const providedSecret = request.headers.get("x-internal-secret") || "";
  if (cfg.internalSecret && safeEqualStr(providedSecret, cfg.internalSecret)) {
    return true;
  }

  return false;
}
