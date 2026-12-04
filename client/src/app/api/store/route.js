import { requireAuth } from "@/server/auth.js";
import { getCollections } from "@/server/db.js";
import { json, withHandler } from "@/server/http.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { documents } = await getCollections();
  const rows = await documents.find({ userId: auth.user.id }).toArray();
  const out = {};
  for (const r of rows) out[r.key] = r.value;
  return json({ documents: out });
});
