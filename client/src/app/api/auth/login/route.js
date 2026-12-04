import bcrypt from "bcryptjs";
import { attachSessionCookie, signToken } from "@/server/auth.js";
import { getCollections, publicUser } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { checkRateLimit } from "@/server/ratelimit.js";
import { devCodeOf, issueOtp } from "@/server/services/otp.js";
import { loginSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request) => {
  const rl = await checkRateLimit(request, "auth");
  if (!rl.ok) return rl.response;

  const parsed = await parseBody(request, loginSchema);
  if (!parsed.ok) return parsed.response;

  const { password } = parsed.data;
  const email = parsed.data.email.toLowerCase();
  const { users } = await getCollections();
  const row = await users.findOne({ email });
  const ok = row?.passwordHash ? await bcrypt.compare(password, row.passwordHash) : false;
  if (!ok) return json({ error: "Invalid email or password" }, { status: 401 });

  if (!row.verified) {
    const code = await issueOtp(email, "verify");
    return json(
      {
        error: "Please verify your email to continue",
        needsVerification: true,
        email,
        devCode: devCodeOf(code),
      },
      { status: 403 }
    );
  }

  const user = publicUser(row);
  const token = signToken(user, row.tokenVersion ?? 0);
  return attachSessionCookie(json({ token, user }), token);
});
