import { json, withHandler } from "@/server/http.js";
import { searchNearbyPlaces } from "@/server/places.js";
import { checkRateLimit } from "@/server/ratelimit.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_TYPES = new Set(["all", "hospital", "clinic", "pharmacy"]);

export const GET = withHandler(async (request) => {
  const rl = await checkRateLimit(request, "places");
  if (!rl.ok) return rl.response;

  const sp = request.nextUrl.searchParams;
  const latStr = sp.get("lat");
  const lngStr = sp.get("lng");
  const lat = Number(latStr);
  const lng = Number(lngStr);

  if (
    latStr === null ||
    lngStr === null ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return json(
      { error: "Valid lat and lng query parameters are required" },
      { status: 400 }
    );
  }

  const type = String(sp.get("type") || "all").toLowerCase();
  if (!VALID_TYPES.has(type)) {
    return json(
      { error: "type must be one of: all, hospital, clinic, pharmacy" },
      { status: 400 }
    );
  }

  const rawRadius = Number(sp.get("radius"));
  const radius = Number.isFinite(rawRadius)
    ? Math.min(50_000, Math.max(500, rawRadius))
    : 8000;

  const rawLimit = Number(sp.get("limit"));
  const defaultLimit = type === "all" ? 24 : 20;
  const limit = Number.isFinite(rawLimit)
    ? Math.min(30, Math.max(1, Math.round(rawLimit)))
    : defaultLimit;

  const q = String(sp.get("q") || "").trim().slice(0, 120);
  const openNow = sp.get("openNow") === "true";

  const result = await searchNearbyPlaces({
    lat,
    lng,
    type,
    radius,
    limit,
    q,
    openNow,
  });

  return json(result, {
    headers: {
      "Cache-Control": result.error
        ? "no-store"
        : "public, s-maxage=600, stale-while-revalidate=300",
    },
  });
});
