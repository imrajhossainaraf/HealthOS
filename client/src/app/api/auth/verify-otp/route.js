import { attachSessionCookie, signToken } from "@/server/auth.js";
import { getCollections, publicUser } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { checkRateLimit } from "@/server/ratelimit.js";
import { consumeOtp } from "@/server/services/otp.js";
import { otpVerifySchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request) => {
  const rl = await checkRateLimit(request, "auth");
  if (!rl.ok) return rl.response;

  const parsed = await parseBody(request, otpVerifySchema);
  if (!parsed.ok) return parsed.response;

  const { code } = parsed.data;
  const email = parsed.data.email.toLowerCase();

  const check = await consumeOtp(email, code, "verify");
  if (!check.ok) return json({ error: check.error }, { status: check.status });

  const { users } = await getCollections();
  const row = await users.findOneAndUpdate(
    { email },
    { $set: { verified: true } },
    { returnDocument: "after" }
  );
  const doc = row?.value ?? row;
  const user = publicUser(doc);
  if (!user) return json({ error: "Account not found" }, { status: 400 });

  const token = signToken(user, doc.tokenVersion ?? 0);
  return attachSessionCookie(json({ token, user }), token);
});
