import { requireAuth } from "@/server/auth.js";
import { getCollections, toObjectId } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { donorToClient } from "@/server/services/donors.js";
import { donorAvailabilitySchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const PATCH = withHandler(async (request, { params }) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const _id = toObjectId(id);
  if (!_id) return json({ error: "Invalid donor id" }, { status: 400 });

  const parsed = await parseBody(request, donorAvailabilitySchema);
  if (!parsed.ok) return parsed.response;

  const { donors } = await getCollections();
  const updated = await donors.findOneAndUpdate(
    { _id, userId: auth.user.id },
    { $set: { available: parsed.data.available, updatedAt: new Date().toISOString() } },
    { returnDocument: "after" }
  );
  const doc = updated?.value ?? updated;
  if (!doc) return json({ error: "Donor listing not found" }, { status: 404 });
  return json({ donor: donorToClient(doc, auth.user.id) });
});

export const DELETE = withHandler(async (request, { params }) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const _id = toObjectId(id);
  if (!_id) return json({ error: "Invalid donor id" }, { status: 400 });

  const { donors } = await getCollections();
  const result = await donors.deleteOne({ _id, userId: auth.user.id });
  if (result.deletedCount === 0) {
    return json({ error: "Donor listing not found" }, { status: 404 });
  }
  return json({ ok: true });
});
