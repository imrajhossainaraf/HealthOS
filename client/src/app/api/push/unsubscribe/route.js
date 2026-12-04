import { requireAuth } from "@/server/auth.js";
import { json, readJson, withHandler } from "@/server/http.js";
import { removeSubscription } from "@/server/push.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await readJson(request, { allowEmpty: true });
  if (!parsed.ok) return parsed.response;

  await removeSubscription(auth.user.id, parsed.data?.endpoint);
  return json({ ok: true });
});
