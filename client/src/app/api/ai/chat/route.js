import { chatComplete } from "@/server/ai.js";
import { requireAuth } from "@/server/auth.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { checkRateLimit } from "@/server/ratelimit.js";
import { aiChatSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const POST = withHandler(async (request) => {
  const rl = await checkRateLimit(request, "ai");
  if (!rl.ok) return rl.response;

  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, aiChatSchema);
  if (!parsed.ok) return parsed.response;

  const { copilot, messages, profile } = parsed.data;
  const history = messages.map((m) => ({
    role: m.role === "user" ? "user" : "assistant",
    content: m.text,
  }));

  try {
    const reply = await chatComplete({ copilot, messages: history, profile });
    return json({ reply });
  } catch (err) {
    if (err.code === "AI_DISABLED") {
      return json(
        { error: "AI assistant is not configured on the server." },
        { status: 503 }
      );
    }
    if (err.code === "AI_AUTH_ERROR") {
      console.error("[ai] chat auth failed:", err?.message || err);
      return json(
        { error: "AI API key was rejected by OpenRouter. Please check OPENROUTER_API_KEY in Vercel settings." },
        { status: 502 }
      );
    }
    if (err.code === "AI_POLICY_ERROR") {
      console.error("[ai] chat policy blocked:", err?.message || err);
      return json(
        {
          error:
            "OpenRouter free model endpoints are blocked by your OpenRouter privacy settings. Enable free endpoints at openrouter.ai/settings/privacy.",
        },
        { status: 502 }
      );
    }
    if (err.code === "AI_RATE_LIMIT") {
      console.error("[ai] chat rate limited:", err?.message || err);
      return json(
        { error: "AI is busy right now (free-tier rate limit). Please try again in a few seconds." },
        { status: 429 }
      );
    }
    console.error("[ai] chat failed:", err?.message || err);
    return json(
      { error: "AI service is temporarily unavailable. Please try again." },
      { status: 502 }
    );
  }
});
