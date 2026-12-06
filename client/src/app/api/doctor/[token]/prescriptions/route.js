import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { checkClinicalSafety } from "@/server/ai.js";
import { getCollections } from "@/server/db.js";
import { requireDoctorSession } from "@/server/doctorAuth.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { createNotification } from "@/server/notifications.js";
import { sendPushToUser } from "@/server/push.js";
import { emitToUser } from "@/server/realtime.js";
import { syncMedicineReminders } from "@/server/reminders.js";
import { doctorPrescriptionSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/doctor/[token]/prescriptions — APPEND-ONLY prescription creation by an
// authorized doctor. Existing prescriptions CANNOT be modified or deleted via the Doctor Portal.
export const POST = withHandler(async (request, { params }) => {
  const { token: rawToken } = await params;
  const token = String(rawToken || "").trim();

  const auth = await requireDoctorSession(request, token);
  if (!auth.ok) return json({ error: auth.error }, { status: 401 });

  const parsed = await parseBody(request, doctorPrescriptionSchema);
  if (!parsed.ok) return parsed.response;

  const d = parsed.data;
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const rxId = `drx-${Date.now().toString(36)}-${randomUUID().slice(0, 6)}`;

  const medicines = d.medicines.map((m, idx) => {
    const times = Array.isArray(m.times) && m.times.length > 0
      ? [...new Set(m.times)]
      : m.time
      ? [m.time]
      : [];
    return {
      id: `m-${idx}-${randomUUID().slice(0, 5)}`,
      name: m.name,
      dose: m.dose || "",
      when: m.when || "",
      meal: m.meal || "",
      duration: m.duration || "",
      time: times[0] || "",
      times,
      reminderEnabled: times.length > 0,
    };
  });

  const newRx = {
    id: rxId,
    title: d.title,
    diagnosis: d.diagnosis || "",
    date: d.date || todayStr,
    followUpDate: d.followUpDate || "",
    notes: d.notes || "",
    source: "doctor_portal",
    locked: true,
    prescribedBy: {
      name: auth.doctor.name,
      regNo: auth.doctor.regNo || "",
      clinic: auth.doctor.clinic || "",
      specialty: auth.doctor.specialty || "",
    },
    medicines,
    createdAt: now.toISOString(),
  };

  const { documents, auditLogs } = await getCollections();
  const [profileDoc, rxDoc, historyDoc] = await Promise.all([
    documents.findOne({ userId: auth.patientUserId, key: "healthos:profile" }),
    documents.findOne({ userId: auth.patientUserId, key: "healthos:prescriptions" }),
    documents.findOne({ userId: auth.patientUserId, key: "healthos:medHistory" }),
  ]);

  const profile = profileDoc?.value || {};
  const existingRx = Array.isArray(rxDoc?.value) ? rxDoc.value : [];
  const nextRxList = [newRx, ...existingRx].slice(0, 60);

  await documents.updateOne(
    { userId: auth.patientUserId, key: "healthos:prescriptions" },
    { $set: { value: nextRxList, updatedAt: now.toISOString() } },
    { upsert: true }
  );

  if (d.addToHistory !== false) {
    const existingHistory = Array.isArray(historyDoc?.value) ? historyDoc.value : [];
    const historyEntry = {
      id: `dh-${Date.now().toString(36)}-${randomUUID().slice(0, 5)}`,
      date: newRx.date,
      problems: d.diagnosis || d.title,
      solutions: `Prescribed by Dr. ${auth.doctor.name}: ${medicines.map((m) => m.name).join(", ")}`,
      doctor: `Dr. ${auth.doctor.name}${auth.doctor.clinic ? ` (${auth.doctor.clinic})` : ""}`,
      prescriptionId: rxId,
      source: "doctor_portal",
      createdAt: now.toISOString(),
    };
    await documents.updateOne(
      { userId: auth.patientUserId, key: "healthos:medHistory" },
      { $set: { value: [historyEntry, ...existingHistory].slice(0, 80), updatedAt: now.toISOString() } },
      { upsert: true }
    );
  }

  const safety = checkClinicalSafety({
    medicines: [
      ...medicines.map((m) => m.name),
      ...(Array.isArray(profile.medications) ? profile.medications : []),
    ],
    allergies: profile.allergies || [],
    conditions: profile.conditions || [],
  });

  const origin = request.nextUrl.origin;
  after(async () => {
    await Promise.all([
      syncMedicineReminders(auth.patientUserId, nextRxList, { origin }).catch(() => {}),
      auditLogs
        .insertOne({
          type: "doctor_prescription_created",
          userId: auth.patientUserId,
          prescriptionId: rxId,
          doctorName: auth.doctor.name,
          doctorRegNo: auth.doctor.regNo || "",
          doctorClinic: auth.doctor.clinic || "",
          medicineCount: medicines.length,
          createdAt: now,
        })
        .catch(() => {}),
      createNotification(auth.patientUserId, {
        category: "prescription",
        title: `New Prescription from Dr. ${auth.doctor.name}`,
        body: `${newRx.title} — ${medicines.length} medicine(s) saved to your Care Vault & QR Health Card.`,
        url: "/docs",
        urgent: false,
        meta: { prescriptionId: rxId, doctorName: auth.doctor.name },
      }),
      emitToUser(auth.patientUserId, "prescription:added", {
        prescriptionId: rxId,
        doctorName: auth.doctor.name,
        title: newRx.title,
      }),
      sendPushToUser(auth.patientUserId, {
        title: `New Prescription · Dr. ${auth.doctor.name}`,
        body: `${newRx.title} (${medicines.length} medicine${medicines.length === 1 ? "" : "s"}) added to your HealthORE records.`,
        url: "/docs",
        tag: `rx-${rxId}`,
        urgent: false,
      }).catch(() => {}),
    ]);
  });

  return json({ ok: true, prescription: newRx, safety }, { status: 201 });
});

// Explicitly block modification and deletion via Doctor Portal.
export const PUT = withHandler(async () =>
  json(
    { error: "Modifying existing prescriptions is restricted in the Doctor Portal." },
    { status: 403 }
  )
);

export const PATCH = withHandler(async () =>
  json(
    { error: "Modifying existing prescriptions is restricted in the Doctor Portal." },
    { status: 403 }
  )
);

export const DELETE = withHandler(async () =>
  json(
    { error: "Deleting patient medical records is forbidden in the Doctor Portal." },
    { status: 403 }
  )
);
