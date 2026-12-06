import "server-only";
// Web Push (VAPID) — lazy-initialized so env vars are read at runtime rather
// than during `next build`.
import { setVapidDetails, sendNotification } from "web-push";
import { getConfig } from "./config.js";
import { getCollections } from "./db.js";

const globalPush =
  globalThis.__healthosPush || (globalThis.__healthosPush = { configuredKey: "" });

function ensureConfigured() {
  const { push } = getConfig();
  if (!push.enabled) return false;
  const key = `${push.subject}|${push.publicKey}|${push.privateKey}`;
  if (globalPush.configuredKey === key) return true;
  try {
    setVapidDetails(push.subject, push.publicKey, push.privateKey);
    globalPush.configuredKey = key;
    return true;
  } catch (err) {
    console.error("[push] VAPID setup failed:", err?.message || err);
    return false;
  }
}

export function isPushEnabled() {
  return ensureConfigured();
}

export function isValidPushSubscription(subscription) {
  return Boolean(
    subscription &&
      typeof subscription.endpoint === "string" &&
      /^https?:\/\//i.test(subscription.endpoint) &&
      typeof subscription.keys?.p256dh === "string" &&
      subscription.keys.p256dh.length > 0 &&
      typeof subscription.keys?.auth === "string" &&
      subscription.keys.auth.length > 0
  );
}

function normalizeSubscription(subscription) {
  return {
    endpoint: String(subscription.endpoint),
    expirationTime: subscription.expirationTime ?? null,
    keys: {
      p256dh: String(subscription.keys.p256dh),
      auth: String(subscription.keys.auth),
    },
  };
}

export async function saveSubscription(userId, subscription) {
  if (!isValidPushSubscription(subscription)) return { saved: false, isNew: false };
  const normalized = normalizeSubscription(subscription);
  const { pushSubs } = await getCollections();
  const res = await pushSubs.updateOne(
    { endpoint: normalized.endpoint },
    {
      $set: {
        userId: String(userId),
        subscription: normalized,
        updatedAt: new Date(),
      },
      $setOnInsert: { createdAt: new Date() },
    },
    { upsert: true }
  );
  return { saved: true, isNew: Boolean(res.upsertedCount > 0) };
}

export async function removeSubscription(userId, endpoint) {
  if (!userId || !endpoint) return;
  const { pushSubs } = await getCollections();
  await pushSubs.deleteOne({ userId: String(userId), endpoint });
}

export async function sendPushToSubscription(subscription, payload) {
  if (!ensureConfigured() || !isValidPushSubscription(subscription)) {
    return { sent: false, gone: false };
  }
  const urgent = Boolean(payload?.urgent);
  const options = {
    TTL: urgent ? 300 : 3600,
    urgency: urgent ? "high" : "normal",
  };
  try {
    await sendNotification(normalizeSubscription(subscription), JSON.stringify(payload), options);
    return { sent: true, gone: false };
  } catch (err) {
    const code = err?.statusCode;
    if (code === 404 || code === 410) {
      return { sent: false, gone: true, statusCode: code };
    }
    console.error("[push] send failed:", code || "", err?.message || err);
    return { sent: false, gone: false, statusCode: code };
  }
}

export async function sendPushToUser(userId, payload, { endpoint } = {}) {
  if (!ensureConfigured() || !userId) return 0;
  let subs;
  let pushSubs;
  try {
    ({ pushSubs } = await getCollections());
    const query = { userId: String(userId) };
    if (endpoint) query.endpoint = String(endpoint);
    subs = await pushSubs.find(query).toArray();
  } catch {
    return 0;
  }
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      const res = await sendPushToSubscription(s.subscription, payload);
      if (res.sent) {
        sent += 1;
      } else if (res.gone && s.subscription?.endpoint) {
        await pushSubs.deleteOne({ endpoint: s.subscription.endpoint }).catch(() => {});
      }
    })
  );
  return sent;
}

export async function sendPushToUsers(userIds, payload) {
  const unique = [...new Set((userIds || []).map(String).filter(Boolean))];
  if (unique.length === 0) return;
  await Promise.all(unique.map((id) => sendPushToUser(id, payload)));
}
