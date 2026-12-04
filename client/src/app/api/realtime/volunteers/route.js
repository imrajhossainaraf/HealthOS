import { requireAuth } from "@/server/auth.js";
import { json, withHandler } from "@/server/http.js";
import { listActiveVolunteers } from "@/server/realtime.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const volunteers = await listActiveVolunteers();
  return json({ volunteers });
});
