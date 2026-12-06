import { requireAuth } from "@/server/auth.js";
import { getCollections } from "@/server/db.js";
import { json, withHandler } from "@/server/http.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { auditLogs } = await getCollections();
  const rows = await auditLogs
    .find({
      userId: auth.user.id,
      type: {
        $in: [
          "card_scan",
          "panic_link_triggered",
          "doctor_portal_unlocked",
          "doctor_prescription_created",
        ],
      },
    })
    .sort({ createdAt: -1 })
    .limit(20)
    .toArray();

  return json({
    scans: rows.map((r) => ({
      id: r._id?.toString(),
      type: r.type,
      createdAt:
        r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt,
    })),
  });
});
