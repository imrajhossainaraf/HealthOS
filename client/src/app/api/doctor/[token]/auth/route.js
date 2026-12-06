import bcrypt from "bcryptjs";
import { after } from "next/server";
import { getCollections } from "@/server/db.js";
import {
  buildClearDoctorCookieHeader,
  buildDoctorCookieHeader,
  signDoctorToken,
} from "@/server/doctorAuth.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { createNotification } from "@/server/notifications.js";
import { sendPushToUser } from "@/server/push.js";
import { checkRateLimit } from "@/server/ratelimit.js";
import { emitToUser } from "@/server/realtime.js";
import { hashIp } from "@/server/services/publicReads.js";
import { doctorPortalAuthSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/doctor/[token]/auth — verify patient's exact Doctor Access Password
// and issue a short-lived, scoped HttpOnly Doctor Portal session cookie (no account needed).
export const POST = withHandler(async (request, { params }) => {
  const rl = await checkRateLimit(request, "strict");
  if (!rl.ok) return rl.response;

  const { token: rawToken } = await params;
  const token = String(rawToken || "").trim();
  if (!token || token.length < 16) {
    return json({ error: "Patient Health ID not found" }, { status: 404 });
  }

  const parsed = await parseBody(request, doctorPortalAuthSchema);
  if (!parsed.ok) return parsed.response;

  const { users, auditLogs } = await getCollections();
  const patient = await users.findOne({ publicCardToken: token });
  if (!patient) {
    return json({ error: "Patient Health ID not found" }, { status: 404 });
  }
  if (!patient.doctorAccessPasswordHash || patient.doctorPortalEnabled === false) {
    return json(
      { error: "Doctor Portal write access is not enabled for this patient." },
      { status: 403 }
    );
  }

  const ok = await bcrypt.compare(parsed.data.password, patient.doctorAccessPasswordHash);
  if (!ok) {
    return json(
      { error: "Incorrect Doctor Access Password. Ask the patient to verify their exact password." },
      { status: 401 }
    );
  }

  const patientUserId = patient._id.toString();
  const doctorJwt = signDoctorToken({
    patientUserId,
    cardToken: token,
    doctorTokenVersion: Number(patient.doctorTokenVersion) || 0,
    doctorName: parsed.data.doctorName,
    doctorRegNo: parsed.data.doctorRegNo,
    doctorClinic: parsed.data.doctorClinic,
    doctorSpecialty: parsed.data.doctorSpecialty,
  });

  const xff = request.headers.get("x-forwarded-for");
  const ip = xff ? xff.split(",")[0]?.trim() : request.headers.get("x-real-ip")?.trim() || "";
  const doctorLabel = parsed.data.doctorClinic
    ? `Dr. ${parsed.data.doctorName} (${parsed.data.doctorClinic})`
    : `Dr. ${parsed.data.doctorName}`;

  after(async () => {
    await Promise.all([
      auditLogs
        .insertOne({
          type: "doctor_portal_unlocked",
          userId: patientUserId,
          doctorName: parsed.data.doctorName,
          doctorRegNo: parsed.data.doctorRegNo || "",
          doctorClinic: parsed.data.doctorClinic || "",
          ipHash: hashIp(ip),
          createdAt: new Date(),
        })
        .catch(() => {}),
      createNotification(patientUserId, {
        category: "security",
        title: "Doctor Portal Accessed",
        body: `${doctorLabel} unlocked your QR Doctor Portal to view records and write prescriptions.`,
        url: "/profile",
        urgent: false,
      }),
      emitToUser(patientUserId, "doctor:accessed", {
        doctorName: parsed.data.doctorName,
        doctorClinic: parsed.data.doctorClinic || "",
        at: new Date().toISOString(),
      }),
      sendPushToUser(patientUserId, {
        title: "Doctor Portal Accessed",
        body: `${doctorLabel} authorized access to your HealthORE medical records.`,
        url: "/profile",
        tag: `doctor-access-${patientUserId}`,
        urgent: false,
      }).catch(() => {}),
    ]);
  });

  return json(
    {
      ok: true,
      doctor: {
        name: parsed.data.doctorName,
        regNo: parsed.data.doctorRegNo || "",
        clinic: parsed.data.doctorClinic || "",
        specialty: parsed.data.doctorSpecialty || "",
      },
    },
    {
      status: 200,
      headers: { "Set-Cookie": buildDoctorCookieHeader(doctorJwt) },
    }
  );
});

// DELETE /api/doctor/[token]/auth — end the Doctor Portal session cleanly.
export const DELETE = withHandler(async () => {
  return json(
    { ok: true },
    { status: 200, headers: { "Set-Cookie": buildClearDoctorCookieHeader() } }
  );
});
