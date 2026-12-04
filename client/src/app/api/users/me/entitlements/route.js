import { requireAuth } from "@/server/auth.js";
import { getCollections } from "@/server/db.js";
import { getUserEntitlements } from "@/server/entitlements.js";
import { json, withHandler } from "@/server/http.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const uid = auth.user.id;
  const entitlements = getUserEntitlements(auth.userDoc);
  const { careMemberships, vitals, bloodRequests } = await getCollections();

  const [careCircleMembers, vitalsCount, activeBloodRequests] = await Promise.all([
    careMemberships.countDocuments({
      $or: [{ ownerUserId: uid }, { memberUserId: uid }],
    }),
    vitals.countDocuments({ userId: uid }),
    bloodRequests.countDocuments({ userId: uid, status: "open" }),
  ]);

  return json({
    entitlements,
    usage: {
      careCircleMembers,
      vitalsCount,
      activeBloodRequests,
    },
  });
});
