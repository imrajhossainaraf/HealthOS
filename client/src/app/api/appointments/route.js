import { after } from "next/server";
import { normalizeMemberId } from "@/lib/memberScope.js";
import { requireAuth } from "@/server/auth.js";
import { getCollections, toObjectId } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { createNotification } from "@/server/notifications.js";
import { normalizePhone } from "@/server/phone.js";
import { sanitizePhotoDataUrl } from "@/server/photo.js";
import { sendPushToUser } from "@/server/push.js";
import { emitToUser } from "@/server/realtime.js";
import {
  appointmentToClient,
  generateSlotsForDate,
  resolveDoctorPhotos,
} from "@/server/services/appointments.js";
import { appointmentCreateSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const sp = request.nextUrl.searchParams;
  const role = sp.get("role") === "doctor" ? "doctor" : "patient";
  const status = sp.get("status");
  const memberIdParam = sp.get("memberId");

  const query =
    role === "doctor"
      ? { doctorUserId: auth.user.id }
      : { patientUserId: auth.user.id };

  if (role === "patient" && memberIdParam) {
    query.memberId = normalizeMemberId(memberIdParam);
  }
  if (status && ["pending", "confirmed", "completed", "cancelled"].includes(status)) {
    query.status = status;
  }

  const { appointments, doctors, users, documents } = await getCollections();
  const rows = await appointments
    .find(query)
    .sort({ dateKey: -1, startTime: -1, createdAt: -1 })
    .limit(100)
    .toArray();

  const docOids = [
    ...new Set(rows.map((r) => r.doctorId).filter(Boolean).map(toObjectId).filter(Boolean)),
  ];
  const doctorPhotoById = new Map();
  if (docOids.length > 0) {
    const rawDocs = await doctors.find({ _id: { $in: docOids } }).toArray();
    const resolvedDocs = await resolveDoctorPhotos(rawDocs, { users, documents });
    for (const d of resolvedDocs) {
      const p = sanitizePhotoDataUrl(d?.photoDataUrl);
      if (p) doctorPhotoById.set(d._id.toString(), p);
    }
  }

  return json({
    appointments: rows.map((r) => {
      const livePhoto = doctorPhotoById.get(r.doctorId);
      return appointmentToClient(
        livePhoto ? { ...r, doctorPhotoDataUrl: livePhoto } : r
      );
    }),
  });
});

export const POST = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, appointmentCreateSchema);
  if (!parsed.ok) return parsed.response;

  const d = parsed.data;
  const doctorOid = toObjectId(d.doctorId);
  if (!doctorOid) return json({ error: "Invalid doctorId" }, { status: 400 });

  const { doctors, appointments, users, documents } = await getCollections();
  const rawDoctor = await doctors.findOne({ _id: doctorOid, active: { $ne: false } });
  if (!rawDoctor) return json({ error: "Doctor not found" }, { status: 404 });
  const [doctor] = await resolveDoctorPhotos([rawDoctor], { users, documents });
  if (doctor.acceptingBookings === false) {
    return json({ error: "Doctor is currently not accepting new bookings" }, { status: 400 });
  }

  const modes = Array.isArray(doctor.consultationModes)
    ? doctor.consultationModes
    : ["in_person"];
  if (!modes.includes(d.mode)) {
    return json(
      { error: `This doctor does not offer ${d.mode.replace("_", "-")} consultations` },
      { status: 400 }
    );
  }

  const doctorIdStr = doctor._id.toString();
  const slots = generateSlotsForDate(doctor, d.dateKey, new Set());
  const matchedSlot = slots.find((s) => s.startTime === d.startTime);
  if (!matchedSlot) {
    return json(
      { error: "Selected time slot is not in this doctor's schedule for that date" },
      { status: 400 }
    );
  }
  if (matchedSlot.past) {
    return json({ error: "Cannot book a time slot in the past" }, { status: 400 });
  }
  if (matchedSlot.mode !== "both" && matchedSlot.mode !== d.mode) {
    return json(
      { error: `Selected slot is only available for ${matchedSlot.mode.replace("_", "-")} visits` },
      { status: 400 }
    );
  }

  const conflict = await appointments.findOne({
    doctorId: doctorIdStr,
    dateKey: d.dateKey,
    startTime: d.startTime,
    status: { $in: ["pending", "confirmed"] },
  });
  if (conflict) {
    return json({ error: "This time slot is already booked" }, { status: 409 });
  }

  const memberId = normalizeMemberId(d.memberId);
  const now = new Date();
  const doc = {
    doctorId: doctorIdStr,
    doctorUserId: doctor.userId,
    doctorName: doctor.fullName,
    doctorSpecialty: doctor.specialty,
    doctorPhotoDataUrl: sanitizePhotoDataUrl(doctor.photoDataUrl),
    chamberName: doctor.chamberName || "",
    chamberAddress: doctor.chamberAddress || "",
    area: doctor.area || "",
    feeBdt: Number(doctor.feeBdt) || 0,
    patientUserId: auth.user.id,
    memberId,
    patientName: d.patientName,
    patientRelation: d.patientRelation || "Self",
    patientPhone: d.patientPhone ? normalizePhone(d.patientPhone) : "",
    dateKey: d.dateKey,
    startTime: matchedSlot.startTime,
    endTime: matchedSlot.endTime,
    mode: d.mode,
    reason: d.reason || "",
    summaryToken: d.summaryToken || "",
    status: "pending",
    doctorNotes: "",
    meetingLink: "",
    cancelReason: "",
    createdAt: now,
    updatedAt: now,
  };

  let result;
  try {
    result = await appointments.insertOne(doc);
  } catch (err) {
    if (err?.code === 11000) {
      return json({ error: "This time slot was just booked by another patient" }, { status: 409 });
    }
    throw err;
  }

  const saved = appointmentToClient({ ...doc, _id: result.insertedId });

  after(async () => {
    const title = `New Appointment Request: ${saved.patientName}`;
    const body = `${saved.dateKey} at ${saved.startTime} (${saved.mode === "online" ? "Online" : "In-Person"})`;
    await Promise.all([
      createNotification(doctor.userId, {
        category: "appointment",
        title,
        body,
        url: "/appointments/doctor",
        urgent: false,
        meta: { appointmentId: saved.id },
      }),
      emitToUser(doctor.userId, "appointment:updated", { appointment: saved }),
      sendPushToUser(doctor.userId, {
        title,
        body,
        url: "/appointments/doctor",
        tag: `appt-${saved.id}`,
      }).catch(() => {}),
    ]);
  });

  return json({ appointment: saved }, { status: 201 });
});
