import { json, withHandler } from "@/server/http.js";
import { fireMedicineReminder } from "@/server/reminders.js";
import { verifyEscalationRequest } from "@/server/sos.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// POST /api/internal/reminders/fire — Upstash QStash signed callback for scheduled medicine reminders.
export const POST = withHandler(async (request) => {
  const rawBody = await request.text();
  const verified = await verifyEscalationRequest(
    request,
    rawBody,
    "/api/internal/reminders/fire"
  );
  if (!verified) {
    return json({ error: "Unauthorized reminder callback" }, { status: 401 });
  }

  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const { reminderId, slot, expectedDateKey } = body || {};
  const result = await fireMedicineReminder(reminderId, {
    slot,
    expectedDateKey,
    origin: request.nextUrl.origin,
  });

  return json({ ok: true, ...result });
});
