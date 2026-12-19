import { aiEnabled } from "@/server/ai.js";
import { getConfig } from "@/server/config.js";
import { json, withHandler } from "@/server/http.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async () => {
  const enabled = aiEnabled();
  const aiCfg = getConfig().ai;
  return json({
    enabled,
    model: enabled ? aiCfg.model : null,
    visionModel: enabled ? aiCfg.visionModel : null,
  });
});
