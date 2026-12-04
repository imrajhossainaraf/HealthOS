import { getCollections } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { checkRateLimit } from "@/server/ratelimit.js";
import { devCodeOf, issueOtp } from "@/server/services/otp.js";
import { forgotPasswordSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request) => {
  const rl = await checkRateLimit(request, "auth");
  if (!rl.ok) return rl.response;

  const parsed = await parseBody(request, forgotPasswordSchema);
  if (!parsed.ok) return parsed.response;

  const email = parsed.data.email.toLowerCase();
  const { users } = await getCollections();
  const user = await users.findOne({ email });
  let devCode;
  if (user) {
    const code = await issueOtp(email, "reset");
    devCode = devCodeOf(code);
  }
  return json({
    ok: true,
    message: "If an account exists for that email, a reset code has been sent.",
    ...(devCode ? { devCode } : {}),
  });
});
