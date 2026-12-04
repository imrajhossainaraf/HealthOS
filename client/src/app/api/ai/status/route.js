import { aiEnabled } from "@/server/ai.js";
import { getConfig } from "@/server/config.js";
import { json, withHandler } from "@/server/http.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async () => {
  const enabled = aiEnabled();
  return json({ enabled, model: enabled ? getConfig().ai.model : null });
});
