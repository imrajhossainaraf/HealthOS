import { Router } from "express";
import bcrypt from "bcryptjs";
import { randomInt } from "node:crypto";
import {
  collections,
  publicUser,
  newRandomToken,
  DEFAULT_CARD_PRIVACY,
  toObjectId,
} from "../db.js";
import { signToken, requireAuth } from "../auth.js";
import { normalizePhone } from "../phone.js";
import { config } from "../config.js";
import { sendOtpEmail, sendPasswordResetEmail, emailEnabled } from "../email.js";
import {
  validate,
  registerSchema,
  loginSchema,
  otpVerifySchema,
  otpResendSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
  deleteAccountSchema,
} from "../validation.js";

export const authRouter = Router();

const MAX_OTP_ATTEMPTS = 5;

// In local dev/test without SMTP, return the code so flows are testable. Never in prod.
const devCodeOf = (code) => (!emailEnabled && !config.isProd ? code : undefined);

/** Generate a 6-digit code, store its hash for `email` + `purpose`, and email it. */
async function issueOtp(email, purpose = "verify") {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const codeHash = await bcrypt.hash(code, 10);
  await collections.otps().deleteMany({ email, purpose });
  await collections.otps().insertOne({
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

/** Verify a 6-digit OTP with attempt lockout. Returns { ok, status, error, record }. */
async function consumeOtp(email, code, purpose) {
  const record = await collections.otps().findOne(
    { email, purpose },
    { sort: { createdAt: -1 } }
  );
  if (!record) {
    return { ok: false, status: 400, error: "No pending code — please request a new one" };
  }
  if ((record.attempts || 0) >= MAX_OTP_ATTEMPTS) {
    await collections.otps().deleteMany({ email, purpose });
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
      await collections.otps().deleteMany({ email, purpose });
      return {
        ok: false,
        status: 429,
        error: "Too many incorrect attempts. Please request a new code.",
      };
    }
    await collections.otps().updateOne({ _id: record._id }, { $inc: { attempts: 1 } });
    return { ok: false, status: 400, error: "Incorrect code" };
  }
  await collections.otps().deleteMany({ email, purpose });
  return { ok: true, record };
}

authRouter.post("/register", validate(registerSchema), async (req, res, next) => {
  try {
    const { email, password, name, phone } = req.valid;
    const normalizedEmail = email.toLowerCase();

    const existing = await collections.users().findOne({ email: normalizedEmail });
    if (existing && existing.verified) {
      return res.status(409).json({ error: "An account with this email already exists" });
    }

    const normalizedPhone = phone ? normalizePhone(phone) : "";
    if (phone && !normalizedPhone) {
      return res.status(400).json({ error: "Enter a valid phone number" });
    }

    if (normalizedPhone) {
      const phoneOwner = await collections.users().findOne({ phone: normalizedPhone });
      if (phoneOwner && phoneOwner.email !== normalizedEmail) {
        return res.status(409).json({ error: "That phone number is already registered" });
      }
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const fields = {
      email: normalizedEmail,
      passwordHash,
      name: name || "",
      verified: false,
      authProvider: "password",
      tokenVersion: existing?.tokenVersion ?? 0,
      publicCardToken: existing?.publicCardToken || newRandomToken(),
      panicToken: existing?.panicToken || newRandomToken(),
      cardPrivacy: existing?.cardPrivacy || { ...DEFAULT_CARD_PRIVACY },
    };
    if (normalizedPhone) fields.phone = normalizedPhone;

    if (existing) {
      const update = { $set: fields };
      if (!normalizedPhone) update.$unset = { phone: "" };
      await collections.users().updateOne({ _id: existing._id }, update);
    } else {
      await collections.users().insertOne({ ...fields, created_at: new Date().toISOString() });
    }

    const code = await issueOtp(normalizedEmail, "verify");
    res.status(201).json({
      pendingVerification: true,
      email: normalizedEmail,
      devCode: devCodeOf(code),
    });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ error: "An account with this email or phone already exists" });
    }
    next(err);
  }
});

authRouter.post("/verify-otp", validate(otpVerifySchema), async (req, res, next) => {
  try {
    const { code } = req.valid;
    const email = req.valid.email.toLowerCase();

    const check = await consumeOtp(email, code, "verify");
    if (!check.ok) return res.status(check.status).json({ error: check.error });

    const row = await collections.users().findOneAndUpdate(
      { email },
      { $set: { verified: true } },
      { returnDocument: "after" }
    );
    const doc = row?.value ?? row;
    const user = publicUser(doc);
    if (!user) return res.status(400).json({ error: "Account not found" });
    res.json({ token: signToken(user, doc.tokenVersion ?? 0), user });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/resend-otp", validate(otpResendSchema), async (req, res, next) => {
  try {
    const email = req.valid.email.toLowerCase();
    const user = await collections.users().findOne({ email });
    if (user && !user.verified) {
      const code = await issueOtp(email, "verify");
      return res.json({ pendingVerification: true, email, devCode: devCodeOf(code) });
    }
    res.json({ pendingVerification: true, email });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/login", validate(loginSchema), async (req, res, next) => {
  try {
    const { password } = req.valid;
    const email = req.valid.email.toLowerCase();
    const row = await collections.users().findOne({ email });
    const ok = row?.passwordHash ? await bcrypt.compare(password, row.passwordHash) : false;
    if (!ok) return res.status(401).json({ error: "Invalid email or password" });

    if (!row.verified) {
      const code = await issueOtp(email, "verify");
      return res.status(403).json({
        error: "Please verify your email to continue",
        needsVerification: true,
        email,
        devCode: devCodeOf(code),
      });
    }

    const user = publicUser(row);
    res.json({ token: signToken(user, row.tokenVersion ?? 0), user });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/forgot-password", validate(forgotPasswordSchema), async (req, res, next) => {
  try {
    const email = req.valid.email.toLowerCase();
    const user = await collections.users().findOne({ email });
    let devCode;
    if (user) {
      const code = await issueOtp(email, "reset");
      devCode = devCodeOf(code);
    }
    res.json({
      ok: true,
      message: "If an account exists for that email, a reset code has been sent.",
      ...(devCode ? { devCode } : {}),
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/reset-password", validate(resetPasswordSchema), async (req, res, next) => {
  try {
    const { code, newPassword } = req.valid;
    const email = req.valid.email.toLowerCase();

    const check = await consumeOtp(email, code, "reset");
    if (!check.ok) return res.status(check.status).json({ error: check.error });

    const passwordHash = await bcrypt.hash(newPassword, 12);
    const result = await collections.users().updateOne(
      { email },
      {
        $set: { passwordHash, verified: true },
        $inc: { tokenVersion: 1 },
      }
    );
    if (result.matchedCount === 0) {
      return res.status(400).json({ error: "Account not found" });
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/change-password", requireAuth, validate(changePasswordSchema), async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.valid;
    const doc = req.userDoc;

    if (doc.passwordHash) {
      const ok = await bcrypt.compare(currentPassword || "", doc.passwordHash);
      if (!ok) return res.status(401).json({ error: "Current password is incorrect" });
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    const row = await collections.users().findOneAndUpdate(
      { _id: doc._id },
      {
        $set: { passwordHash },
        $inc: { tokenVersion: 1 },
      },
      { returnDocument: "after" }
    );
    const updated = row?.value ?? row;
    const user = publicUser(updated);
    res.json({ token: signToken(user, updated.tokenVersion ?? 0), user });
  } catch (err) {
    next(err);
  }
});

authRouter.delete("/account", requireAuth, validate(deleteAccountSchema), async (req, res, next) => {
  try {
    const doc = req.userDoc;
    if (doc.passwordHash) {
      const ok = await bcrypt.compare(req.valid.password || "", doc.passwordHash);
      if (!ok) return res.status(401).json({ error: "Password is incorrect" });
    }

    const userId = doc._id.toString();
    const oid = toObjectId(userId);
    await Promise.all([
      collections.documents().deleteMany({ userId }),
      collections.pushSubs().deleteMany({ userId }),
      collections.donors().deleteMany({ userId }),
      collections.alerts().deleteMany({ userId }),
      collections.otps().deleteMany({ email: doc.email }),
      collections.auditLogs().deleteMany({ userId }),
      collections.vitals().deleteMany({ userId }),
      collections.doseLogs().deleteMany({ userId }),
      collections.careInvites().deleteMany({ ownerUserId: userId }),
      collections.careMemberships().deleteMany({
        $or: [{ ownerUserId: userId }, { memberUserId: userId }],
      }),
      collections.doctorSummaries().deleteMany({ userId }),
      collections.bloodRequests().deleteMany({ userId }),
      collections.users().deleteOne({ _id: oid }),
    ]);

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});
