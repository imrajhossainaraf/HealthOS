import { scanPrescription } from "@/server/ai.js";
import { requireAuth } from "@/server/auth.js";
import {
  RX_SCAN_MAX_BODY_BYTES,
  json,
  parseBody,
  withHandler,
} from "@/server/http.js";
import { checkRateLimit } from "@/server/ratelimit.js";
import { rxScanSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const POST = withHandler(async (request) => {
  const rl = await checkRateLimit(request, "ai");
  if (!rl.ok) return rl.response;

  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, rxScanSchema, {
    maxBytes: RX_SCAN_MAX_BODY_BYTES,
  });
  if (!parsed.ok) return parsed.response;

  try {
    const prescription = await scanPrescription(parsed.data);
    return json({ prescription });
  } catch (err) {
    if (err.code === "AI_DISABLED") {
      return json({ error: err.message }, { status: 503 });
    }
    console.error("[ai] scan-prescription failed:", err?.message || err);
    return json(
      {
        error:
          "Prescription scan failed. Try pasting the prescription text instead.",
      },
      { status: 502 }
    );
  }
});
