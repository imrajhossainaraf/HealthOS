import { NextResponse } from "next/server";
import { json, withHandler } from "@/server/http.js";
import { PLACE_PHOTO_NAME_RE, fetchPlacePhoto } from "@/server/places.js";
import { checkRateLimit } from "@/server/ratelimit.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async (request) => {
  const rl = await checkRateLimit(request, "places");
  if (!rl.ok) return rl.response;

  const sp = request.nextUrl.searchParams;
  const name = String(sp.get("name") || "").trim();
  if (!PLACE_PHOTO_NAME_RE.test(name)) {
    return json({ error: "Invalid photo reference" }, { status: 400 });
  }

  const maxWidthPx = Number(sp.get("maxWidthPx")) || 480;
  try {
    const { buffer, contentType } = await fetchPlacePhoto(name, maxWidthPx);
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control":
          "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
      },
    });
  } catch (err) {
    if (
      err?.status === 400 ||
      err?.status === 404 ||
      err?.status === 502 ||
      err?.status === 503
    ) {
      return json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
});
