import "server-only";
import bcrypt from "bcryptjs";
import { randomInt } from "node:crypto";
import { getCollections } from "../db.js";
import { getConfig } from "../config.js";
import { isEmailEnabled, sendOtpEmail, sendPasswordResetEmail } from "../email.js";

const MAX_OTP_ATTEMPTS = 5;

// In local dev/test without SMTP/Brevo, return the code so flows are testable. Never in prod.
export function devCodeOf(code) {
  const { isProd } = getConfig();
  return !isEmailEnabled() && !isProd ? code : undefined;
}

/** Generate a 6-digit code, store its bcrypt hash for `email` + `purpose`, and email it. */
export async function issueOtp(email, purpose = "verify") {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const codeHash = await bcrypt.hash(code, 10);
  const { otps } = await getCollections();
  await otps.deleteMany({ email, purpose });
  await otps.insertOne({
    email,
    purpose,
    codeHash,
    attempts: 0,
    createdAt: new Date(),
  });
  if (purpose === "reset") {
    await sendPasswordResetEmail(email, code);
  } else {
    await sendOtpEmail(email, code);
  }
  return code;
}

/** Verify a 6-digit OTP with 5-attempt lockout. */
export async function consumeOtp(email, code, purpose) {
  const { otps } = await getCollections();
  const record = await otps.findOne({ email, purpose }, { sort: { createdAt: -1 } });
  if (!record) {
    return { ok: false, status: 400, error: "No pending code — please request a new one" };
  }
  if ((record.attempts || 0) >= MAX_OTP_ATTEMPTS) {
    await otps.deleteMany({ email, purpose });
    return {
      ok: false,
      status: 429,
      error: "Too many incorrect attempts. Please request a new code.",
    };
  }
  const match = await bcrypt.compare(code, record.codeHash);
  if (!match) {
    const nextAttempts = (record.attempts || 0) + 1;
    if (nextAttempts >= MAX_OTP_ATTEMPTS) {
      await otps.deleteMany({ email, purpose });
      return {
        ok: false,
        status: 429,
        error: "Too many incorrect attempts. Please request a new code.",
      };
    }
    await otps.updateOne({ _id: record._id }, { $inc: { attempts: 1 } });
    return { ok: false, status: 400, error: "Incorrect code" };
  }
  await otps.deleteMany({ email, purpose });
  return { ok: true, record };
}
