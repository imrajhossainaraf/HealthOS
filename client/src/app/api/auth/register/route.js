import bcrypt from "bcryptjs";
import { DEFAULT_CARD_PRIVACY, getCollections, newRandomToken } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { normalizePhone } from "@/server/phone.js";
import { checkRateLimit } from "@/server/ratelimit.js";
import { devCodeOf, issueOtp } from "@/server/services/otp.js";
import { registerSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request) => {
  const rl = await checkRateLimit(request, "auth");
  if (!rl.ok) return rl.response;

  const parsed = await parseBody(request, registerSchema);
  if (!parsed.ok) return parsed.response;

  const { email, password, name, phone } = parsed.data;
  const normalizedEmail = email.toLowerCase();
  const { users } = await getCollections();

  const existing = await users.findOne({ email: normalizedEmail });
  if (existing && existing.verified) {
    return json({ error: "An account with this email already exists" }, { status: 409 });
  }

  const normalizedPhone = phone ? normalizePhone(phone) : "";
  if (phone && !normalizedPhone) {
    return json({ error: "Enter a valid phone number" }, { status: 400 });
  }

  if (normalizedPhone) {
    const phoneOwner = await users.findOne({ phone: normalizedPhone });
    if (phoneOwner && phoneOwner.email !== normalizedEmail) {
      return json({ error: "That phone number is already registered" }, { status: 409 });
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

  try {
    if (existing) {
      const update = { $set: fields };
      if (!normalizedPhone) update.$unset = { phone: "" };
      await users.updateOne({ _id: existing._id }, update);
    } else {
      await users.insertOne({ ...fields, created_at: new Date().toISOString() });
    }
  } catch (err) {
    if (err?.code === 11000) {
      return json(
        { error: "An account with this email or phone already exists" },
        { status: 409 }
      );
    }
    throw err;
  }

  const code = await issueOtp(normalizedEmail, "verify");
  return json(
    {
      pendingVerification: true,
      email: normalizedEmail,
      devCode: devCodeOf(code),
    },
    { status: 201 }
  );
});
