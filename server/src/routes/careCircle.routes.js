import { Router } from "express";
import { collections, newRandomToken, toObjectId } from "../db.js";
import { requireAuth } from "../auth.js";
import { validate, careInviteSchema, checkInSchema } from "../validation.js";
import { getUserEntitlements } from "../entitlements.js";
import { emitToUser } from "../realtime.js";
import { sendPushToUsers } from "../push.js";

export const careCircleRouter = Router();

// GET /api/care-circle — linked Care Circle members, pending invites, and own last check-in.
careCircleRouter.get("/", requireAuth, async (req, res, next) => {
  try {
    const uid = req.user.id;
    const entitlements = getUserEntitlements(req.userDoc);

    const [memberships, invites] = await Promise.all([
      collections
        .careMemberships()
        .find({ $or: [{ ownerUserId: uid }, { memberUserId: uid }] })
        .sort({ createdAt: -1 })
        .toArray(),
      collections
        .careInvites()
        .find({ ownerUserId: uid, acceptedAt: null, expiresAt: { $gt: new Date() } })
        .sort({ createdAt: -1 })
        .limit(20)
        .toArray(),
    ]);

    const peerIds = [...new Set(
      memberships
        .map((m) => (m.ownerUserId === uid ? m.memberUserId : m.ownerUserId))
        .map(toObjectId)
        .filter(Boolean)
    )];
    const peerDocs = peerIds.length
      ? await collections
          .users()
          .find(
            { _id: { $in: peerIds } },
            { projection: { name: 1, email: 1, phone: 1, lastCheckIn: 1 } }
          )
          .toArray()
      : [];
    const peerById = new Map(peerDocs.map((u) => [u._id.toString(), u]));

    const members = memberships.map((m) => {
      const peerId = m.ownerUserId === uid ? m.memberUserId : m.ownerUserId;
      const peer = peerById.get(peerId);
      return {
        id: m._id.toString(),
        peerUserId: peerId,
        direction: m.ownerUserId === uid ? "invited_by_me" : "caring_for_peer",
        relation: m.relation || "caregiver",
        role: m.role || "caregiver",
        label: m.label || "",
        name: peer?.name || peer?.email?.split("@")[0] || "Family Member",
        email: peer?.email || "",
        phone: peer?.phone || "",
        lastCheckIn: peer?.lastCheckIn || null,
        createdAt: m.createdAt instanceof Date ? m.createdAt.toISOString() : m.createdAt,
      };
    });

    res.json({
      members,
      invites: invites.map((inv) => ({
        id: inv._id.toString(),
        token: inv.token,
        relation: inv.relation,
        role: inv.role,
        label: inv.label || "",
        expiresAt: inv.expiresAt instanceof Date ? inv.expiresAt.toISOString() : inv.expiresAt,
      })),
      myCheckIn: req.userDoc?.lastCheckIn || null,
      entitlements,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/care-circle/invite
careCircleRouter.post("/invite", requireAuth, validate(careInviteSchema), async (req, res, next) => {
  try {
    const entitlements = getUserEntitlements(req.userDoc);
    const activeCount = await collections
      .careMemberships()
      .countDocuments({ ownerUserId: req.user.id });
    if (activeCount >= entitlements.careCircleMaxMembers) {
      return res.status(403).json({
        error: `Care Circle limit reached (${entitlements.careCircleMaxMembers} members on ${entitlements.plan} plan).`,
      });
    }

    const token = newRandomToken();
    const createdAt = new Date();
    const expiresAt = new Date(createdAt.getTime() + 7 * 24 * 3600_000);
    const invite = {
      token,
      ownerUserId: req.user.id,
      inviterName: req.userDoc?.name || req.user.email?.split("@")[0] || "A family member",
      relation: req.valid.relation,
      role: req.valid.role,
      label: req.valid.label || "",
      acceptedBy: null,
      acceptedAt: null,
      createdAt,
      expiresAt,
    };

    await collections.careInvites().insertOne(invite);
    res.status(201).json({
      invite: {
        token,
        relation: invite.relation,
        role: invite.role,
        label: invite.label,
        inviterName: invite.inviterName,
        expiresAt: expiresAt.toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/care-circle/invite/:token — public preview of invite.
careCircleRouter.get("/invite/:token", async (req, res, next) => {
  try {
    const token = String(req.params.token || "").trim();
    if (!token || token.length < 16) {
      return res.status(404).json({ error: "Invite not found or expired" });
    }
    const inv = await collections.careInvites().findOne({
      token,
      expiresAt: { $gt: new Date() },
    });
    if (!inv) return res.status(404).json({ error: "Invite not found or expired" });

    res.json({
      invite: {
        inviterName: inv.inviterName || "Family Member",
        relation: inv.relation,
        role: inv.role,
        label: inv.label || "",
        accepted: Boolean(inv.acceptedAt),
        expiresAt: inv.expiresAt instanceof Date ? inv.expiresAt.toISOString() : inv.expiresAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/care-circle/invite/:token/accept
careCircleRouter.post("/invite/:token/accept", requireAuth, async (req, res, next) => {
  try {
    const token = String(req.params.token || "").trim();
    const inv = await collections.careInvites().findOne({
      token,
      expiresAt: { $gt: new Date() },
    });
    if (!inv) return res.status(404).json({ error: "Invite not found or expired" });
    if (inv.acceptedAt) return res.status(409).json({ error: "Invite has already been accepted" });
    if (inv.ownerUserId === req.user.id) {
      return res.status(400).json({ error: "You cannot accept your own Care Circle invite" });
    }

    const now = new Date();
    const existing = await collections.careMemberships().findOne({
      ownerUserId: inv.ownerUserId,
      memberUserId: req.user.id,
    });

    let membershipId = existing?._id?.toString();
    if (!existing) {
      const result = await collections.careMemberships().insertOne({
        ownerUserId: inv.ownerUserId,
        memberUserId: req.user.id,
        relation: inv.relation,
        role: inv.role,
        label: inv.label || "",
        createdAt: now,
      });
      membershipId = result.insertedId.toString();
    }

    await collections.careInvites().updateOne(
      { _id: inv._id },
      { $set: { acceptedBy: req.user.id, acceptedAt: now } }
    );

    emitToUser(inv.ownerUserId, "care:joined", {
      memberName: req.userDoc?.name || req.user.email,
      relation: inv.relation,
    });

    res.json({
      membership: {
        id: membershipId,
        ownerUserId: inv.ownerUserId,
        memberUserId: req.user.id,
        relation: inv.relation,
        role: inv.role,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/care-circle/checkin — 1-tap Daily Check-In ("I'm Okay" / "Need help")
careCircleRouter.post("/checkin", requireAuth, validate(checkInSchema), async (req, res, next) => {
  try {
    const { status, note } = req.valid;
    const checkIn = { status, note, at: new Date().toISOString() };
    await collections.users().updateOne(
      { _id: req.userDoc._id },
      { $set: { lastCheckIn: checkIn } }
    );

    const memberships = await collections
      .careMemberships()
      .find({ $or: [{ ownerUserId: req.user.id }, { memberUserId: req.user.id }] })
      .toArray();
    const peerIds = [...new Set(
      memberships
        .map((m) => (m.ownerUserId === req.user.id ? m.memberUserId : m.ownerUserId))
        .filter((id) => id && id !== req.user.id)
    )];

    const senderName = req.userDoc?.name || req.user.email?.split("@")[0] || "Family member";
    for (const peerId of peerIds) {
      emitToUser(peerId, "care:checkin", {
        userId: req.user.id,
        name: senderName,
        checkIn,
      });
    }
    if (peerIds.length > 0) {
      const label = status === "need_help" ? "needs help!" : status === "unwell" ? "is feeling unwell" : "checked in: I'm Okay";
      sendPushToUsers(peerIds, {
        title: `Care Circle: ${senderName}`,
        body: `${senderName} ${label}${note ? ` — "${note}"` : ""}`,
        url: "/family",
      }).catch(() => {});
    }

    res.json({ checkIn, notifiedCount: peerIds.length });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/care-circle/members/:id
careCircleRouter.delete("/members/:id", requireAuth, async (req, res, next) => {
  try {
    const _id = toObjectId(req.params.id);
    if (!_id) return res.status(400).json({ error: "Invalid membership id" });
    const result = await collections.careMemberships().deleteOne({
      _id,
      $or: [{ ownerUserId: req.user.id }, { memberUserId: req.user.id }],
    });
    if (result.deletedCount === 0) {
      return res.status(404).json({ error: "Care Circle member not found" });
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
