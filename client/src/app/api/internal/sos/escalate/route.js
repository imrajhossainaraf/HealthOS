import { json, withHandler } from "@/server/http.js";
import { executeEscalationStage, verifyEscalationRequest } from "@/server/sos.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// POST /api/internal/sos/escalate — Upstash QStash delayed webhook for Stage 2 & Stage 3.
export const POST = withHandler(async (request) => {
  const rawBody = await request.text();
  const verified = await verifyEscalationRequest(request, rawBody);
  if (!verified) {
    return json({ error: "Unauthorized escalation callback" }, { status: 401 });
  }

  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const { alertId, stage, radiusKm = 5, excludeSocketId } = body || {};
  const result = await executeEscalationStage(alertId, Number(stage), {
    radiusKm: Number(radiusKm) || 5,
    excludeSocketId,
  });

  return json({ ok: true, ...result });
});
