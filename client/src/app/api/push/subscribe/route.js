import { requireAuth } from "@/server/auth.js";
import { json, readJson, withHandler } from "@/server/http.js";
import {
  isValidPushSubscription,
  saveSubscription,
  sendPushToSubscription,
} from "@/server/push.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await readJson(request);
  if (!parsed.ok) return parsed.response;

  const sub = parsed.data?.subscription;
  if (!isValidPushSubscription(sub)) {
    return json({ error: "Invalid push subscription payload" }, { status: 400 });
  }

  const { isNew } = await saveSubscription(auth.user.id, sub);

  let welcomeSent = false;
  if (parsed.data?.sendWelcome === true) {
    const pushRes = await sendPushToSubscription(sub, {
      title: "HealthORE Push Alerts Active",
      body: "You'll now receive Family Care Circle check-ins, high-risk vital warnings, and SOS alerts even when the app is closed.",
      url: "/family",
      tag: "healthos-welcome",
      urgent: false,
    });
    welcomeSent = pushRes.sent;
  }

  return json({ ok: true, isNew, welcomeSent });
});
