import { requireAuth } from "@/server/auth.js";
import { getCollections } from "@/server/db.js";
import { json, withHandler } from "@/server/http.js";
import { alertToClient } from "@/server/sos.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/alerts — authenticated active network alerts (Stage 3 + caller's own alerts).
export const GET = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { alerts } = await getCollections();
  const since = new Date(Date.now() - 6 * 3600_000);
  const rows = await alerts
    .find({
      createdAt: { $gte: since },
      status: { $ne: "cancelled" },
      $or: [{ stage: { $gte: 3 } }, { userId: auth.user.id }],
    })
    .sort({ createdAt: -1 })
    .limit(50)
    .toArray();

  return json({ alerts: rows.map(alertToClient) });
});
