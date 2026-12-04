import { requireAuth } from "@/server/auth.js";
import { getCollections } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { donorToClient, escapeRegex } from "@/server/services/donors.js";
import { donorSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const sp = request.nextUrl.searchParams;
  const query = {};
  const group = sp.get("group");
  if (group && group !== "All") query.blood_group = group;
  if (sp.get("availableOnly") === "true") query.available = { $ne: false };
  const area = (sp.get("area") || "").trim();
  if (area) query.area = { $regex: escapeRegex(area), $options: "i" };

  const { donors } = await getCollections();
  const rows = await donors.find(query).sort({ createdAt: -1 }).limit(500).toArray();
  return json({ donors: rows.map((r) => donorToClient(r, auth.user.id)) });
});

export const POST = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, donorSchema);
  if (!parsed.ok) return parsed.response;

  const d = parsed.data;
  const doc = {
    userId: auth.user.id,
    name: d.name,
    blood_group: d.blood_group,
    area: d.area,
    phone: d.phone || "",
    available: true,
    lat: d.lat ?? null,
    lng: d.lng ?? null,
    createdAt: new Date().toISOString(),
  };

  const { donors } = await getCollections();
  const result = await donors.insertOne(doc);
  return json(
    { donor: donorToClient({ ...doc, _id: result.insertedId }, auth.user.id) },
    { status: 201 }
  );
});
