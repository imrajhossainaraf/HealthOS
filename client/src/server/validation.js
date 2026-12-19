import { z } from "zod";
import { NOAKHALI_HOSPITAL_IDS } from "../lib/noakhaliHospitals.js";

// Phone: optional empty string, or digits, spaces, +, -, parentheses; 7-20 chars.
const phoneField = z
  .union([
    z.literal(""),
    z.string().trim().regex(/^[+\d][\d\s().-]{6,19}$/u, "Enter a valid phone number"),
  ])
  .optional()
  .default("");

export const registerSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
  name: z.string().trim().max(80).optional().default(""),
  phone: phoneField,
});

export const loginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(200),
});

export const otpVerifySchema = z.object({
  email: z.string().email().max(254),
  code: z.string().trim().regex(/^\d{6}$/u, "Enter the 6-digit code"),
});

export const otpResendSchema = z.object({
  email: z.string().email().max(254),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email().max(254),
});

export const resetPasswordSchema = z.object({
  email: z.string().email().max(254),
  code: z.string().trim().regex(/^\d{6}$/u, "Enter the 6-digit code"),
  newPassword: z.string().min(8, "Password must be at least 8 characters").max(200),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().max(200).optional().default(""),
  newPassword: z.string().min(8, "Password must be at least 8 characters").max(200),
});

export const deleteAccountSchema = z.object({
  password: z.string().max(200).optional().default(""),
  confirmText: z.literal("DELETE", { message: "Type DELETE to confirm account deletion" }),
});

export const oauthExchangeSchema = z.object({
  code: z.string().trim().min(16).max(256),
});

export const cardPrivacySchema = z.object({
  enabled: z.boolean().optional(),
  showName: z.boolean().optional(),
  showPhoto: z.boolean().optional(),
  showPersonalInfo: z.boolean().optional(),
  showBloodGroup: z.boolean().optional(),
  showAllergies: z.boolean().optional(),
  showWarnings: z.boolean().optional(),
  showConditions: z.boolean().optional(),
  showMedications: z.boolean().optional(),
  showPrescriptions: z.boolean().optional(),
  showVitals: z.boolean().optional(),
  showMedHistory: z.boolean().optional(),
  showDocuments: z.boolean().optional(),
  showContacts: z.boolean().optional(),
  showGuardianPhone: z.boolean().optional(),
  notifyOnScan: z.boolean().optional(),
});

export const rotateTokensSchema = z.object({
  target: z.enum(["card", "panic", "both"]).default("both"),
});

export const panicConfirmSchema = z.object({
  confirm: z.literal(true, { message: "Explicit confirmation required" }),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  note: z.string().trim().max(200).optional().default(""),
});

// Document store: arbitrary JSON value, capped to keep one user from blowing up storage.
export const docSchema = z.object({
  value: z.any().refine((v) => JSON.stringify(v ?? null).length <= 256 * 1024, {
    message: "Document too large (max 256KB)",
  }),
});

export const donorSchema = z.object({
  name: z.string().trim().min(1).max(80),
  blood_group: z.enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]),
  area: z.string().trim().min(1).max(80),
  phone: z.string().trim().max(40).optional().default(""),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

export const donorAvailabilitySchema = z.object({
  available: z.boolean(),
});

export const waitlistSchema = z.object({
  email: z.string().email().max(254),
  organization: z.string().trim().min(2, "Enter organization name").max(120),
  orgType: z.enum(["clinic", "hospital", "campus", "workplace", "community", "other"]).default("clinic"),
});

export const vitalSchema = z
  .object({
    type: z.enum(["bp", "sugar", "temp", "spo2", "hr", "weight"]),
    systolic: z.number().min(40).max(280).optional(),
    diastolic: z.number().min(20).max(180).optional(),
    value: z.number().min(0).max(1500).optional(),
    unit: z.string().trim().max(20).optional().default(""),
    context: z.enum(["fasting", "post_meal", "resting", "active", "other"]).default("resting"),
    note: z.string().trim().max(240).optional().default(""),
    recordedAt: z.string().trim().max(40).optional(),
    memberId: z.string().trim().max(64).optional().default("self"),
  })
  .refine(
    (d) =>
      d.type === "bp"
        ? typeof d.systolic === "number" && typeof d.diastolic === "number"
        : typeof d.value === "number",
    { message: "Provide systolic & diastolic for BP, or a numeric value for other vitals" }
  );

export const doseLogSchema = z.object({
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/u, "Use YYYY-MM-DD format"),
  medicineKey: z.string().trim().min(1).max(200),
  medicineName: z.string().trim().min(1).max(120),
  dose: z.string().trim().max(80).optional().default(""),
  taken: z.boolean().default(true),
  memberId: z.string().trim().max(64).optional().default("self"),
});

export const safetyCheckSchema = z.object({
  medicines: z.array(z.string().trim().min(1).max(160)).min(1).max(40),
  allergies: z.union([z.string().max(1000), z.array(z.string().max(120)).max(30)]).optional().default(""),
  conditions: z.union([z.string().max(1000), z.array(z.string().max(120)).max(30)]).optional().default(""),
});

// Capped below Vercel's 4.5 MB serverless body limit (client compresses to JPEG <= ~400 KB).
export const rxScanSchema = z
  .object({
    imageDataUrl: z
      .string()
      .max(3_800_000, "Image too large (max ~2.8MB compressed)")
      .refine((v) => v.startsWith("data:image/"), { message: "Must be a data:image/* base64 URL" })
      .optional(),
    rawText: z.string().trim().max(8000).optional(),
  })
  .refine((d) => Boolean(d.imageDataUrl || (d.rawText && d.rawText.length >= 2)), {
    message: "Provide a prescription image or text to scan",
  });

export const mediLensSchema = z
  .object({
    mode: z.enum(["auto", "medicine_strip", "prescription", "lab_report"]).default("auto"),
    imageDataUrl: z
      .string()
      .max(3_800_000, "Image too large (max ~2.8MB compressed)")
      .refine((v) => v.startsWith("data:image/"), { message: "Must be a data:image/* base64 URL" })
      .optional(),
    rawText: z.string().trim().max(8000).optional(),
    lang: z.enum(["en", "bn"]).default("en"),
    allergies: z.union([z.string().max(1000), z.array(z.string().max(120)).max(30)]).optional().default(""),
    conditions: z.union([z.string().max(1000), z.array(z.string().max(120)).max(30)]).optional().default(""),
    currentMedicines: z.array(z.string().trim().min(1).max(160)).max(40).optional().default([]),
  })
  .refine((d) => Boolean(d.imageDataUrl || (d.rawText && d.rawText.length >= 2)), {
    message: "Capture a photo, upload an image, or enter text to analyze",
  });

export const doctorRecommendSchema = z
  .object({
    symptoms: z.string().trim().max(2000).optional().default(""),
    selectedChips: z.array(z.string().trim().min(1).max(60)).max(12).optional().default([]),
    duration: z.enum(["today", "few_days", "week_plus", "chronic"]).default("today"),
    severity: z.enum(["mild", "moderate", "severe"]).default("moderate"),
    age: z.number().int().min(0).max(120).nullable().optional(),
    gender: z.string().trim().max(30).optional().default(""),
    lang: z.enum(["en", "bn"]).default("en"),
    conditions: z.union([z.string().max(1000), z.array(z.string().max(120)).max(30)]).optional().default(""),
    allergies: z.union([z.string().max(1000), z.array(z.string().max(120)).max(30)]).optional().default(""),
    lat: z.number().min(-90).max(90).nullable().optional(),
    lng: z.number().min(-180).max(180).nullable().optional(),
  })
  .refine((d) => d.symptoms.length >= 2 || d.selectedChips.length > 0, {
    message: "Describe what you are facing or pick at least one symptom",
  });

export const summaryCreateSchema = z.object({
  profile: z.record(z.string(), z.any()),
  prescriptions: z.array(z.any()).max(40).optional().default([]),
  includeVitals: z.boolean().optional().default(true),
  memberName: z.string().trim().max(80).optional().default(""),
  memberId: z.string().trim().max(64).optional().default("self"),
});

export const careInviteSchema = z.object({
  relation: z.enum(["parent", "spouse", "child", "sibling", "caregiver", "other"]).default("caregiver"),
  role: z.enum(["viewer", "caregiver"]).default("caregiver"),
  label: z.string().trim().max(80).optional().default(""),
});

export const checkInSchema = z.object({
  status: z.enum(["ok", "need_help", "unwell"]).default("ok"),
  note: z.string().trim().max(240).optional().default(""),
});

export const bloodRequestSchema = z.object({
  patientName: z.string().trim().min(1, "Enter patient or case label").max(80),
  bloodGroup: z.enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]),
  unitsNeeded: z.number().int().min(1).max(10).default(1),
  hospitalName: z.string().trim().min(2, "Enter hospital name").max(120),
  area: z.string().trim().min(2, "Enter city or area").max(80),
  contactPhone: z.string().trim().min(6, "Enter valid contact phone").max(30),
  urgency: z.enum(["critical", "urgent", "scheduled"]).default("urgent"),
  notes: z.string().trim().max(500).optional().default(""),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

export const bloodRequestStatusSchema = z.object({
  status: z.enum(["open", "fulfilled", "cancelled"]),
});

export const bloodPledgeSchema = z.object({
  phone: phoneField,
  note: z.string().trim().max(240).optional().default(""),
});

export const aiChatSchema = z.object({
  copilot: z.enum(["assistant"]).default("assistant"),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "bot", "assistant"]),
        text: z.string().trim().min(1).max(2000),
      })
    )
    .min(1)
    .max(24),
  profile: z.record(z.string(), z.any()).optional(),
});

export const prescriptionEmailSchema = z.object({
  to: z.string().email().max(254).optional(),
  prescription: z.object({
    title: z.string().trim().max(120).optional().default(""),
    date: z.string().trim().max(40).optional().default(""),
    notes: z.string().trim().max(2000).optional().default(""),
    medicines: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(120),
          dose: z.string().trim().max(80).optional().default(""),
          when: z.string().trim().max(80).optional().default(""),
          meal: z.string().trim().max(40).optional().default(""),
          time: z.string().trim().max(20).optional().default(""),
        })
      )
      .max(50)
      .optional()
      .default([]),
  }),
});

export const sosActivateSchema = z.object({
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  accuracy: z.number().min(0).max(50_000).nullable().optional(),
  reason: z.string().trim().max(120).optional().default("Emergency"),
  area: z.string().trim().max(80).optional().default(""),
  radiusKm: z.number().min(1).max(50).optional().default(5),
  escalationDelaySec: z.number().int().min(0).max(300).optional(),
  socketId: z.string().trim().max(128).optional(),
});

export const sosLocationUpdateSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(50_000).nullable().optional(),
  heading: z.number().min(0).max(360).nullable().optional(),
  speed: z.number().min(0).max(500).nullable().optional(),
});

export const RESPONDER_STATUSES = ["en_route", "arrived", "assisting"];

export const sosRespondSchema = z.object({
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  accuracy: z.number().min(0).max(50_000).nullable().optional(),
  heading: z.number().min(0).max(360).nullable().optional(),
  speed: z.number().min(0).max(500).nullable().optional(),
  status: z.enum(["en_route", "arrived", "assisting"]).optional(),
});

export const sosResponderLocationSchema = z
  .object({
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    accuracy: z.number().min(0).max(50_000).nullable().optional(),
    heading: z.number().min(0).max(360).nullable().optional(),
    speed: z.number().min(0).max(500).nullable().optional(),
    status: z.enum(["en_route", "arrived", "assisting"]).optional(),
  })
  .refine(
    (d) =>
      (typeof d.lat === "number" && typeof d.lng === "number") ||
      typeof d.status === "string",
    { message: "Provide lat/lng coordinates or a responder status update" }
  );

export const medicalDocumentSchema = z.object({
  title: z.string().trim().min(1, "Enter document title").max(140),
  category: z
    .enum(["Lab Report", "Imaging", "Discharge Summary", "Vaccination", "Clinical Note", "Other"])
    .default("Lab Report"),
  date: z.string().trim().max(40).optional().default(""),
  provider: z.string().trim().max(120).optional().default(""),
  summary: z.string().trim().max(2000).optional().default(""),
  fileName: z.string().trim().max(160).optional().default(""),
  mimeType: z
    .enum(["", "image/jpeg", "image/png", "image/webp", "application/pdf"])
    .optional()
    .default(""),
  fileDataUrl: z
    .string()
    .max(2_800_000, "Attachment too large (max ~2MB)")
    .refine(
      (v) =>
        v === "" ||
        v.startsWith("data:image/jpeg;base64,") ||
        v.startsWith("data:image/png;base64,") ||
        v.startsWith("data:image/webp;base64,") ||
        v.startsWith("data:application/pdf;base64,"),
      { message: "Attachment must be JPEG, PNG, WebP, or PDF" }
    )
    .optional()
    .default(""),
  memberId: z.string().trim().max(64).optional().default("self"),
});

export const doctorAccessUpdateSchema = z
  .object({
    password: z.string().min(6, "Doctor access password must be at least 6 characters").max(120).optional(),
    enabled: z.boolean().optional(),
    revokeSessions: z.boolean().optional(),
  })
  .refine(
    (d) => d.password !== undefined || d.enabled !== undefined || d.revokeSessions === true,
    { message: "Provide password, enabled state, or revokeSessions" }
  );

export const doctorPortalAuthSchema = z.object({
  password: z.string().min(1, "Enter the patient's Doctor Access Password").max(120),
  doctorName: z.string().trim().min(2, "Enter your name").max(100),
  doctorRegNo: z.string().trim().max(60).optional().default(""),
  doctorClinic: z.string().trim().max(120).optional().default(""),
  doctorSpecialty: z.string().trim().max(80).optional().default(""),
});

const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export const doctorPrescriptionSchema = z.object({
  title: z.string().trim().min(1, "Enter diagnosis or visit title").max(140),
  diagnosis: z.string().trim().max(240).optional().default(""),
  date: z.string().trim().max(40).optional().default(""),
  followUpDate: z.string().trim().max(40).optional().default(""),
  notes: z.string().trim().max(2500).optional().default(""),
  addToHistory: z.boolean().optional().default(true),
  medicines: z
    .array(
      z.object({
        name: z.string().trim().min(1, "Medicine name required").max(120),
        dose: z.string().trim().max(80).optional().default(""),
        when: z.string().trim().max(80).optional().default(""),
        meal: z.string().trim().max(40).optional().default(""),
        duration: z.string().trim().max(40).optional().default(""),
        time: z.union([z.literal(""), z.string().regex(HHMM_RE)]).optional().default(""),
        times: z.array(z.string().regex(HHMM_RE)).max(6).optional().default([]),
      })
    )
    .min(1, "Add at least one medicine")
    .max(40),
});

export const timezoneSchema = z.object({
  timezone: z.string().trim().min(1).max(80),
});

export const notificationPatchSchema = z.object({
  id: z.string().trim().min(1).max(64).optional(),
  markAllRead: z.boolean().optional(),
});

export const volunteerPresenceSchema = z
  .object({
    online: z.boolean(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
  })
  .refine(
    (d) => !d.online || (typeof d.lat === "number" && typeof d.lng === "number"),
    { message: "Valid GPS coordinates (lat, lng) are required when going online" }
  );

export const DOCTOR_SPECIALTY_VALUES = [
  "General Physician",
  "Cardiologist",
  "Pediatrician",
  "Gynecologist",
  "Dermatologist",
  "Orthopedic",
  "Neurologist",
  "Psychiatrist",
  "ENT Specialist",
  "Ophthalmologist",
  "Dentist",
  "Endocrinologist",
  "Diabetologist",
  "Pulmonologist",
  "Gastroenterologist",
  "Other",
];

export const weeklyScheduleSlotSchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    startTime: z.string().regex(HHMM_RE, "Use HH:MM 24h format"),
    endTime: z.string().regex(HHMM_RE, "Use HH:MM 24h format"),
    mode: z.enum(["in_person", "online", "both"]).default("both"),
  })
  .refine((d) => d.endTime > d.startTime, {
    message: "End time must be after start time",
  });

export const doctorProfileSchema = z.object({
  fullName: z.string().trim().min(2, "Enter doctor's full name").max(80),
  specialty: z.enum(DOCTOR_SPECIALTY_VALUES),
  qualifications: z.string().trim().max(160).optional().default(""),
  licenseNumber: z.string().trim().max(60).optional().default(""),
  experienceYears: z.number().int().min(0).max(70).optional().default(0),
  bio: z.string().trim().max(800).optional().default(""),
  languages: z.array(z.string().trim().min(1).max(40)).max(6).optional().default(["English", "বাংলা"]),
  consultationModes: z
    .array(z.enum(["in_person", "online"]))
    .min(1, "Select at least one consultation mode")
    .max(2)
    .default(["in_person"]),
  feeBdt: z.number().min(0).max(50_000).optional().default(0),
  chamberName: z.string().trim().max(120).optional().default(""),
  chamberAddress: z.string().trim().max(240).optional().default(""),
  area: z.string().trim().min(1, "Enter city or neighborhood").max(80),
  phone: phoneField,
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  slotDurationMin: z
    .number()
    .int()
    .refine((v) => [15, 20, 30, 45, 60].includes(v), {
      message: "Slot duration must be 15, 20, 30, 45, or 60 minutes",
    })
    .optional()
    .default(30),
  weeklySchedule: z.array(weeklyScheduleSlotSchema).max(21).optional().default([]),
  photoDataUrl: z
    .string()
    .max(180_000, "Profile photo too large")
    .refine(
      (v) =>
        v === "" ||
        v.startsWith("data:image/jpeg;base64,") ||
        v.startsWith("data:image/png;base64,") ||
        v.startsWith("data:image/webp;base64,"),
      { message: "Photo must be a JPEG, PNG, or WebP image" }
    )
    .optional()
    .default(""),
  customPhoto: z.boolean().optional(),
  acceptingBookings: z.boolean().optional().default(true),
  active: z.boolean().optional().default(true),
});

export const appointmentCreateSchema = z.object({
  doctorId: z.string().trim().min(12).max(40),
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/u, "Use YYYY-MM-DD date format"),
  startTime: z.string().regex(HHMM_RE, "Use HH:MM 24h slot format"),
  mode: z.enum(["in_person", "online"]),
  memberId: z.string().trim().max(64).optional().default("self"),
  patientName: z.string().trim().min(1, "Patient name is required").max(80),
  patientRelation: z.string().trim().max(40).optional().default("Self"),
  patientPhone: phoneField,
  reason: z.string().trim().max(400).optional().default(""),
  summaryToken: z.string().trim().max(120).optional().default(""),
});

export const appointmentPatchSchema = z
  .object({
    status: z.enum(["confirmed", "completed", "cancelled"]).optional(),
    doctorNotes: z.string().trim().max(800).optional(),
    meetingLink: z.string().trim().max(300).optional(),
    cancelReason: z.string().trim().max(240).optional(),
  })
  .refine(
    (d) =>
      d.status !== undefined ||
      d.doctorNotes !== undefined ||
      d.meetingLink !== undefined ||
      d.cancelReason !== undefined,
    { message: "Provide status, doctorNotes, meetingLink, or cancelReason" }
  );

export const hospitalBedReportSchema = z.object({
  hospitalId: z.enum(NOAKHALI_HOSPITAL_IDS),
  status: z.enum(["available", "limited", "full", "unknown"]),
  generalAvailable: z.coerce.number().int().min(0).max(1000).nullable().optional(),
  cabinAvailable: z.coerce.number().int().min(0).max(500).nullable().optional(),
  icuAvailable: z.coerce.number().int().min(0).max(200).nullable().optional(),
  note: z.string().trim().max(240).optional().default(""),
  reporterRole: z.enum(["hospital_staff", "patient_family", "volunteer"]).default("patient_family"),
});
