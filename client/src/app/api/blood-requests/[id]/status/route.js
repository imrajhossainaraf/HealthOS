import { requireAuth } from "@/server/auth.js";
import { getCollections, toObjectId } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { bloodRequestToClient } from "@/server/services/blood.js";
import { bloodRequestStatusSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const PATCH = withHandler(async (request, { params }) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const _id = toObjectId(id);
  if (!_id) return json({ error: "Invalid request id" }, { status: 400 });

  const parsed = await parseBody(request, bloodRequestStatusSchema);
  if (!parsed.ok) return parsed.response;

  const { bloodRequests } = await getCollections();
  const updated = await bloodRequests.findOneAndUpdate(
    { _id, userId: auth.user.id },
    { $set: { status: parsed.data.status, updatedAt: new Date() } },
    { returnDocument: "after" }
  );
  const doc = updated?.value ?? updated;
  if (!doc) return json({ error: "Blood request not found" }, { status: 404 });
  return json({ request: bloodRequestToClient(doc, auth.user.id) });
});
