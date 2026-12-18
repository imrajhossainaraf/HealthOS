// Pure domain helpers for Doctor Directory & Appointment Slot Scheduling.
import {
  DEFAULT_WEEKLY_SCHEDULE,
  DOCTOR_SPECIALTIES,
} from "../../lib/doctorSpecialties.js";
import { toObjectId } from "../db.js";
import { sanitizePhotoDataUrl } from "../photo.js";
import { haversineKm } from "../places.js";

export { DEFAULT_WEEKLY_SCHEDULE, DOCTOR_SPECIALTIES };

function hhmmToMin(hhmm) {
  const m = String(hhmm || "").match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function minToHhmm(totalMin) {
  const h = String(Math.floor(totalMin / 60)).padStart(2, "0");
  const m = String(totalMin % 60).padStart(2, "0");
  return `${h}:${m}`;
}

function getZonedNowDateAndMin(now = new Date(), timeZone = "Asia/Dhaka") {
  try {
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    const map = {};
    for (const p of fmt.formatToParts(now)) {
      if (p.type !== "literal") map[p.type] = p.value;
    }
    const hour = map.hour === "24" ? 0 : Number(map.hour);
    return {
      dateKey: `${map.year}-${map.month}-${map.day}`,
      minutes: hour * 60 + Number(map.minute),
    };
  } catch {
    return {
      dateKey: now.toISOString().slice(0, 10),
      minutes: now.getUTCHours() * 60 + now.getUTCMinutes(),
    };
  }
}

export function getTodayDateKey(now = new Date(), timeZone = "Asia/Dhaka") {
  return getZonedNowDateAndMin(now, timeZone).dateKey;
}

/**
 * Compute bookable time slots for `doctorDoc` on a given `dateKey` ("YYYY-MM-DD").
 */
export function generateSlotsForDate(
  doctorDoc,
  dateKey,
  bookedStartTimes = new Set(),
  { now = new Date(), timeZone = "Asia/Dhaka" } = {}
) {
  const m = String(dateKey || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return [];

  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const utcDate = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  if (Number.isNaN(utcDate.getTime())) return [];

  const dayOfWeek = utcDate.getUTCDay(); // 0=Sun..6=Sat
  const duration = [15, 20, 30, 45, 60].includes(Number(doctorDoc?.slotDurationMin))
    ? Number(doctorDoc.slotDurationMin)
    : 30;

  const schedule = Array.isArray(doctorDoc?.weeklySchedule)
    ? doctorDoc.weeklySchedule
    : [];
  const windows = schedule.filter((w) => Number(w?.dayOfWeek) === dayOfWeek);
  if (windows.length === 0) return [];

  const bookedSet =
    bookedStartTimes instanceof Set
      ? bookedStartTimes
      : new Set(Array.isArray(bookedStartTimes) ? bookedStartTimes : []);

  const nowInfo = getZonedNowDateAndMin(now, timeZone);
  const isPastDay = dateKey < nowInfo.dateKey;
  const isToday = dateKey === nowInfo.dateKey;

  const byStart = new Map();
  for (const w of windows) {
    const startMin = hhmmToMin(w.startTime);
    const endMin = hhmmToMin(w.endTime);
    if (startMin === null || endMin === null || endMin <= startMin) continue;

    for (let t = startMin; t + duration <= endMin; t += duration) {
      const startTime = minToHhmm(t);
      const endTime = minToHhmm(t + duration);
      const isBooked = bookedSet.has(startTime);
      const isPast = isPastDay || (isToday && t <= nowInfo.minutes + 5);
      const mode = w.mode || "both";
      if (!byStart.has(startTime)) {
        byStart.set(startTime, {
          startTime,
          endTime,
          mode,
          booked: isBooked,
          past: isPast,
          available: !isBooked && !isPast,
        });
      }
    }
  }

  return [...byStart.values()].sort((a, b) => a.startTime.localeCompare(b.startTime));
}

export function doctorToClient(doc, originLat = null, originLng = null) {
  if (!doc) return null;
  const lat = typeof doc.lat === "number" ? doc.lat : null;
  const lng = typeof doc.lng === "number" ? doc.lng : null;
  const distanceKm =
    typeof originLat === "number" &&
    typeof originLng === "number" &&
    lat !== null &&
    lng !== null
      ? Math.round(haversineKm(originLat, originLng, lat, lng) * 100) / 100
      : null;

  return {
    id: doc._id?.toString(),
    userId: doc.userId,
    fullName: doc.fullName || "",
    specialty: doc.specialty || "General Physician",
    qualifications: doc.qualifications || "",
    licenseNumber: doc.licenseNumber || "",
    experienceYears: Number(doc.experienceYears) || 0,
    bio: doc.bio || "",
    languages: Array.isArray(doc.languages) ? doc.languages : ["English", "বাংলা"],
    consultationModes: Array.isArray(doc.consultationModes)
      ? doc.consultationModes
      : ["in_person"],
    feeBdt: Number(doc.feeBdt) || 0,
    chamberName: doc.chamberName || "",
    chamberAddress: doc.chamberAddress || "",
    area: doc.area || "",
    phone: doc.phone || "",
    lat,
    lng,
    distanceKm,
    slotDurationMin: Number(doc.slotDurationMin) || 30,
    weeklySchedule: Array.isArray(doc.weeklySchedule) ? doc.weeklySchedule : [],
    photoDataUrl: sanitizePhotoDataUrl(doc.photoDataUrl),
    customPhoto: Boolean(doc.customPhoto),
    verificationStatus: doc.verificationStatus || "registered",
    acceptingBookings: doc.acceptingBookings !== false,
    active: doc.active !== false,
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : doc.createdAt,
    updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : doc.updatedAt,
  };
}

/**
 * Resolve fallback `photoDataUrl` from each doctor's Health Card profile or user doc
 * whenever `doctor.photoDataUrl` is unset (and not explicitly overridden).
 */
export async function resolveDoctorPhotos(doctorRows, { users, documents } = {}) {
  if (!Array.isArray(doctorRows) || doctorRows.length === 0) return [];
  const missingUserIds = [
    ...new Set(
      doctorRows
        .filter((d) => d && !sanitizePhotoDataUrl(d.photoDataUrl) && !d.customPhoto && d.userId)
        .map((d) => String(d.userId))
    ),
  ];

  if (missingUserIds.length === 0 || (!users && !documents)) {
    return doctorRows;
  }

  const photoByUserId = new Map();
  const oids = missingUserIds.map(toObjectId).filter(Boolean);
  const [userRows, profileDocs] = await Promise.all([
    users && oids.length > 0
      ? users.find({ _id: { $in: oids } }, { projection: { photoDataUrl: 1 } }).toArray()
      : [],
    documents
      ? documents.find({ userId: { $in: missingUserIds }, key: "healthos:profile" }).toArray()
      : [],
  ]);

  for (const u of userRows) {
    const p = sanitizePhotoDataUrl(u?.photoDataUrl);
    if (p) photoByUserId.set(u._id.toString(), p);
  }
  for (const doc of profileDocs) {
    const uid = doc?.userId;
    if (!uid || photoByUserId.has(uid)) continue;
    const p = sanitizePhotoDataUrl(doc?.value?.photoDataUrl);
    if (p) photoByUserId.set(uid, p);
  }

  return doctorRows.map((d) => {
    if (!d || sanitizePhotoDataUrl(d.photoDataUrl) || d.customPhoto) return d;
    const fallback = photoByUserId.get(String(d.userId || ""));
    return fallback ? { ...d, photoDataUrl: fallback } : d;
  });
}

export function appointmentToClient(doc) {
  if (!doc) return null;
  return {
    id: doc._id?.toString(),
    doctorId: doc.doctorId,
    doctorUserId: doc.doctorUserId,
    doctorName: doc.doctorName || "",
    doctorSpecialty: doc.doctorSpecialty || "",
    doctorPhotoDataUrl: sanitizePhotoDataUrl(doc.doctorPhotoDataUrl),
    chamberName: doc.chamberName || "",
    chamberAddress: doc.chamberAddress || "",
    area: doc.area || "",
    feeBdt: Number(doc.feeBdt) || 0,
    patientUserId: doc.patientUserId,
    memberId: doc.memberId || "self",
    patientName: doc.patientName || "",
    patientRelation: doc.patientRelation || "Self",
    patientPhone: doc.patientPhone || "",
    dateKey: doc.dateKey,
    startTime: doc.startTime,
    endTime: doc.endTime || "",
    mode: doc.mode || "in_person",
    reason: doc.reason || "",
    summaryToken: doc.summaryToken || "",
    status: doc.status || "pending",
    doctorNotes: doc.doctorNotes || "",
    meetingLink: doc.meetingLink || "",
    cancelReason: doc.cancelReason || "",
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : doc.createdAt,
    updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : doc.updatedAt,
  };
}
