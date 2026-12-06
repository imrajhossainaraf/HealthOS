import { requireAuth } from "@/server/auth.js";
import { getCollections } from "@/server/db.js";
import { json, withHandler } from "@/server/http.js";
import { alertToClient } from "@/server/sos.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/alerts — returns all currently active SOS alerts (last 6h) so every
// signed-in user's /emergency map displays live active patient locations immediately.
export const GET = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const uid = auth.user.id;
  const { alerts } = await getCollections();
  const since = new Date(Date.now() - 6 * 3600_000);

  const rows = await alerts
    .find({
      createdAt: { $gte: since },
      status: "active",
    })
    .sort({ createdAt: -1 })
    .limit(50)
    .toArray();

  const list = rows.map(alertToClient);
  const myActiveAlert = list.find((a) => a.userId === uid) || null;
  return json({ alerts: list, myActiveAlert });
});
