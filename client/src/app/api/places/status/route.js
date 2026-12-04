import { getConfig } from "@/server/config.js";
import { json, withHandler } from "@/server/http.js";
import { checkRateLimit } from "@/server/ratelimit.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async (request) => {
  const rl = await checkRateLimit(request, "places");
  if (!rl.ok) return rl.response;

  return json({ googleConfigured: getConfig().googlePlaces.enabled });
});
