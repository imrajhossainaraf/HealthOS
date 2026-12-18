import "server-only";
// Unified persistent notification inbox powering the Navbar Notification Bell & unread badge.
import { getCollections } from "./db.js";
import { emitToUser } from "./realtime.js";

const VALID_CATEGORIES = new Set([
  "emergency",
  "medicine",
  "family",
  "vital",
  "prescription",
  "blood",
  "security",
  "appointment",
]);

export function notificationToClient(row) {
  if (!row) return null;
  return {
    id: row._id?.toString(),
    category: row.category || "family",
    title: row.title || "Notification",
    body: row.body || "",
    url: row.url || "/dashboard",
    urgent: Boolean(row.urgent),
    meta: row.meta || {},
    read: Boolean(row.readAt),
    readAt: row.readAt instanceof Date ? row.readAt.toISOString() : row.readAt || null,
    createdAt:
      row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
  };
}

/** Persist a notification for one user and push live update to their Navbar Bell. */
export async function createNotification(
  userId,
  { category = "family", title, body = "", url = "/dashboard", urgent = false, meta = {} } = {}
) {
  if (!userId || !title) return null;
  const cleanCategory = VALID_CATEGORIES.has(category) ? category : "family";
  const doc = {
    userId: String(userId),
    category: cleanCategory,
    title: String(title).slice(0, 140),
    body: String(body || "").slice(0, 400),
    url: String(url || "/dashboard").slice(0, 240),
    urgent: Boolean(urgent),
    meta: meta && typeof meta === "object" ? meta : {},
    readAt: null,
    createdAt: new Date(),
  };

  try {
    const { notifications } = await getCollections();
    const res = await notifications.insertOne(doc);
    const clientItem = notificationToClient({ ...doc, _id: res.insertedId });
    await emitToUser(String(userId), "notification:new", { notification: clientItem }).catch(
      () => {}
    );
    return clientItem;
  } catch (err) {
    console.error("[notifications] create failed:", err?.message || err);
    return null;
  }
}

/** Fan out identical notifications to multiple users in parallel. */
export async function createNotifications(userIds, payload) {
  const unique = [...new Set((userIds || []).map(String).filter(Boolean))];
  if (unique.length === 0) return [];
  return Promise.all(unique.map((uid) => createNotification(uid, payload)));
}
