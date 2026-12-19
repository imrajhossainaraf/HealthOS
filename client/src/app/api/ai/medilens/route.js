import { analyzeMediLens } from "@/server/ai.js";
import { requireAuth } from "@/server/auth.js";
import {
  RX_SCAN_MAX_BODY_BYTES,
  json,
  parseBody,
  withHandler,
} from "@/server/http.js";
import { checkRateLimit } from "@/server/ratelimit.js";
import { mediLensSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// POST /api/ai/medilens — Multimodal medicine strip, prescription & lab report explainer.
export const POST = withHandler(async (request) => {
  const rl = await checkRateLimit(request, "ai");
  if (!rl.ok) return rl.response;

  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, mediLensSchema, {
    maxBytes: RX_SCAN_MAX_BODY_BYTES,
  });
  if (!parsed.ok) return parsed.response;

  try {
    const analysis = await analyzeMediLens(parsed.data);
    return json({ analysis });
  } catch (err) {
    if (err.code === "AI_DISABLED") {
      return json({ error: err.message }, { status: 503 });
    }
    console.error("[ai] medilens failed:", err?.message || err);
    return json(
      {
        error:
          "MediLens vision models are temporarily busy or rate-limited. Try again in a moment or paste text to analyze offline.",
      },
      { status: 502 }
    );
  }
});
