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

export async function saveSubscription(userId, subscription) {
  if (!subscription?.endpoint) return;
  const { pushSubs } = await getCollections();
  await pushSubs.updateOne(
    { endpoint: subscription.endpoint },
    { $set: { userId: String(userId), subscription, updatedAt: new Date() } },
    { upsert: true }
  );
}

export async function removeSubscription(userId, endpoint) {
  if (!userId || !endpoint) return;
  const { pushSubs } = await getCollections();
  await pushSubs.deleteOne({ userId: String(userId), endpoint });
}

export async function sendPushToUser(userId, payload) {
  if (!ensureConfigured() || !userId) return 0;
  let subs;
  let pushSubs;
  try {
    ({ pushSubs } = await getCollections());
    subs = await pushSubs.find({ userId: String(userId) }).toArray();
  } catch {
    return 0;
  }
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await sendNotification(s.subscription, JSON.stringify(payload));
        sent += 1;
      } catch (err) {
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          await pushSubs.deleteOne({ endpoint: s.subscription?.endpoint }).catch(() => {});
        } else {
          console.error("[push] send failed:", err?.message || err);
        }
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
