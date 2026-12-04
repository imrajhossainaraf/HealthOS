import "server-only";
import jwt from "jsonwebtoken";
import { cookies } from "next/headers";
import { getConfig } from "./config.js";
import { getCollections, publicUser, toObjectId } from "./db.js";
import { json } from "./http.js";

export const SESSION_COOKIE = "healthos_session";
const SESSION_MAX_AGE_SEC = 7 * 24 * 60 * 60;

export function signToken(user, tokenVersion) {
  const { jwtSecret, jwtExpiresIn } = getConfig();
  const id = user.id || user._id?.toString();
  const tv = typeof tokenVersion === "number" ? tokenVersion : user.tokenVersion ?? 0;
  return jwt.sign({ sub: id, email: user.email, tv }, jwtSecret, {
    expiresIn: jwtExpiresIn,
  });
}

export function verifyToken(token) {
  const { jwtSecret } = getConfig();
  return jwt.verify(token, jwtSecret);
}

export async function findValidUser(payload) {
  const _id = toObjectId(payload?.sub);
  if (!_id) return null;
  const { users } = await getCollections();
  const user = await users.findOne({ _id });
  if (!user) return null;
  if ((payload.tv ?? 0) !== (user.tokenVersion ?? 0)) return null;
  return user;
}

/** Extract JWT from Authorization Bearer header first, then HttpOnly session cookie. */
export function extractToken(request) {
  const header = request.headers.get("authorization") || "";
  if (header.startsWith("Bearer ")) {
    const t = header.slice(7).trim();
    if (t) return t;
  }
  const cookieToken = request.cookies?.get?.(SESSION_COOKIE)?.value;
  if (cookieToken) return cookieToken;
  return null;
}

/** Authenticate an API request. Returns `{ ok: true, user, userDoc }` or `{ ok: false, response }`. */
export async function requireAuth(request) {
  const token = extractToken(request);
  if (!token) {
    return {
      ok: false,
      response: json({ error: "Authentication required" }, { status: 401 }),
    };
  }
  try {
    const payload = verifyToken(token);
    const userDoc = await findValidUser(payload);
    if (!userDoc) {
      return {
        ok: false,
        response: json({ error: "Invalid or revoked session" }, { status: 401 }),
      };
    }
    return { ok: true, user: publicUser(userDoc), userDoc };
  } catch {
    return {
      ok: false,
      response: json({ error: "Invalid or expired token" }, { status: 401 }),
    };
  }
}

/** Attach HttpOnly SameSite=Lax session cookie onto a NextResponse. */
export function attachSessionCookie(response, token) {
  const { isProd } = getConfig();
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: SESSION_MAX_AGE_SEC,
  });
  return response;
}

/** Clear HttpOnly session cookie on logout / account deletion. */
export function clearSessionCookie(response) {
  const { isProd } = getConfig();
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: 0,
  });
  return response;
}

/** Helper for Server Components to read the current signed-in user from HttpOnly cookie. */
export async function getServerSession() {
  try {
    const store = await cookies();
    const token = store.get(SESSION_COOKIE)?.value;
    if (!token) return null;
    const payload = verifyToken(token);
    const userDoc = await findValidUser(payload);
    return userDoc ? publicUser(userDoc) : null;
  } catch {
    return null;
  }
}
