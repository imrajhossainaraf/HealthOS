import bcrypt from "bcryptjs";
import { getCollections } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { checkRateLimit } from "@/server/ratelimit.js";
import { consumeOtp } from "@/server/services/otp.js";
import { resetPasswordSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request) => {
  const rl = await checkRateLimit(request, "auth");
  if (!rl.ok) return rl.response;

  const parsed = await parseBody(request, resetPasswordSchema);
  if (!parsed.ok) return parsed.response;

  const { code, newPassword } = parsed.data;
  const email = parsed.data.email.toLowerCase();

  const check = await consumeOtp(email, code, "reset");
  if (!check.ok) return json({ error: check.error }, { status: check.status });

  const passwordHash = await bcrypt.hash(newPassword, 12);
  const { users } = await getCollections();
  const result = await users.updateOne(
    { email },
    {
      $set: { passwordHash, verified: true },
      $inc: { tokenVersion: 1 },
    }
  );
  if (result.matchedCount === 0) {
    return json({ error: "Account not found" }, { status: 400 });
  }
  return json({ ok: true });
});
