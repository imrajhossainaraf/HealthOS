import { requireAuth } from "@/server/auth.js";
import { getCollections, toObjectId } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { notificationToClient } from "@/server/notifications.js";
import { notificationPatchSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_CATEGORIES = new Set([
  "emergency",
  "medicine",
  "family",
  "vital",
  "prescription",
  "blood",
  "security",
  "appointment",
]);

export const GET = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const sp = request.nextUrl.searchParams;
  const limit = Math.min(Math.max(Number(sp.get("limit")) || 30, 1), 100);
  const category = sp.get("category") || "all";

  const query = { userId: auth.user.id };
  if (category !== "all" && ALLOWED_CATEGORIES.has(category)) {
    query.category = category;
  }

  const { notifications } = await getCollections();
  const [rows, unreadCount, unreadUrgentCount] = await Promise.all([
    notifications.find(query).sort({ createdAt: -1 }).limit(limit).toArray(),
    notifications.countDocuments({ userId: auth.user.id, readAt: null }),
    notifications.countDocuments({
      userId: auth.user.id,
      readAt: null,
      $or: [{ urgent: true }, { category: "emergency" }],
    }),
  ]);

  return json({
    notifications: rows.map(notificationToClient),
    unreadCount,
    unreadUrgentCount,
  });
});

export const PATCH = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, notificationPatchSchema, { allowEmpty: true });
  if (!parsed.ok) return parsed.response;

  const { notifications } = await getCollections();
  const now = new Date();

  if (parsed.data.markAllRead) {
    await notifications.updateMany(
      { userId: auth.user.id, readAt: null },
      { $set: { readAt: now } }
    );
  } else if (parsed.data.id) {
    const oid = toObjectId(parsed.data.id);
    if (!oid) return json({ error: "Invalid notification id" }, { status: 400 });
    await notifications.updateOne(
      { _id: oid, userId: auth.user.id, readAt: null },
      { $set: { readAt: now } }
    );
  }

  const [unreadCount, unreadUrgentCount] = await Promise.all([
    notifications.countDocuments({ userId: auth.user.id, readAt: null }),
    notifications.countDocuments({
      userId: auth.user.id,
      readAt: null,
      $or: [{ urgent: true }, { category: "emergency" }],
    }),
  ]);
  return json({ ok: true, unreadCount, unreadUrgentCount });
});

export const DELETE = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const sp = request.nextUrl.searchParams;
  const id = sp.get("id");
  const clearRead = sp.get("clearRead") === "1";

  const { notifications } = await getCollections();
  if (clearRead) {
    await notifications.deleteMany({ userId: auth.user.id, readAt: { $ne: null } });
  } else if (id) {
    const oid = toObjectId(id);
    if (!oid) return json({ error: "Invalid notification id" }, { status: 400 });
    await notifications.deleteOne({ _id: oid, userId: auth.user.id });
  } else {
    return json({ error: "Specify id or clearRead=1" }, { status: 400 });
  }

  const [unreadCount, unreadUrgentCount] = await Promise.all([
    notifications.countDocuments({ userId: auth.user.id, readAt: null }),
    notifications.countDocuments({
      userId: auth.user.id,
      readAt: null,
      $or: [{ urgent: true }, { category: "emergency" }],
    }),
  ]);
  return json({ ok: true, unreadCount, unreadUrgentCount });
});
