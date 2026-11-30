import jwt from "jsonwebtoken";
import { config } from "./config.js";
import { collections, publicUser, toObjectId } from "./db.js";

export function signToken(user, tokenVersion) {
  const id = user.id || user._id?.toString();
  const tv = typeof tokenVersion === "number" ? tokenVersion : user.tokenVersion ?? 0;
  return jwt.sign({ sub: id, email: user.email, tv }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
}

export function verifyToken(token) {
  return jwt.verify(token, config.jwtSecret);
}

async function findValidUser(payload) {
  const _id = toObjectId(payload?.sub);
  if (!_id) return null;
  const user = await collections.users().findOne({ _id });
  if (!user) return null;
  if ((payload.tv ?? 0) !== (user.tokenVersion ?? 0)) return null;
  return user;
}

/** Express middleware: require a valid Bearer token; attaches req.user. */
export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Authentication required" });

  try {
    const payload = verifyToken(token);
    const user = await findValidUser(payload);
    if (!user) return res.status(401).json({ error: "Invalid or revoked session" });
    req.user = publicUser(user);
    req.userDoc = user;
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

/** Socket.io handshake auth — same token + tokenVersion check, returns public user or null. */
export async function authenticateSocket(token) {
  if (!token) return null;
  try {
    const payload = verifyToken(token);
    const user = await findValidUser(payload);
    return publicUser(user);
  } catch {
    return null;
  }
}
