import { json, withHandler } from "@/server/http.js";
import { geocodeArea } from "@/server/places.js";
import { checkRateLimit } from "@/server/ratelimit.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async (request) => {
  const rl = await checkRateLimit(request, "places");
  if (!rl.ok) return rl.response;

  const q = String(request.nextUrl.searchParams.get("q") || "").trim();
  if (q.length < 2 || q.length > 120) {
    return json(
      { error: "Query q must be between 2 and 120 characters" },
      { status: 400 }
    );
  }

  const result = await geocodeArea(q);
  return json(result, {
    headers: {
      "Cache-Control": result.error
        ? "no-store"
        : "public, s-maxage=600, stale-while-revalidate=300",
    },
  });
});
