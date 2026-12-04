import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getConfig } from "@/server/config.js";
import {
  DEFAULT_CARD_PRIVACY,
  ensureUserTokens,
  getCollections,
  newRandomToken,
} from "@/server/db.js";
import { json, withHandler } from "@/server/http.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATE_COOKIE = "healthos_oauth_state";

function sha256(str) {
  return createHash("sha256").update(str).digest("hex");
}

function safeEqualStr(a, b) {
  if (!a || !b) return false;
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

export const GET = withHandler(async (request) => {
  const cfg = getConfig();
  if (!cfg.google.enabled) {
    return json({ error: "Google sign-in not configured" }, { status: 404 });
  }

  const sp = request.nextUrl.searchParams;
  const code = sp.get("code");
  const error = sp.get("error");
  const state = sp.get("state");
  const origin = request.nextUrl.origin;

  const clearState = (res) => {
    res.cookies.set(STATE_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: cfg.isProd,
      path: "/api/auth/google",
      maxAge: 0,
    });
    return res;
  };
  const fail = (msg) =>
    clearState(
      NextResponse.redirect(
        `${origin}/login?oauth_error=${encodeURIComponent(msg)}`
      )
    );

  const expectedState = request.cookies.get(STATE_COOKIE)?.value || "";
  if (!expectedState || !safeEqualStr(String(state || ""), expectedState)) {
    return fail("Invalid OAuth state");
  }
  if (error || !code) return fail(String(error || "Sign-in cancelled"));

  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI || `${origin}/api/auth/google/callback`;

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: String(code),
      client_id: cfg.google.clientId,
      client_secret: cfg.google.clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) return fail("Token exchange failed");
  const { access_token } = await tokenRes.json();

  const profRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${access_token}` },
  });
  if (!profRes.ok) return fail("Could not read Google profile");
  const profile = await profRes.json();
  const email = (profile.email || "").toLowerCase();
  if (!email) return fail("Google account has no email");

  const { users, oauthCodes } = await getCollections();
  const existing = await users.findOne({ email });
  let userDoc;
  if (existing) {
    await users.updateOne(
      { _id: existing._id },
      {
        $set: {
          verified: true,
          name: existing.name || profile.name || "",
          authProvider: existing.authProvider || "google",
        },
      }
    );
    userDoc = await ensureUserTokens({
      ...existing,
      verified: true,
      name: existing.name || profile.name || "",
    });
  } else {
    const doc = {
      email,
      passwordHash: null,
      name: profile.name || "",
      verified: true,
      authProvider: "google",
      tokenVersion: 0,
      publicCardToken: newRandomToken(),
      panicToken: newRandomToken(),
      cardPrivacy: { ...DEFAULT_CARD_PRIVACY },
      created_at: new Date().toISOString(),
    };
    const result = await users.insertOne(doc);
    userDoc = { ...doc, _id: result.insertedId };
  }

  const oneTimeCode = randomBytes(32).toString("base64url");
  await oauthCodes.insertOne({
    codeHash: sha256(oneTimeCode),
    userId: userDoc._id.toString(),
    createdAt: new Date(),
  });

  return clearState(
    NextResponse.redirect(`${origin}/login?code=${encodeURIComponent(oneTimeCode)}`)
  );
});
