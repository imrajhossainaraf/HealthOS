import { createHash } from "node:crypto";
import { attachSessionCookie, signToken } from "@/server/auth.js";
import { getCollections, publicUser, toObjectId } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { checkRateLimit } from "@/server/ratelimit.js";
import { oauthExchangeSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sha256(str) {
  return createHash("sha256").update(str).digest("hex");
}

export const POST = withHandler(async (request) => {
  const rl = await checkRateLimit(request, "auth");
  if (!rl.ok) return rl.response;

  const parsed = await parseBody(request, oauthExchangeSchema);
  if (!parsed.ok) return parsed.response;

  const codeHash = sha256(parsed.data.code);
  const { oauthCodes, users } = await getCollections();
  const consumed = await oauthCodes.findOneAndDelete({ codeHash });
  const record = consumed?.value ?? consumed;
  if (!record) {
    return json({ error: "Invalid or expired sign-in code" }, { status: 400 });
  }

  const oid = toObjectId(record.userId);
  const userDoc = oid ? await users.findOne({ _id: oid }) : null;
  if (!userDoc) return json({ error: "Account not found" }, { status: 400 });

  const user = publicUser(userDoc);
  const token = signToken(user, userDoc.tokenVersion ?? 0);
  return attachSessionCookie(json({ token, user }), token);
});
