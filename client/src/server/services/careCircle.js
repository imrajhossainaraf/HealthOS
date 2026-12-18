import { sanitizePhotoDataUrl } from "../photo.js";

const DEFAULT_PEER_CARD_PRIVACY = {
  enabled: true,
  showName: true,
  showPhoto: true,
  showPersonalInfo: true,
  showBloodGroup: true,
  showAllergies: true,
  showWarnings: true,
  showConditions: true,
  showMedications: true,
  showPrescriptions: true,
  showVitals: true,
  showMedHistory: true,
  showDocuments: true,
  showContacts: true,
  showGuardianPhone: true,
  notifyOnScan: true,
};

function calcAgeYears(dob) {
  if (!dob) return null;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  const years = Math.floor((Date.now() - d.getTime()) / (365.25 * 24 * 3600 * 1000));
  return years >= 0 && years <= 130 ? years : null;
}

function calcBmi(heightCm, weightKg) {
  const h = parseFloat(heightCm);
  const w = parseFloat(weightKg);
  if (!h || !w || h <= 0 || w <= 0) return null;
  const value = Math.round((w / (h / 100) ** 2) * 10) / 10;
  let category = "Normal";
  if (value < 18.5) category = "Underweight";
  else if (value >= 30) category = "Obese";
  else if (value >= 25) category = "Overweight";
  return { value, category };
}

function toCleanArray(val, max = 30) {
  const list = Array.isArray(val)
    ? val
    : typeof val === "string"
    ? val.split(",")
    : [];
  return list
    .map((s) => String(s || "").trim())
    .filter(Boolean)
    .slice(0, max);
}

/**
 * Assemble a Care Circle peer's health profile strictly excluding private vault secrets
 * (`nid`, `guardianNid`, `address`, `dob`, `guardianEmail`, credentials, panicToken).
 */
export function sanitizeCarePeerProfile({
  userDoc = null,
  profileDocValue = {},
  contactsValue = [],
} = {}) {
  const p = profileDocValue && typeof profileDocValue === "object" ? profileDocValue : {};
  const list = Array.isArray(contactsValue) ? contactsValue : [];
  const cardPrivacy = {
    ...DEFAULT_PEER_CARD_PRIVACY,
    ...(userDoc?.cardPrivacy && typeof userDoc.cardPrivacy === "object"
      ? userDoc.cardPrivacy
      : {}),
  };

  const fallbackName =
    userDoc?.name ||
    (userDoc?.email ? String(userDoc.email).split("@")[0] : "") ||
    "Family Member";

  const vaccinations = Array.isArray(p.vaccinations)
    ? p.vaccinations
        .slice(0, 30)
        .map((v) =>
          v && typeof v === "object"
            ? {
                name: String(v.name || "").trim(),
                date: String(v.date || "").trim(),
                dueDate: String(v.dueDate || "").trim(),
              }
            : { name: String(v || "").trim(), date: "", dueDate: "" }
        )
        .filter((v) => v.name)
    : [];

  return {
    name: String(p.name || fallbackName).trim().slice(0, 80),
    photoDataUrl:
      sanitizePhotoDataUrl(p.photoDataUrl) || sanitizePhotoDataUrl(userDoc?.photoDataUrl),
    age: calcAgeYears(p.dob),
    gender: String(p.gender || "").trim().slice(0, 20),
    bloodGroup: String(p.bloodGroup || "").trim().slice(0, 10),
    phone: String(p.phone || userDoc?.phone || "").trim().slice(0, 32),
    area: String(p.area || p.city || "").trim().slice(0, 80),
    heightCm: p.heightCm ? String(p.heightCm).slice(0, 12) : "",
    weightKg: p.weightKg ? String(p.weightKg).slice(0, 12) : "",
    bmi: calcBmi(p.heightCm, p.weightKg),
    allergies: toCleanArray(p.allergies),
    criticalWarnings: toCleanArray(p.criticalWarnings),
    conditions: toCleanArray(p.conditions),
    medications: toCleanArray(p.medications),
    vaccinations,
    familyHistory: String(p.familyHistory || "").trim().slice(0, 600),
    emergencyNotes: String(p.emergencyNotes || "").trim().slice(0, 600),
    guardian:
      p.guardianName || p.guardianPhone
        ? {
            name: String(p.guardianName || "").trim().slice(0, 60),
            phone: String(p.guardianPhone || "").trim().slice(0, 32),
          }
        : null,
    contacts: list
      .slice(0, 12)
      .map((c) => ({
        name: String(c?.name || "").trim().slice(0, 60),
        relation: String(c?.relation || "").trim().slice(0, 40),
        phone: String(c?.phone || "").trim().slice(0, 32),
      }))
      .filter((c) => c.name || c.phone),
    lastCheckIn: userDoc?.lastCheckIn || null,
    publicCardToken: cardPrivacy.enabled !== false ? userDoc?.publicCardToken || null : null,
    cardPrivacy,
  };
}
