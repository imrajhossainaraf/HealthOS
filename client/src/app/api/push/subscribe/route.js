import { requireAuth } from "@/server/auth.js";
import { json, readJson, withHandler } from "@/server/http.js";
import { saveSubscription } from "@/server/push.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await readJson(request);
  if (!parsed.ok) return parsed.response;

  const sub = parsed.data?.subscription;
  if (!sub?.endpoint) {
    return json({ error: "Invalid subscription" }, { status: 400 });
  }
  await saveSubscription(auth.user.id, sub);
  return json({ ok: true });
});
