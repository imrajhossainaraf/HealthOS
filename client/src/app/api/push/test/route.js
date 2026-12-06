import { requireAuth } from "@/server/auth.js";
import { json, readJson, withHandler } from "@/server/http.js";
import { isPushEnabled, sendPushToUser } from "@/server/push.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  if (!isPushEnabled()) {
    return json(
      { error: "Web Push is not configured on the server (missing VAPID keys)." },
      { status: 503 }
    );
  }

  const parsed = await readJson(request, { allowEmpty: true });
  if (!parsed.ok) return parsed.response;

  const endpoint =
    typeof parsed.data?.endpoint === "string" && parsed.data.endpoint.trim()
      ? parsed.data.endpoint.trim()
      : undefined;

  const sent = await sendPushToUser(
    auth.user.id,
    {
      title: "HealthORE Test Notification",
      body: "Push notifications are working on this device for Family Care Circle & SOS alerts.",
      url: "/family",
      tag: `healthos-test-${Date.now()}`,
      urgent: false,
    },
    { endpoint }
  );

  if (sent === 0) {
    return json(
      { error: "No active push subscription found for this device. Enable push alerts first." },
      { status: 400 }
    );
  }

  return json({ ok: true, sent });
});
