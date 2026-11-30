// Google OAuth 2.0 (authorization-code flow) with HttpOnly state CSRF check
// and single-use hashed code exchange so JWTs never appear in redirect URLs.
import { Router } from "express";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import {
  collections,
  publicUser,
  newRandomToken,
  DEFAULT_CARD_PRIVACY,
  ensureUserTokens,
  toObjectId,
} from "../db.js";
import { signToken } from "../auth.js";
import { config } from "../config.js";
import { validate, oauthExchangeSchema } from "../validation.js";

export const oauthRouter = Router();

const STATE_COOKIE = "healthos_oauth_state";

function sha256(str) {
  return createHash("sha256").update(str).digest("hex");
}

function parseCookies(header = "") {
  const out = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function safeEqualStr(a, b) {
  if (!a || !b) return false;
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

oauthRouter.get("/google/status", (req, res) => {
  res.json({ enabled: config.google.enabled });
});

// Step 1: set HttpOnly CSRF state cookie and redirect to Google's consent screen.
oauthRouter.get("/google", (req, res) => {
  if (!config.google.enabled) return res.status(404).json({ error: "Google sign-in not configured" });
  const state = randomBytes(24).toString("hex");
  const secureFlag = config.isProd ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `${STATE_COOKIE}=${encodeURIComponent(state)}; HttpOnly; SameSite=Lax; Path=/api/auth/google; Max-Age=600${secureFlag}`
  );
  const params = new URLSearchParams({
    client_id: config.google.clientId,
    redirect_uri: config.google.redirectUri,
    response_type: "code",
    scope: "openid email profile",
    access_type: "online",
    include_granted_scopes: "true",
    state,
    prompt: "select_account",
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
});

// Step 2: verify state cookie, exchange Google auth code, upsert user, issue one-time code.
oauthRouter.get("/google/callback", async (req, res, next) => {
  if (!config.google.enabled) return res.status(404).json({ error: "Google sign-in not configured" });
  const { code, error, state } = req.query;
  const fail = (msg) => res.redirect(`${config.clientAppUrl}/login?oauth_error=${encodeURIComponent(msg)}`);

  const cookies = parseCookies(req.headers.cookie);
  const expectedState = cookies[STATE_COOKIE];
  const secureFlag = config.isProd ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `${STATE_COOKIE}=; HttpOnly; SameSite=Lax; Path=/api/auth/google; Max-Age=0${secureFlag}`
  );

  if (!expectedState || !safeEqualStr(String(state || ""), expectedState)) {
    return fail("Invalid OAuth state");
  }
  if (error || !code) return fail(String(error || "Sign-in cancelled"));

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: String(code),
        client_id: config.google.clientId,
        client_secret: config.google.clientSecret,
        redirect_uri: config.google.redirectUri,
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

    const existing = await collections.users().findOne({ email });
    let userDoc;
    if (existing) {
      await collections.users().updateOne(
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
      const result = await collections.users().insertOne(doc);
      userDoc = { ...doc, _id: result.insertedId };
    }

    const oneTimeCode = randomBytes(32).toString("base64url");
    await collections.oauthCodes().insertOne({
      codeHash: sha256(oneTimeCode),
      userId: userDoc._id.toString(),
      createdAt: new Date(),
    });

    res.redirect(`${config.clientAppUrl}/login?code=${encodeURIComponent(oneTimeCode)}`);
  } catch (err) {
    next(err);
  }
});

// Step 3: exchange the short-lived one-time code for a Bearer JWT.
oauthRouter.post("/oauth/exchange", validate(oauthExchangeSchema), async (req, res, next) => {
  try {
    const codeHash = sha256(req.valid.code);
    const consumed = await collections.oauthCodes().findOneAndDelete({ codeHash });
    const record = consumed?.value ?? consumed;
    if (!record) {
      return res.status(400).json({ error: "Invalid or expired sign-in code" });
    }
    const oid = toObjectId(record.userId);
    const userDoc = oid ? await collections.users().findOne({ _id: oid }) : null;
    if (!userDoc) return res.status(400).json({ error: "Account not found" });

    const user = publicUser(userDoc);
    res.json({ token: signToken(user, userDoc.tokenVersion ?? 0), user });
  } catch (err) {
    next(err);
  }
});
