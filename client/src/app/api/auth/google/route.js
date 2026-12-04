import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getConfig } from "@/server/config.js";
import { json, withHandler } from "@/server/http.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATE_COOKIE = "healthos_oauth_state";

export const GET = withHandler(async (request) => {
  const cfg = getConfig();
  if (!cfg.google.enabled) {
    return json({ error: "Google sign-in not configured" }, { status: 404 });
  }

  const state = randomBytes(24).toString("hex");
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI ||
    `${request.nextUrl.origin}/api/auth/google/callback`;

  const params = new URLSearchParams({
    client_id: cfg.google.clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    access_type: "online",
    include_granted_scopes: "true",
    state,
    prompt: "select_account",
  });

  const res = NextResponse.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${params}`
  );
  res.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: cfg.isProd,
    path: "/api/auth/google",
    maxAge: 600,
  });
  return res;
});
