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
  if (!_id) return json({ error: "Invalid membership id" }, { status: 400 });

  const { careMemberships } = await getCollections();
  const result = await careMemberships.deleteOne({
    _id,
    $or: [{ ownerUserId: auth.user.id }, { memberUserId: auth.user.id }],
  });
  if (result.deletedCount === 0) {
    return json({ error: "Care Circle member not found" }, { status: 404 });
  }
  return json({ ok: true });
});
