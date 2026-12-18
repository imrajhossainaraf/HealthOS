import { requireAuth } from "@/server/auth.js";
import { getCollections } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { normalizePhone } from "@/server/phone.js";
import { sanitizePhotoDataUrl } from "@/server/photo.js";
import { doctorToClient, resolveDoctorPhotos } from "@/server/services/appointments.js";
import { doctorProfileSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { doctors, users, documents } = await getCollections();
  const row = await doctors.findOne({ userId: auth.user.id });
  if (!row) return json({ doctor: null });
  const [resolved] = await resolveDoctorPhotos([row], { users, documents });
  return json({ doctor: doctorToClient(resolved) });
});

export const PUT = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, doctorProfileSchema);
  if (!parsed.ok) return parsed.response;

  const d = parsed.data;
  const hasCoords = typeof d.lat === "number" && typeof d.lng === "number";
  const now = new Date();
  const { doctors, documents } = await getCollections();

  const customPhoto = Boolean(d.customPhoto);
  let photoDataUrl = sanitizePhotoDataUrl(d.photoDataUrl);
  if (!customPhoto && !photoDataUrl) {
    const profileDoc = await documents.findOne({
      userId: auth.user.id,
      key: "healthos:profile",
    });
    photoDataUrl = sanitizePhotoDataUrl(profileDoc?.value?.photoDataUrl);
  }

  const updateFields = {
    fullName: d.fullName,
    specialty: d.specialty,
    qualifications: d.qualifications,
    licenseNumber: d.licenseNumber,
    experienceYears: d.experienceYears,
    bio: d.bio,
    languages: d.languages,
    consultationModes: d.consultationModes,
    feeBdt: d.feeBdt,
    chamberName: d.chamberName,
    chamberAddress: d.chamberAddress,
    area: d.area,
    phone: d.phone ? normalizePhone(d.phone) : "",
    lat: hasCoords ? d.lat : null,
    lng: hasCoords ? d.lng : null,
    slotDurationMin: d.slotDurationMin,
    weeklySchedule: d.weeklySchedule,
    photoDataUrl,
    customPhoto,
    acceptingBookings: d.acceptingBookings !== false,
    active: d.active !== false,
    updatedAt: now,
  };

  const updateOp = {
    $set: updateFields,
    $setOnInsert: {
      userId: auth.user.id,
      verificationStatus: "registered",
      createdAt: now,
    },
  };
  if (hasCoords) {
    updateOp.$set.location = { type: "Point", coordinates: [d.lng, d.lat] };
  } else {
    updateOp.$unset = { location: "" };
  }

  const res = await doctors.findOneAndUpdate(
    { userId: auth.user.id },
    updateOp,
    { upsert: true, returnDocument: "after" }
  );
  const doc = res?.value ?? res;
  return json({ doctor: doctorToClient(doc) });
});

export const DELETE = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { doctors } = await getCollections();
  await doctors.deleteOne({ userId: auth.user.id });
  return json({ ok: true });
});
