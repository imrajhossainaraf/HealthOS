import { requireAuth } from "@/server/auth.js";
import { getCollections, toObjectId } from "@/server/db.js";
import { json, withHandler } from "@/server/http.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const DELETE = withHandler(async (request, { params }) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const _id = toObjectId(id);
  if (!_id) return json({ error: "Invalid vital id" }, { status: 400 });

  const { vitals } = await getCollections();
  const result = await vitals.deleteOne({ _id, userId: auth.user.id });
  if (result.deletedCount === 0) {
    return json({ error: "Vital entry not found" }, { status: 404 });
  }
  return json({ ok: true });
});
