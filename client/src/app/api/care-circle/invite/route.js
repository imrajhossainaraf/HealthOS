import { requireAuth } from "@/server/auth.js";
import { getCollections, newRandomToken } from "@/server/db.js";
import { getUserEntitlements } from "@/server/entitlements.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { careInviteSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, careInviteSchema, { allowEmpty: true });
  if (!parsed.ok) return parsed.response;

  const entitlements = getUserEntitlements(auth.userDoc);
  const { careMemberships, careInvites } = await getCollections();
  const activeCount = await careMemberships.countDocuments({
    ownerUserId: auth.user.id,
  });
  if (activeCount >= entitlements.careCircleMaxMembers) {
    return json(
      {
        error: `Care Circle limit reached (${entitlements.careCircleMaxMembers} members on ${entitlements.plan} plan).`,
      },
      { status: 403 }
    );
  }

  const token = newRandomToken();
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + 7 * 24 * 3600_000);
  const invite = {
    token,
    ownerUserId: auth.user.id,
    inviterName:
      auth.userDoc?.name || auth.user.email?.split("@")[0] || "A family member",
    relation: parsed.data.relation,
    role: parsed.data.role,
    label: parsed.data.label || "",
    acceptedBy: null,
    acceptedAt: null,
    createdAt,
    expiresAt,
  };

  await careInvites.insertOne(invite);
  return json(
    {
      invite: {
        token,
        relation: invite.relation,
        role: invite.role,
        label: invite.label,
        inviterName: invite.inviterName,
        expiresAt: expiresAt.toISOString(),
      },
    },
    { status: 201 }
  );
});
