import { matchesMember, mongoMemberFilter } from "@/lib/memberScope.js";
import { requireAuth } from "@/server/auth.js";
import { getCollections, toObjectId } from "@/server/db.js";
import { json, withHandler } from "@/server/http.js";
import { sanitizePhotoDataUrl } from "@/server/photo.js";
import {
  appointmentToClient,
  resolveDoctorPhotos,
} from "@/server/services/appointments.js";
import { sanitizeCarePeerProfile } from "@/server/services/careCircle.js";
import { vitalToClient } from "@/server/services/vitals.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async (request, { params }) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const _id = toObjectId(id);
  if (!_id) return json({ error: "Invalid membership id" }, { status: 400 });

  const uid = auth.user.id;
  const {
    careMemberships,
    users,
    documents,
    vitals,
    doseLogs,
    medicalDocuments,
    appointments,
    doctors,
  } = await getCollections();

  const membership = await careMemberships.findOne({
    _id,
    $or: [{ ownerUserId: uid }, { memberUserId: uid }],
  });
  if (!membership) {
    return json({ error: "Care Circle member not found" }, { status: 404 });
  }

  const peerUserId =
    membership.ownerUserId === uid ? membership.memberUserId : membership.ownerUserId;
  const peerOid = toObjectId(peerUserId);

  const rawDateKey = String(request.nextUrl.searchParams.get("dateKey") || "").trim();
  const dateKey = /^\d{4}-\d{2}-\d{2}$/.test(rawDateKey)
    ? rawDateKey
    : new Date().toISOString().slice(0, 10);

  const [peerUser, peerDocs, vitalRows, doseRows, medDocRows, apptRows] =
    await Promise.all([
      peerOid ? users.findOne({ _id: peerOid }) : null,
      documents
        .find({
          userId: peerUserId,
          key: {
            $in: [
              "healthos:profile",
              "healthos:emergencyContacts",
              "healthos:prescriptions",
              "healthos:medHistory",
            ],
          },
        })
        .toArray(),
      vitals
        .find({ userId: peerUserId, ...mongoMemberFilter("self") })
        .sort({ recordedAt: -1 })
        .limit(60)
        .toArray(),
      doseLogs
        .find({ userId: peerUserId, dateKey, ...mongoMemberFilter("self") })
        .toArray(),
      medicalDocuments
        .find(
          { userId: peerUserId, ...mongoMemberFilter("self") },
          { projection: { fileDataUrl: 0 } }
        )
        .sort({ createdAt: -1 })
        .limit(50)
        .toArray(),
      appointments
        .find({
          patientUserId: peerUserId,
          memberId: { $in: ["self", null, ""] },
        })
        .sort({ dateKey: -1, startTime: -1, createdAt: -1 })
        .limit(30)
        .toArray(),
    ]);

  const docMap = new Map(peerDocs.map((d) => [d.key, d.value]));
  const profile = sanitizeCarePeerProfile({
    userDoc: peerUser,
    profileDocValue: docMap.get("healthos:profile") || {},
    contactsValue: docMap.get("healthos:emergencyContacts") || [],
  });

  const rawRx = Array.isArray(docMap.get("healthos:prescriptions"))
    ? docMap.get("healthos:prescriptions")
    : [];
  const prescriptions = rawRx
    .filter((rx) => matchesMember(rx, "self"))
    .slice(0, 40)
    .map((rx) => ({
      id: rx.id || "",
      title: rx.title || "Prescription",
      diagnosis: rx.diagnosis || "",
      date: rx.date || "",
      followUpDate: rx.followUpDate || "",
      notes: rx.notes || "",
      source: rx.source || "patient",
      locked: Boolean(rx.locked || rx.source === "doctor_portal"),
      prescribedBy: rx.prescribedBy || null,
      medicines: Array.isArray(rx.medicines)
        ? rx.medicines.map((m) => ({
            id: m.id || "",
            name: m.name || "",
            dose: m.dose || "",
            when: m.when || "",
            meal: m.meal || "",
            duration: m.duration || "",
            time: m.time || "",
            times: Array.isArray(m.times) ? m.times : m.time ? [m.time] : [],
          }))
        : [],
      createdAt: rx.createdAt || null,
    }));

  const rawHistory = Array.isArray(docMap.get("healthos:medHistory"))
    ? docMap.get("healthos:medHistory")
    : [];
  const medHistory = rawHistory
    .filter((h) => matchesMember(h, "self"))
    .slice(0, 40)
    .map((h) => ({
      id: h.id || "",
      date: h.date || "",
      problems: h.problems || "",
      solutions: h.solutions || "",
      doctor: h.doctor || "",
      createdAt: h.createdAt || null,
    }));

  const docOids = [
    ...new Set(
      apptRows.map((a) => a.doctorId).filter(Boolean).map(toObjectId).filter(Boolean)
    ),
  ];
  const doctorPhotoById = new Map();
  if (docOids.length > 0) {
    const rawDoctors = await doctors.find({ _id: { $in: docOids } }).toArray();
    const resolvedDoctors = await resolveDoctorPhotos(rawDoctors, { users, documents });
    for (const d of resolvedDoctors) {
      const p = sanitizePhotoDataUrl(d?.photoDataUrl);
      if (p) doctorPhotoById.set(d._id.toString(), p);
    }
  }

  return json({
    membership: {
      id: membership._id.toString(),
      relation: membership.relation || "caregiver",
      role: membership.role || "caregiver",
      label: membership.label || "",
      direction:
        membership.ownerUserId === uid ? "invited_by_me" : "caring_for_peer",
      peerUserId,
    },
    dateKey,
    profile,
    prescriptions,
    medHistory,
    vitals: vitalRows.map(vitalToClient),
    doses: doseRows.map((d) => ({
      medicineKey: d.medicineKey,
      medicineName: d.medicineName || "",
      taken: Boolean(d.taken),
    })),
    documents: medDocRows.map((d) => ({
      id: d._id?.toString(),
      title: d.title || "Medical Document",
      category: d.category || "Other",
      date: d.date || "",
      provider: d.provider || "",
      summary: d.summary || "",
      fileName: d.fileName || "",
      mimeType: d.mimeType || "",
      hasFile: Boolean(d.hasFile),
      createdAt:
        d.createdAt instanceof Date ? d.createdAt.toISOString() : d.createdAt || null,
    })),
    appointments: apptRows.map((r) => {
      const livePhoto = doctorPhotoById.get(r.doctorId);
      return appointmentToClient(
        livePhoto ? { ...r, doctorPhotoDataUrl: livePhoto } : r
      );
    }),
  });
});

export const DELETE = withHandler(async (request, { params }) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const _id = toObjectId(id);
  if (!_id) return json({ error: "Invalid membership id" }, { status: 400 });

  const { careMemberships } = await getCollections();
  const result = await careMemberships.deleteOne({
    _id,
    $or: [{ ownerUserId: auth.user.id }, { memberUserId: auth.user.id }],
  });
  if (result.deletedCount === 0) {
    return json({ error: "Care Circle member not found" }, { status: 404 });
  }
  return json({ ok: true });
});
