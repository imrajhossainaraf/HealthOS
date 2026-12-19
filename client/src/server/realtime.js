import "server-only";
// Serverless realtime layer (Pusher Channels + Upstash Redis/MongoDB TTL volunteer presence).
// Supports self-hosted Pusher-compatible Soketi via optional PUSHER_HOST/PUSHER_PORT.
import Pusher from "pusher";
import { getConfig } from "./config.js";
import { getRedis } from "./redis.js";
import { getCollections } from "./db.js";

const VOLUNTEER_TTL_SEC = 90;
const REDIS_VOL_SET = "healthos:vols";
const REDIS_VOL_PREFIX = "healthos:vol:";

const globalRt =
  globalThis.__healthosRealtime ||
  (globalThis.__healthosRealtime = {
    pusher: null,
    pusherKey: "",
    testEvents: [],
  });

function getPusher() {
  const { pusher } = getConfig();
  if (!pusher.enabled) return null;
  const sig = `${pusher.appId}|${pusher.key}|${pusher.cluster}|${pusher.host}|${pusher.port}`;
  if (!globalRt.pusher || globalRt.pusherKey !== sig) {
    const opts = {
      appId: pusher.appId,
      key: pusher.key,
      secret: pusher.secret,
      useTLS: pusher.useTLS,
    };
    if (pusher.host) {
      opts.host = pusher.host;
      if (pusher.port) opts.port = String(pusher.port);
    } else {
      opts.cluster = pusher.cluster;
    }
    globalRt.pusher = new Pusher(opts);
    globalRt.pusherKey = sig;
  }
  return globalRt.pusher;
}

export function isRealtimeEnabled() {
  return getConfig().pusher.enabled;
}

function recordTestEvent(channel, event, payload) {
  if (process.env.NODE_ENV !== "test") return;
  globalRt.testEvents.push({ channel, event, payload, at: Date.now() });
  if (globalRt.testEvents.length > 200) {
    globalRt.testEvents.splice(0, globalRt.testEvents.length - 200);
  }
}

export function getTestEvents() {
  return globalRt.testEvents;
}

export function clearTestEvents() {
  globalRt.testEvents.length = 0;
}

/**
 * Strip oversized base64 data URIs (e.g., medicalSnapshot.identity.photoDataUrl up to 180 KB)
 * so Pusher Channels events stay well below the 10 KB per-event limit.
 * Clients fetch full avatars via GET /api/alerts/sos/[id].
 */
export function sanitizePusherPayload(payload) {
  if (payload == null || typeof payload !== "object") return payload;
  if (Array.isArray(payload)) return payload.map(sanitizePusherPayload);
  const out = {};
  for (const [key, val] of Object.entries(payload)) {
    if (typeof val === "string" && val.startsWith("data:image/")) {
      out[key] = "";
    } else if (val && typeof val === "object" && !(val instanceof Date)) {
      out[key] = sanitizePusherPayload(val);
    } else {
      out[key] = val;
    }
  }
  return out;
}

/** Emit an event to a specific user's private channel. */
export async function emitToUser(userId, event, payload) {
  if (!userId) return;
  const channel = `private-user-${userId}`;
  const safePayload = sanitizePusherPayload(payload);
  recordTestEvent(channel, event, safePayload);
  const client = getPusher();
  if (!client) return;
  try {
    await client.trigger(channel, event, safePayload);
  } catch (err) {
    console.error(`[realtime] trigger ${channel}:${event} failed:`, err?.message || err);
  }
}

/** Emit an event to all authenticated users on `private-authed`. */
export async function emitToAuthed(event, payload, { excludeSocketId } = {}) {
  const channel = "private-authed";
  const safePayload = sanitizePusherPayload(payload);
  recordTestEvent(channel, event, safePayload);
  const client = getPusher();
  if (!client) return;
  try {
    await client.trigger(
      channel,
      event,
      safePayload,
      excludeSocketId ? { socket_id: excludeSocketId } : undefined
    );
  } catch (err) {
    console.error(`[realtime] trigger ${channel}:${event} failed:`, err?.message || err);
  }
}

/**
 * Authorize a private Pusher channel for an authenticated user.
 * Returns auth payload or null if forbidden.
 */
export function authorizeChannel(socketId, channelName, user) {
  if (!user?.id || !socketId || !channelName) return null;
  const allowed =
    channelName === "private-authed" || channelName === `private-user-${user.id}`;
  if (!allowed) return null;

  const client = getPusher();
  if (!client) {
    return { auth: "local-dev-disabled", disabled: true };
  }
  return client.authorizeChannel(socketId, channelName);
}

/** Mark/refresh an opted-in volunteer's GPS presence (TTL 90s). */
export async function setVolunteerPresence({ userId, name, email, lat, lng }) {
  if (!userId || typeof lat !== "number" || typeof lng !== "number") return;
  const record = {
    userId: String(userId),
    name: name || "Volunteer",
    email: email || "",
    lat,
    lng,
    updatedAt: Date.now(),
  };

  const redis = getRedis();
  if (redis) {
    try {
      await Promise.all([
        redis.set(`${REDIS_VOL_PREFIX}${record.userId}`, record, { ex: VOLUNTEER_TTL_SEC }),
        redis.sadd(REDIS_VOL_SET, record.userId),
      ]);
      return;
    } catch (err) {
      console.error("[presence] Redis set failed, falling back to MongoDB:", err?.message || err);
    }
  }

  const { volunteerPresence } = await getCollections();
  const now = new Date();
  await volunteerPresence.updateOne(
    { userId: record.userId },
    {
      $set: {
        ...record,
        location: { type: "Point", coordinates: [lng, lat] },
        updatedAt: now,
        expiresAt: new Date(now.getTime() + VOLUNTEER_TTL_SEC * 1000),
      },
    },
    { upsert: true }
  );
}

/** Remove a volunteer from active presence immediately. */
export async function removeVolunteerPresence(userId) {
  if (!userId) return;
  const id = String(userId);
  const redis = getRedis();
  if (redis) {
    try {
      await Promise.all([
        redis.del(`${REDIS_VOL_PREFIX}${id}`),
        redis.srem(REDIS_VOL_SET, id),
      ]);
      return;
    } catch (err) {
      console.error("[presence] Redis remove failed:", err?.message || err);
    }
  }

  const { volunteerPresence } = await getCollections();
  await volunteerPresence.deleteOne({ userId: id });
}

/** Server-internal list of fresh online volunteers (includes exact coords & email). */
export async function listRawVolunteers() {
  const redis = getRedis();
  if (redis) {
    try {
      const ids = await redis.smembers(REDIS_VOL_SET);
      if (!Array.isArray(ids) || ids.length === 0) return [];
      const keys = ids.map((id) => `${REDIS_VOL_PREFIX}${id}`);
      const values = await redis.mget(...keys);
      const active = [];
      const staleIds = [];
      for (let i = 0; i < ids.length; i += 1) {
        const val = values[i];
        if (val && typeof val.lat === "number" && typeof val.lng === "number") {
          active.push(val);
        } else {
          staleIds.push(ids[i]);
        }
      }
      if (staleIds.length > 0) {
        redis.srem(REDIS_VOL_SET, ...staleIds).catch(() => {});
      }
      return active;
    } catch (err) {
      console.error("[presence] Redis list failed, falling back to MongoDB:", err?.message || err);
    }
  }

  const { volunteerPresence } = await getCollections();
  const rows = await volunteerPresence
    .find({ expiresAt: { $gt: new Date() } })
    .limit(500)
    .toArray();
  return rows.map((r) => ({
    userId: r.userId,
    name: r.name || "Volunteer",
    email: r.email || "",
    lat: r.lat,
    lng: r.lng,
  }));
}

/** Public-safe responder list: rounds coordinates to 3 decimals (~110m), hides email. */
export async function listActiveVolunteers() {
  const raw = await listRawVolunteers();
  return raw.map((v) => ({
    id: v.userId,
    userId: v.userId,
    name: v.name || "Volunteer",
    lat: Math.round(v.lat * 1000) / 1000,
    lng: Math.round(v.lng * 1000) / 1000,
  }));
}

export async function broadcastVolunteers() {
  const list = await listActiveVolunteers();
  await emitToAuthed("volunteers:update", list);
  return list;
}
