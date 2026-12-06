import { checkClinicalSafety } from "@/server/ai.js";
import { getCollections } from "@/server/db.js";
import { requireDoctorSession } from "@/server/doctorAuth.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const doctorSafetySchema = z.object({
  medicines: z.array(z.string().trim().min(1).max(160)).min(1).max(40),
});

// POST /api/doctor/[token]/safety-check — cross-check proposed prescription medicines
// against the patient's recorded allergies, chronic conditions, and current medications.
export const POST = withHandler(async (request, { params }) => {
  const { token: rawToken } = await params;
  const token = String(rawToken || "").trim();

  const auth = await requireDoctorSession(request, token);
  if (!auth.ok) return json({ error: auth.error }, { status: 401 });

  const parsed = await parseBody(request, doctorSafetySchema);
  if (!parsed.ok) return parsed.response;

  const { documents } = await getCollections();
  const profileDoc = await documents.findOne({
    userId: auth.patientUserId,
    key: "healthos:profile",
  });
  const profile = profileDoc?.value || {};
  const existingMeds = Array.isArray(profile.medications) ? profile.medications : [];
  const combined = [...new Set([...parsed.data.medicines, ...existingMeds])];

  const safety = checkClinicalSafety({
    medicines: combined,
    allergies: profile.allergies || [],
    conditions: profile.conditions || [],
  });
  return json({ ok: true, ...safety });
});
