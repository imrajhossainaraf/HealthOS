import { after } from "next/server";
import { requireAuth } from "@/server/auth.js";
import { getCollections } from "@/server/db.js";
import { json, withHandler } from "@/server/http.js";
import { createNotification } from "@/server/notifications.js";
import { sendPushToUser } from "@/server/push.js";
import { emitToUser } from "@/server/realtime.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request, { params }) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { token: rawToken } = await params;
  const token = String(rawToken || "").trim();
  const { careInvites, careMemberships } = await getCollections();
  const inv = await careInvites.findOne({ token, expiresAt: { $gt: new Date() } });
  if (!inv) return json({ error: "Invite not found or expired" }, { status: 404 });
  if (inv.acceptedAt) {
    return json({ error: "Invite has already been accepted" }, { status: 409 });
  }
  if (inv.ownerUserId === auth.user.id) {
    return json(
      { error: "You cannot accept your own Care Circle invite" },
      { status: 400 }
    );
  }

  const now = new Date();
  const existing = await careMemberships.findOne({
    ownerUserId: inv.ownerUserId,
    memberUserId: auth.user.id,
  });

  let membershipId = existing?._id?.toString();
  if (!existing) {
    const result = await careMemberships.insertOne({
      ownerUserId: inv.ownerUserId,
      memberUserId: auth.user.id,
      relation: inv.relation,
      role: inv.role,
      label: inv.label || "",
      createdAt: now,
    });
    membershipId = result.insertedId.toString();
  }

  await careInvites.updateOne(
    { _id: inv._id },
    { $set: { acceptedBy: auth.user.id, acceptedAt: now } }
  );

  const memberName = auth.userDoc?.name || auth.user.email;
  after(async () => {
    await Promise.all([
      emitToUser(inv.ownerUserId, "care:joined", {
        memberName,
        relation: inv.relation,
      }),
      createNotification(inv.ownerUserId, {
        category: "family",
        title: "Care Circle Joined",
        body: `${memberName} joined your Family Care Circle (${inv.relation}).`,
        url: "/family",
        urgent: false,
      }),
      sendPushToUser(inv.ownerUserId, {
        title: "Care Circle Joined",
        body: `${memberName} joined your Family Care Circle (${inv.relation}).`,
        url: "/family",
        tag: `care-joined-${auth.user.id}`,
        urgent: false,
      }).catch(() => {}),
    ]);
  });

  return json({
    membership: {
      id: membershipId,
      ownerUserId: inv.ownerUserId,
      memberUserId: auth.user.id,
      relation: inv.relation,
      role: inv.role,
    },
  });
});
