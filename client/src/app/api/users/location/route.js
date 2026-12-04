import { requireAuth } from "@/server/auth.js";
import { getCollections, toObjectId } from "@/server/db.js";
import { json, readJson, withHandler } from "@/server/http.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await readJson(request);
  if (!parsed.ok) return parsed.response;

  const lat = Number(parsed.data?.lat);
  const lng = Number(parsed.data?.lng);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return json({ error: "Invalid coordinates" }, { status: 400 });
  }

  const { users } = await getCollections();
  await users.updateOne(
    { _id: toObjectId(auth.user.id) },
    {
      $set: {
        lastLocation: { type: "Point", coordinates: [lng, lat] },
        lastLocationAt: new Date(),
      },
    }
  );
  return json({ ok: true });
});
