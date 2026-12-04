import { after } from "next/server";
import { requireAuth } from "@/server/auth.js";
import { getCollections, toObjectId } from "@/server/db.js";
import { json, withHandler } from "@/server/http.js";
import { checkRateLimit } from "@/server/ratelimit.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request, { params }) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const rl = await checkRateLimit(request, "donorContact", auth.user.id);
  if (!rl.ok) return rl.response;

  const { id } = await params;
  const _id = toObjectId(id);
  if (!_id) return json({ error: "Invalid donor id" }, { status: 400 });

  const { donors, auditLogs } = await getCollections();
  const row = await donors.findOne({ _id });
  if (!row) return json({ error: "Donor not found" }, { status: 404 });

  const donorId = row._id.toString();
  const viewerId = auth.user.id;
  after(async () => {
    await auditLogs
      .insertOne({
        type: "donor_contact_reveal",
        userId: viewerId,
        donorId,
        createdAt: new Date(),
      })
      .catch(() => {});
  });

  return json({ name: row.name, phone: row.phone || "" });
});
