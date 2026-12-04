import { json, withHandler } from "@/server/http.js";
import { getPublicBloodRequestById } from "@/server/services/publicReads.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async (_request, { params }) => {
  const { id } = await params;
  const result = await getPublicBloodRequestById(id, null);
  if (!result.ok) {
    return json({ error: result.error }, { status: result.status });
  }
  return json({ request: result.request });
});
