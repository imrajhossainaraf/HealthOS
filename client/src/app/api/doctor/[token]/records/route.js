import { requireDoctorSession } from "@/server/doctorAuth.js";
import { json, withHandler } from "@/server/http.js";
import { buildPublicEmergencyCard } from "@/server/services/publicReads.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/doctor/[token]/records — full patient clinical record for an authorized doctor session.
export const GET = withHandler(async (request, { params }) => {
  const { token: rawToken } = await params;
  const token = String(rawToken || "").trim();

  const auth = await requireDoctorSession(request, token);
  if (!auth.ok) {
    return json({ error: auth.error }, { status: 401 });
  }

  const record = await buildPublicEmergencyCard(auth.patient, { bypassPrivacy: true });
  return json({
    ok: true,
    doctor: auth.doctor,
    record,
    permissions: {
      viewPersonalInfo: true,
      viewMedicalHistory: true,
      viewAllergiesAndConditions: true,
      viewCurrentMedications: true,
      viewVitals: true,
      viewPreviousPrescriptions: true,
      writeNewPrescriptions: true,
      modifyExistingPrescriptions: false,
      deletePatientRecords: false,
    },
  });
});
