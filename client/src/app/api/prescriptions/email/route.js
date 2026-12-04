import { requireAuth } from "@/server/auth.js";
import { sendPrescriptionEmail } from "@/server/email.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { checkRateLimit } from "@/server/ratelimit.js";
import { prescriptionEmailSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const rl = await checkRateLimit(request, "prescriptionEmail", auth.user.id);
  if (!rl.ok) return rl.response;

  const parsed = await parseBody(request, prescriptionEmailSchema);
  if (!parsed.ok) return parsed.response;

  const to = parsed.data.to || auth.user.email;
  if (!to) {
    return json({ error: "No recipient email on your account" }, { status: 400 });
  }

  const result = await sendPrescriptionEmail(to, parsed.data.prescription, {
    patientName: auth.user.name,
  });
  if (!result.sent) {
    return json({ error: "Email could not be sent" }, { status: 502 });
  }
  return json({ sent: true, to });
});
