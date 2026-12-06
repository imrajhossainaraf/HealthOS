import { requireAuth } from "@/server/auth.js";
import { json, withHandler } from "@/server/http.js";
import { checkDueRemindersForUser } from "@/server/reminders.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/reminders/check-due — safety-net dispatcher for due medicine reminders
// (handles localhost dev and tab-resume recovery when QStash callbacks cannot reach localhost).
export const POST = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const res = await checkDueRemindersForUser(auth.user.id, {
    origin: request.nextUrl.origin,
  });
  return json({ ok: true, ...res });
});
