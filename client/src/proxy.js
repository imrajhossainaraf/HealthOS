// Next.js 16 Proxy boundary (replaces deprecated middleware.js; runs in Node.js runtime).
// Handles global /api/* rate limiting, optional cross-origin CORS allowlist, and
// request ID correlation.
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getConfig } from "./server/config.js";
import { checkRateLimit } from "./server/ratelimit.js";

const CORS_HEADERS = {
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Credentials": "true",
};

export async function proxy(request) {
  const { pathname } = request.nextUrl;
  const origin = request.headers.get("origin");
  const isCrossOrigin = Boolean(origin && origin !== request.nextUrl.origin);

  if (isCrossOrigin) {
    const { allowedOrigins } = getConfig();
    const allowed = allowedOrigins.includes(origin);
    if (!allowed) {
      return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
    }
    if (request.method === "OPTIONS") {
      return new NextResponse(null, {
        status: 204,
        headers: { "Access-Control-Allow-Origin": origin, ...CORS_HEADERS },
      });
    }
  }

  let rateHeaders = {};
  if (pathname !== "/api/health" && !pathname.startsWith("/api/internal/")) {
    const rl = await checkRateLimit(request, "general");
    if (!rl.ok) return rl.response;
    rateHeaders = rl.headers;
  }

  const requestId = request.headers.get("x-request-id") || randomUUID();
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-request-id", requestId);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  response.headers.set("x-request-id", requestId);
  for (const [k, v] of Object.entries(rateHeaders)) {
    response.headers.set(k, v);
  }
  if (isCrossOrigin && origin) {
    response.headers.set("Access-Control-Allow-Origin", origin);
    for (const [k, v] of Object.entries(CORS_HEADERS)) {
      response.headers.set(k, v);
    }
  }
  return response;
}

export const config = {
  matcher: ["/api/:path*"],
};
