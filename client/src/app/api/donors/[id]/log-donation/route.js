import { requireAuth } from "@/server/auth.js";
import { getCollections, toObjectId } from "@/server/db.js";
import { json, withHandler } from "@/server/http.js";
import { donorToClient } from "@/server/services/donors.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request, { params }) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const _id = toObjectId(id);
  if (!_id) return json({ error: "Invalid donor id" }, { status: 400 });

  const now = new Date().toISOString();
  const { donors } = await getCollections();
  const updated = await donors.findOneAndUpdate(
    { _id, userId: auth.user.id },
    { $set: { lastDonatedAt: now, available: false, updatedAt: now } },
    { returnDocument: "after" }
  );
  const doc = updated?.value ?? updated;
  if (!doc) return json({ error: "Donor listing not found" }, { status: 404 });
  return json({ donor: donorToClient(doc, auth.user.id) });
});
