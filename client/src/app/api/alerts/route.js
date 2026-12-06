import { requireAuth } from "@/server/auth.js";
import { getCollections } from "@/server/db.js";
import { json, withHandler } from "@/server/http.js";
import { alertToClient } from "@/server/sos.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/alerts — authenticated active alerts visible to caller
// (own active SOS, alerts where caller is in notifiedUserIds / Care Circle, or community Stage 3 alerts).
export const GET = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const uid = auth.user.id;
  const { alerts, careMemberships } = await getCollections();
  const memberships = await careMemberships
    .find({ $or: [{ ownerUserId: uid }, { memberUserId: uid }] })
    .toArray();
  const circlePeerIds = [
    ...new Set(
      memberships
        .map((m) => (m.ownerUserId === uid ? m.memberUserId : m.ownerUserId))
        .filter((id) => id && id !== uid)
    ),
  ];

  const since = new Date(Date.now() - 6 * 3600_000);
  const orClauses = [
    { stage: { $gte: 3 } },
    { userId: uid },
    { notifiedUserIds: uid },
  ];
  if (circlePeerIds.length > 0) {
    orClauses.push({ userId: { $in: circlePeerIds } });
  }

  const rows = await alerts
    .find({
      createdAt: { $gte: since },
      status: "active",
      $or: orClauses,
    })
    .sort({ createdAt: -1 })
    .limit(50)
    .toArray();

  const list = rows.map(alertToClient);
  const myActiveAlert = list.find((a) => a.userId === uid) || null;
  return json({ alerts: list, myActiveAlert });
});
