import { getConfig } from "@/server/config.js";
import { json, withHandler } from "@/server/http.js";
import { resolvePlacesProvider } from "@/server/places.js";
import { checkRateLimit } from "@/server/ratelimit.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async (request) => {
  const rl = await checkRateLimit(request, "places");
  if (!rl.ok) return rl.response;

  const cfg = getConfig();
  const provider = resolvePlacesProvider(cfg);
  return json({
    configured: true,
    provider,
    googleConfigured: cfg.googlePlaces.enabled,
    geoapifyConfigured: cfg.geoapify.enabled,
  });
});
