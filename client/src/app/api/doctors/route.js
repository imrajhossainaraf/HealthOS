import { requireAuth } from "@/server/auth.js";
import { getCollections } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { normalizePhone } from "@/server/phone.js";
import { checkRateLimit } from "@/server/ratelimit.js";
import { sanitizePhotoDataUrl } from "@/server/photo.js";
import { doctorToClient, resolveDoctorPhotos } from "@/server/services/appointments.js";
import { doctorProfileSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export const GET = withHandler(async (request) => {
  const rl = await checkRateLimit(request, "api");
  if (!rl.ok) return rl.response;

  const sp = request.nextUrl.searchParams;
  const q = String(sp.get("q") || "").trim().slice(0, 80);
  const specialty = String(sp.get("specialty") || "").trim();
  const mode = String(sp.get("mode") || "").trim();
  const area = String(sp.get("area") || "").trim().slice(0, 80);

  const rawLat = sp.get("lat");
  const rawLng = sp.get("lng");
  const originLat = rawLat !== null ? Number(rawLat) : null;
  const originLng = rawLng !== null ? Number(rawLng) : null;
  const hasOrigin =
    Number.isFinite(originLat) &&
    Number.isFinite(originLng) &&
    originLat >= -90 &&
    originLat <= 90 &&
    originLng >= -180 &&
    originLng <= 180;

  const query = { active: { $ne: false } };
  if (specialty && specialty !== "All") {
    query.specialty = specialty;
  }
  if (mode === "in_person" || mode === "online") {
    query.consultationModes = mode;
  }
  if (area) {
    query.area = new RegExp(escapeRegex(area), "i");
  }
  if (q) {
    const rx = new RegExp(escapeRegex(q), "i");
    query.$or = [
      { fullName: rx },
      { specialty: rx },
      { qualifications: rx },
      { chamberName: rx },
      { area: rx },
      { bio: rx },
    ];
  }

  const { doctors, users, documents } = await getCollections();
  const rawRows = await doctors.find(query).sort({ createdAt: -1 }).limit(100).toArray();
  const rows = await resolveDoctorPhotos(rawRows, { users, documents });
  const list = rows.map((d) =>
    doctorToClient(d, hasOrigin ? originLat : null, hasOrigin ? originLng : null)
  );

  if (hasOrigin) {
    list.sort((a, b) => {
      if (a.distanceKm !== null && b.distanceKm !== null) return a.distanceKm - b.distanceKm;
      if (a.distanceKm !== null) return -1;
      if (b.distanceKm !== null) return 1;
      return 0;
    });
  }

  return json({ doctors: list });
});

export const POST = withHandler(async (request) => {
  const rl = await checkRateLimit(request, "api");
  if (!rl.ok) return rl.response;

  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, doctorProfileSchema);
  if (!parsed.ok) return parsed.response;

  const { doctors, documents } = await getCollections();
  const existing = await doctors.findOne({ userId: auth.user.id });
  if (existing) {
    return json(
      { error: "Doctor profile already exists for this account. Use PUT /api/doctors/me to update it." },
      { status: 409 }
    );
  }

  const d = parsed.data;
  const customPhoto = Boolean(d.customPhoto);
  let photoDataUrl = sanitizePhotoDataUrl(d.photoDataUrl);
  if (!photoDataUrl && !customPhoto) {
    const profileDoc = await documents.findOne({
      userId: auth.user.id,
      key: "healthos:profile",
    });
    photoDataUrl = sanitizePhotoDataUrl(profileDoc?.value?.photoDataUrl);
  }
  const hasCoords = typeof d.lat === "number" && typeof d.lng === "number";
  const now = new Date();
  const doc = {
    userId: auth.user.id,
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
    ...(hasCoords ? { location: { type: "Point", coordinates: [d.lng, d.lat] } } : {}),
    slotDurationMin: d.slotDurationMin,
    weeklySchedule: d.weeklySchedule,
    photoDataUrl,
    customPhoto,
    verificationStatus: "registered",
    acceptingBookings: d.acceptingBookings !== false,
    active: d.active !== false,
    createdAt: now,
    updatedAt: now,
  };

  const result = await doctors.insertOne(doc);
  return json({ doctor: doctorToClient({ ...doc, _id: result.insertedId }) }, { status: 201 });
});
