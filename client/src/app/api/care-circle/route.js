import { requireAuth } from "@/server/auth.js";
import { getCollections, toObjectId } from "@/server/db.js";
import { getUserEntitlements } from "@/server/entitlements.js";
import { json, withHandler } from "@/server/http.js";
import { sanitizePhotoDataUrl } from "@/server/photo.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const uid = auth.user.id;
  const entitlements = getUserEntitlements(auth.userDoc);
  const { careMemberships, careInvites, users, documents } = await getCollections();

  const [memberships, invites] = await Promise.all([
    careMemberships
      .find({ $or: [{ ownerUserId: uid }, { memberUserId: uid }] })
      .sort({ createdAt: -1 })
      .toArray(),
    careInvites
      .find({ ownerUserId: uid, acceptedAt: null, expiresAt: { $gt: new Date() } })
      .sort({ createdAt: -1 })
      .limit(20)
      .toArray(),
  ]);

  const peerIds = [
    ...new Set(
      memberships
        .map((m) => (m.ownerUserId === uid ? m.memberUserId : m.ownerUserId))
        .map(toObjectId)
        .filter(Boolean)
    ),
  ];

  const peerDocs = peerIds.length
    ? await users
        .find(
          { _id: { $in: peerIds } },
          { projection: { name: 1, email: 1, phone: 1, photoDataUrl: 1, lastCheckIn: 1 } }
        )
        .toArray()
    : [];
  const peerById = new Map(peerDocs.map((u) => [u._id.toString(), u]));

  const allPeerIdStrs = [...new Set(peerDocs.map((u) => u._id.toString()))];
  const profileByUserId = new Map();
  if (allPeerIdStrs.length > 0) {
    const profileDocs = await documents
      .find({ userId: { $in: allPeerIdStrs }, key: "healthos:profile" })
      .toArray();
    for (const d of profileDocs) {
      if (d?.userId) profileByUserId.set(d.userId, d.value || {});
    }
  }

  const members = memberships.map((m) => {
    const peerId = m.ownerUserId === uid ? m.memberUserId : m.ownerUserId;
    const peer = peerById.get(peerId);
    const peerProfile = profileByUserId.get(peerId) || {};
    const photoDataUrl =
      sanitizePhotoDataUrl(peerProfile?.photoDataUrl) ||
      sanitizePhotoDataUrl(peer?.photoDataUrl) ||
      "";
    return {
      id: m._id.toString(),
      peerUserId: peerId,
      direction: m.ownerUserId === uid ? "invited_by_me" : "caring_for_peer",
      relation: m.relation || "caregiver",
      role: m.role || "caregiver",
      label: m.label || "",
      name:
        peerProfile?.name ||
        peer?.name ||
        peer?.email?.split("@")[0] ||
        "Family Member",
      email: peer?.email || "",
      phone: peerProfile?.phone || peer?.phone || "",
      bloodGroup: String(peerProfile?.bloodGroup || "").slice(0, 10),
      photoDataUrl,
      lastCheckIn: peer?.lastCheckIn || null,
      createdAt:
        m.createdAt instanceof Date ? m.createdAt.toISOString() : m.createdAt,
    };
  });

  return json({
    members,
    invites: invites.map((inv) => ({
      id: inv._id.toString(),
      token: inv.token,
      relation: inv.relation,
      role: inv.role,
      label: inv.label || "",
      expiresAt:
        inv.expiresAt instanceof Date ? inv.expiresAt.toISOString() : inv.expiresAt,
    })),
    myCheckIn: auth.userDoc?.lastCheckIn || null,
    entitlements,
  });
});
