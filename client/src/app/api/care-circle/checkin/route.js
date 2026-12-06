import { after } from "next/server";
import { requireAuth } from "@/server/auth.js";
import { getCollections } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { createNotifications } from "@/server/notifications.js";
import { sendPushToUsers } from "@/server/push.js";
import { emitToUser } from "@/server/realtime.js";
import { checkInSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, checkInSchema, { allowEmpty: true });
  if (!parsed.ok) return parsed.response;

  const { status, note } = parsed.data;
  const checkIn = { status, note, at: new Date().toISOString() };
  const { users, careMemberships } = await getCollections();

  await users.updateOne({ _id: auth.userDoc._id }, { $set: { lastCheckIn: checkIn } });

  const memberships = await careMemberships
    .find({ $or: [{ ownerUserId: auth.user.id }, { memberUserId: auth.user.id }] })
    .toArray();
  const peerIds = [
    ...new Set(
      memberships
        .map((m) => (m.ownerUserId === auth.user.id ? m.memberUserId : m.ownerUserId))
        .filter((id) => id && id !== auth.user.id)
    ),
  ];

  const senderName =
    auth.userDoc?.name || auth.user.email?.split("@")[0] || "Family member";
  const senderId = auth.user.id;

  after(async () => {
    const label =
      status === "need_help"
        ? "needs help!"
        : status === "unwell"
        ? "is feeling unwell"
        : "checked in: I'm Okay";
    await Promise.all([
      ...peerIds.map((peerId) =>
        emitToUser(peerId, "care:checkin", {
          userId: senderId,
          name: senderName,
          checkIn,
        })
      ),
      peerIds.length > 0
        ? createNotifications(peerIds, {
            category: "family",
            title:
              status === "need_help"
                ? `Urgent Care Circle: ${senderName}`
                : `Care Circle: ${senderName}`,
            body: `${senderName} ${label}${note ? ` — "${note}"` : ""}`,
            url: "/family",
            urgent: status === "need_help",
          })
        : Promise.resolve(),
      peerIds.length > 0
        ? sendPushToUsers(peerIds, {
            title:
              status === "need_help"
                ? `Urgent Care Circle: ${senderName}`
                : `Care Circle: ${senderName}`,
            body: `${senderName} ${label}${note ? ` — "${note}"` : ""}`,
            url: "/family",
            tag: `care-checkin-${senderId}`,
            urgent: status === "need_help",
          }).catch(() => {})
        : Promise.resolve(),
    ]);
  });

  return json({ checkIn, notifiedCount: peerIds.length });
});
