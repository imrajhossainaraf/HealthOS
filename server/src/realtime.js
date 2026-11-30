import { Server } from "socket.io";
import { authenticateSocket } from "./auth.js";
import { collections, toObjectId } from "./db.js";
import { alertToClient } from "./routes/alerts.routes.js";
import { sendSosEmail } from "./email.js";
import { sendPushToUser, sendPushToUsers } from "./push.js";
import { normalizePhone } from "./phone.js";
import { config } from "./config.js";

// In-memory presence of authenticated opted-in volunteers:
// socketId -> { userId, name, email, lat, lng }.
const volunteers = new Map();

// Active server-side escalation timers: alertId -> Timeout[]
const escalationTimers = new Map();

let ioRef = null;

/** Emit an event to a specific user's personal room (no-op if offline). */
export function emitToUser(userId, event, payload) {
  if (ioRef && userId) ioRef.to(`user:${userId}`).emit(event, payload);
}

/** Cancel pending escalation timers for a given alert id. */
export function clearEscalation(alertId) {
  const key = String(alertId || "");
  const timers = escalationTimers.get(key);
  if (timers) {
    for (const t of timers) clearTimeout(t);
    escalationTimers.delete(key);
  }
}

/** Clear all escalation timers (used on server shutdown and test teardown). */
export function clearAllEscalations() {
  for (const id of [...escalationTimers.keys()]) clearEscalation(id);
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

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NEARBY_MEMBER_LIMIT = 80;
const LOCATION_FRESHNESS_MS = 30 * 24 * 3600_000;
const SOS_COOLDOWN_MS = 2 * 60_000;

async function rememberUserLocation(userId, lat, lng) {
  if (!userId || typeof lat !== "number" || typeof lng !== "number") return;
  const oid = toObjectId(userId);
  if (!oid) return;
  try {
    await collections.users().updateOne(
      { _id: oid },
      { $set: { lastLocation: { type: "Point", coordinates: [lng, lat] }, lastLocationAt: new Date() } }
    );
  } catch (err) {
    console.error("[location] remember failed:", err?.message || err);
  }
}

async function nearbyByGeo(lat, lng, radiusKm, victimOid, out) {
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

  const users = await collections
    .users()
    .find(query)
    .limit(NEARBY_MEMBER_LIMIT)
    .project({ email: 1 })
    .toArray();
  for (const u of users) {
    if (EMAIL_RE.test(u.email || "")) out.set(u.email.toLowerCase(), "nearby HealthOS member");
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

  const profiles = await collections
    .documents()
    .find({ key: "healthos:profile", "value.area": { $regex: areaRe } })
    .limit(NEARBY_MEMBER_LIMIT)
    .toArray();

  const userIds = profiles
    .map((p) => p.userId)
    .filter((id) => id && id !== victimUserId)
    .map((id) => toObjectId(id))
    .filter(Boolean);
  if (!userIds.length) return;

  const users = await collections
    .users()
    .find({ _id: { $in: userIds }, verified: true })
    .project({ email: 1 })
    .toArray();
  for (const u of users) {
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
    console.error("[sos email] nearby member lookup failed:", err?.message || err);
  }
  return out;
}

/**
 * Send email, realtime socket notice, and Web Push to a Map(email -> relation)
 * plus optional phone list for matched HealthOS user accounts.
 */
async function dispatchAlertRecipients(victimUserId, payload, emailMap, phoneSet = new Set()) {
  if (emailMap.size === 0 && phoneSet.size === 0) return 0;

  await Promise.all(
    [...emailMap].map(([email, relationship]) =>
      sendSosEmail(email, payload, { relationship })
    )
  ).catch((err) => console.error("[sos email] send failed:", err?.message || err));

  const queryOr = [];
  if (emailMap.size > 0) queryOr.push({ email: { $in: [...emailMap.keys()] } });
  if (phoneSet.size > 0) queryOr.push({ phone: { $in: [...phoneSet] } });

  const matchedIds = new Set();
  if (queryOr.length > 0) {
    try {
      const matched = await collections
        .users()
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

  const noticeBody = `${payload.victim} needs help — ${payload.reason}${payload.area ? ` · ${payload.area}` : ""}.`;
  for (const id of matchedIds) {
    emitToUser(id, "alert:incoming", { title: "🚨 Emergency SOS", body: noticeBody });
  }
  if (matchedIds.size > 0) {
    sendPushToUsers([...matchedIds], {
      title: "🚨 Emergency SOS",
      body: noticeBody,
      url: "/emergency",
    }).catch(() => {});
  }

  return Math.max(emailMap.size, matchedIds.size);
}

/** Stage 1 (t=0s): Guardian + Family Circle members. */
async function runStage1(userId, payload) {
  const [profileDoc, familyDoc] = await Promise.all([
    collections.documents().findOne({ userId, key: "healthos:profile" }),
    collections.documents().findOne({ userId, key: "healthos:family" }),
  ]);
  const profile = profileDoc?.value || {};
  const family = Array.isArray(familyDoc?.value) ? familyDoc.value : [];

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
  for (const m of family) {
    if (EMAIL_RE.test(m.email || "")) {
      emails.set(m.email.toLowerCase(), m.relation ? `family (${m.relation})` : "family member");
    }
  }

  return dispatchAlertRecipients(userId, payload, emails, phones);
}

/** Stage 2 (t=15s): Saved Emergency Contacts. */
async function runStage2(userId, payload) {
  const contactsDoc = await collections
    .documents()
    .findOne({ userId, key: "healthos:emergencyContacts" });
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

  return dispatchAlertRecipients(userId, payload, emails, phones);
}

/** Stage 3 (t=35s): Nearby volunteers & verified nearby network members. */
async function runStage3(userId, senderSocketId, payload, radiusKm) {
  const emails = new Map();
  let onlineReached = 0;

  for (const [sid, v] of volunteers) {
    if (sid === senderSocketId || v.userId === userId) continue;
    if (
      typeof payload.lat === "number" &&
      typeof payload.lng === "number" &&
      distanceKm({ lat: payload.lat, lng: payload.lng }, v) <= radiusKm
    ) {
      onlineReached += 1;
      if (EMAIL_RE.test(v.email || "")) {
        emails.set(v.email.toLowerCase(), "nearby responder");
      }
    }
  }

  const nearby = await findNearbyMembers(payload, userId, radiusKm);
  for (const [email, relationship] of nearby) {
    if (!emails.has(email)) emails.set(email, relationship);
  }

  const offlineCount = await dispatchAlertRecipients(userId, payload, emails);
  return { onlineReached, offlineCount };
}

export function initRealtime(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: config.clientOrigins, methods: ["GET", "POST"] },
  });
  ioRef = io;

  function volunteerList() {
    // Round coordinates to 3 decimals (~110m) for responder display privacy.
    return [...volunteers.entries()].map(([id, v]) => ({
      id,
      userId: v.userId,
      name: v.name,
      lat: Math.round(v.lat * 1000) / 1000,
      lng: Math.round(v.lng * 1000) / 1000,
    }));
  }

  function broadcastVolunteers() {
    io.to("authed").emit("volunteers:update", volunteerList());
  }

  io.on("connection", async (socket) => {
    const user = await authenticateSocket(socket.handshake.auth?.token);

    if (user?.id) {
      socket.join("authed");
      socket.join(`user:${user.id}`);
      socket.emit("volunteers:update", volunteerList());
    }

    socket.on("volunteer:online", ({ lat, lng } = {}) => {
      if (!user?.id) return;
      if (typeof lat === "number" && typeof lng === "number") {
        volunteers.set(socket.id, {
          userId: user.id,
          name: user.name || "Volunteer",
          email: user.email || "",
          lat,
          lng,
        });
        rememberUserLocation(user.id, lat, lng);
        broadcastVolunteers();
      }
    });

    socket.on("volunteer:offline", () => {
      if (volunteers.delete(socket.id)) broadcastVolunteers();
    });

    // Staged SOS escalation (authenticated only).
    socket.on("sos:activate", async ({ lat, lng, reason, area, radiusKm = 5 } = {}) => {
      if (!user?.id) {
        socket.emit("sos:error", {
          error: "Sign in to broadcast a live SOS beacon. For immediate help call 999.",
        });
        return;
      }

      // Enforce max 1 active alert within the cooldown window per user.
      const cutoff = new Date(Date.now() - SOS_COOLDOWN_MS);
      const existing = await collections
        .alerts()
        .findOne({ userId: user.id, status: "active", createdAt: { $gte: cutoff } });
      if (existing) {
        const existingPayload = alertToClient(existing);
        socket.emit("sos:ack", {
          reachedCount: 0,
          alert: existingPayload,
          stage: existing.stage || 1,
          alreadyActive: true,
        });
        return;
      }

      const hasLoc = typeof lat === "number" && typeof lng === "number";
      const record = {
        userId: user.id,
        victim: user.name || "Someone nearby",
        reason: String(reason || "Emergency").slice(0, 120),
        area: String(area || "").slice(0, 80),
        lat: hasLoc ? lat : null,
        lng: hasLoc ? lng : null,
        stage: 1,
        status: "active",
        responders: [],
        createdAt: new Date(),
      };

      const result = await collections.alerts().insertOne(record);
      const saved = { ...record, _id: result.insertedId };
      const alertId = saved._id.toString();

      if (hasLoc) rememberUserLocation(user.id, lat, lng);

      const payload = alertToClient(saved);

      // Stage 1 immediately
      const stage1Count = await runStage1(user.id, payload).catch(() => 0);
      socket.emit("sos:ack", { reachedCount: stage1Count, alert: payload, stage: 1 });
      io.to(`user:${user.id}`).emit("sos:stage", {
        id: alertId,
        stage: 1,
        label: "Family & Guardian",
        notifiedCount: stage1Count,
      });

      // Stage 2 timer
      const t2 = setTimeout(async () => {
        try {
          const activeDoc = await collections
            .alerts()
            .findOne({ _id: saved._id, status: "active" });
          if (!activeDoc) return;
          await collections.alerts().updateOne({ _id: saved._id }, { $set: { stage: 2 } });
          const stage2Count = await runStage2(user.id, { ...payload, stage: 2 });
          io.to(`user:${user.id}`).emit("sos:stage", {
            id: alertId,
            stage: 2,
            label: "Emergency Contacts",
            notifiedCount: stage2Count,
          });
        } catch (err) {
          console.error("[sos] stage 2 failed:", err?.message || err);
        }
      }, config.sosStage2Ms);

      // Stage 3 timer
      const t3 = setTimeout(async () => {
        try {
          const activeDoc = await collections
            .alerts()
            .findOne({ _id: saved._id, status: "active" });
          if (!activeDoc) return;
          await collections.alerts().updateOne({ _id: saved._id }, { $set: { stage: 3 } });
          const stage3Payload = { ...payload, stage: 3 };
          // Broadcast to authenticated network members except the sender.
          socket.to("authed").emit("sos:alert", stage3Payload);
          const { onlineReached } = await runStage3(
            user.id,
            socket.id,
            stage3Payload,
            radiusKm
          );
          io.to(`user:${user.id}`).emit("sos:stage", {
            id: alertId,
            stage: 3,
            label: "Nearby Responders",
            reachedCount: onlineReached,
          });
        } catch (err) {
          console.error("[sos] stage 3 failed:", err?.message || err);
        } finally {
          escalationTimers.delete(alertId);
        }
      }, config.sosStage3Ms);

      escalationTimers.set(alertId, [t2, t3]);
    });

    // Strict ownership check on cancellation + cancel all escalation timers.
    socket.on("sos:cancel", async ({ id } = {}) => {
      if (!user?.id) return;
      const oid = toObjectId(id);
      if (!oid) return;

      try {
        const result = await collections
          .alerts()
          .deleteOne({ _id: oid, userId: user.id });
        if (result.deletedCount === 0) return;
      } catch (err) {
        console.error("[alerts] cancel failed:", err?.message || err);
        return;
      }

      clearEscalation(id);
      io.to("authed").emit("sos:cancel", { id });
    });

    // Responder accepts an alert — authenticated only, never exposes responder email.
    socket.on("sos:respond", async ({ id } = {}) => {
      if (!user?.id) return;
      const oid = toObjectId(id);
      if (!oid) return;

      const name = user.name || "A responder";
      const at = new Date();
      const dbResponder = { userId: user.id, name, at };
      const publicResponder = { userId: user.id, name, at: at.toISOString() };

      let isNew = false;
      try {
        const result = await collections.alerts().updateOne(
          { _id: oid, "responders.userId": { $ne: user.id } },
          { $push: { responders: dbResponder } }
        );
        isNew = result.modifiedCount > 0;
      } catch (err) {
        console.error("[alerts] respond failed:", err?.message || err);
        return;
      }

      io.to("authed").emit("sos:responded", { id, responder: publicResponder });

      if (isNew) {
        try {
          const alert = await collections
            .alerts()
            .findOne({ _id: oid }, { projection: { userId: 1, victim: 1 } });
          if (alert?.userId) {
            io.to(`user:${alert.userId}`).emit("sos:responder-incoming", {
              id,
              responder: publicResponder,
            });
            sendPushToUser(alert.userId, {
              title: "🚑 Help is on the way",
              body: `${name} is responding to your SOS and is incoming.`,
              url: "/emergency",
            }).catch(() => {});
          }
        } catch (err) {
          console.error("[alerts] responder-incoming notify failed:", err?.message || err);
        }
      }
    });

    socket.on("disconnect", () => {
      if (volunteers.delete(socket.id)) broadcastVolunteers();
    });
  });

  return io;
}
