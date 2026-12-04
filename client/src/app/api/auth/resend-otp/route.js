import { getCollections } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { checkRateLimit } from "@/server/ratelimit.js";
import { devCodeOf, issueOtp } from "@/server/services/otp.js";
import { otpResendSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request) => {
  const rl = await checkRateLimit(request, "auth");
  if (!rl.ok) return rl.response;

  const parsed = await parseBody(request, otpResendSchema);
  if (!parsed.ok) return parsed.response;

  const email = parsed.data.email.toLowerCase();
  const { users } = await getCollections();
  const user = await users.findOne({ email });
  if (user && !user.verified) {
    const code = await issueOtp(email, "verify");
    return json({ pendingVerification: true, email, devCode: devCodeOf(code) });
  }
  return json({ pendingVerification: true, email });
});
