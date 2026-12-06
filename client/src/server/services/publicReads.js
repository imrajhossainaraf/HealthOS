import "server-only";
// Shared read services used by both App Router Route Handlers and Server Component
// SSR pages (eliminates internal HTTP self-fetches on public shareable pages).
import { createHash } from "node:crypto";
import { DEFAULT_CARD_PRIVACY, getCollections, toObjectId } from "../db.js";
import { createNotification } from "../notifications.js";
import { emitToUser } from "../realtime.js";
import { sendPushToUser } from "../push.js";
import { bloodRequestToClient } from "./blood.js";
import { vitalToClient } from "./vitals.js";

const PROFILE_KEY = "healthos:profile";
const CONTACTS_KEY = "healthos:emergencyContacts";
const PRESCRIPTIONS_KEY = "healthos:prescriptions";
const MED_HISTORY_KEY = "healthos:medHistory";

export function hashIp(ip) {
  if (!ip) return "";
  return createHash("sha256").update(String(ip)).digest("hex").slice(0, 16);
}

function calcAge(dob) {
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
  const val = Math.round((w / (h / 100) ** 2) * 10) / 10;
  let category = "Normal";
  if (val < 18.5) category = "Underweight";
  else if (val >= 30) category = "Obese";
  else if (val >= 25) category = "Overweight";
  return { value: val, category };
}

function sanitizePhoto(raw) {
  if (typeof raw !== "string" || raw.length > 180_000) return "";
  if (
    raw.startsWith("data:image/jpeg;base64,") ||
    raw.startsWith("data:image/png;base64,") ||
    raw.startsWith("data:image/webp;base64,")
  ) {
    return raw;
  }
  return "";
}

/**
 * Assemble the comprehensive digital medical identity for a user's QR Health Card
 * (or unlocked Doctor Portal when `bypassPrivacy: true`).
 * Sensitive government IDs (`nid`, `guardianNid`), exact street `address`, and private
 * account credentials are ALWAYS excluded.
 */
export async function buildPublicEmergencyCard(user, { bypassPrivacy = false } = {}) {
  const userId = user._id.toString();
  const privacy = { ...DEFAULT_CARD_PRIVACY, ...(user.cardPrivacy || {}) };
  const allow = (key) => bypassPrivacy || Boolean(privacy[key]);

  const { documents, vitals, medicalDocuments } = await getCollections();
  const [profileDoc, contactsDoc, rxDoc, historyDoc, vitalRows, medDocRows] = await Promise.all([
    documents.findOne({ userId, key: PROFILE_KEY }),
    documents.findOne({ userId, key: CONTACTS_KEY }),
    documents.findOne({ userId, key: PRESCRIPTIONS_KEY }),
    documents.findOne({ userId, key: MED_HISTORY_KEY }),
    vitals.find({ userId }).sort({ recordedAt: -1 }).limit(20).toArray(),
    medicalDocuments
      .find({ userId }, { projection: { fileDataUrl: 0 } })
      .sort({ createdAt: -1 })
      .limit(25)
      .toArray(),
  ]);

  const p = profileDoc?.value || {};
  const list = Array.isArray(contactsDoc?.value) ? contactsDoc.value : [];
  const rawRx = Array.isArray(rxDoc?.value) ? rxDoc.value : [];
  const rawHistory = Array.isArray(historyDoc?.value) ? historyDoc.value : [];

  const formattedVitals = allow("showVitals") ? vitalRows.map(vitalToClient) : [];
  const latestVitals = {};
  for (const v of formattedVitals) {
    if (!latestVitals[v.type]) latestVitals[v.type] = v;
  }

  const prescriptions = allow("showPrescriptions")
    ? rawRx.slice(0, 30).map((rx) => ({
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
      }))
    : [];

  const medHistory = allow("showMedHistory")
    ? rawHistory.slice(0, 30).map((h) => ({
        id: h.id || "",
        date: h.date || "",
        problems: h.problems || "",
        solutions: h.solutions || "",
        doctor: h.doctor || "",
        createdAt: h.createdAt || null,
      }))
    : [];

  const docs = allow("showDocuments")
    ? medDocRows.map((d) => ({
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
      }))
    : [];

  const age = allow("showPersonalInfo") ? calcAge(p.dob) : null;
  const bmi = allow("showPersonalInfo") ? calcBmi(p.heightCm, p.weightKg) : null;

  return {
    name: allow("showName") ? p.name || user.name || "" : "HealthORE Member",
    photoDataUrl: allow("showPhoto") ? sanitizePhoto(p.photoDataUrl) : "",
    age,
    gender: allow("showPersonalInfo") ? p.gender || "" : "",
    phone: allow("showPersonalInfo") ? p.phone || user.phone || "" : "",
    heightCm: allow("showPersonalInfo") ? p.heightCm || "" : "",
    weightKg: allow("showPersonalInfo") ? p.weightKg || "" : "",
    bmi,
    bloodGroup: allow("showBloodGroup") ? p.bloodGroup || "" : "",
    area: p.area || p.city || "",
    allergies: allow("showAllergies") && Array.isArray(p.allergies) ? p.allergies : [],
    criticalWarnings:
      allow("showWarnings") && Array.isArray(p.criticalWarnings) ? p.criticalWarnings : [],
    conditions: allow("showConditions") && Array.isArray(p.conditions) ? p.conditions : [],
    medications: allow("showMedications") && Array.isArray(p.medications) ? p.medications : [],
    vaccinations: allow("showMedHistory") && Array.isArray(p.vaccinations) ? p.vaccinations : [],
    familyHistory: allow("showMedHistory") ? p.familyHistory || "" : "",
    prescriptions,
    medHistory,
    vitals: formattedVitals,
    latestVitals,
    medicalDocuments: docs,
    guardian:
      allow("showGuardianPhone") && (p.guardianName || p.guardianPhone)
        ? {
            name: p.guardianName || "",
            phone: p.guardianPhone || "",
          }
        : null,
    contacts: allow("showContacts")
      ? list.map((c) => ({
          name: c.name || "",
          relation: c.relation || "",
          phone: c.phone || "",
        }))
      : [],
    hasDoctorPortal: Boolean(
      user.doctorAccessPasswordHash && user.doctorPortalEnabled !== false
    ),
    updatedAt: p.updatedAt || null,
  };
}

/** Lookup public emergency card by opaque revocable token. */
export async function getPublicCardByToken(rawToken) {
  const token = String(rawToken || "").trim();
  if (!token || token.length < 16) {
    return { ok: false, status: 404, error: "Card not found" };
  }
  const { users } = await getCollections();
  const user = await users.findOne({ publicCardToken: token });
  if (!user) return { ok: false, status: 404, error: "Card not found" };

  const privacy = { ...DEFAULT_CARD_PRIVACY, ...(user.cardPrivacy || {}) };
  if (!privacy.enabled) {
    return { ok: false, status: 404, error: "Public card is disabled by owner" };
  }

  const card = await buildPublicEmergencyCard(user);
  return {
    ok: true,
    status: 200,
    card,
    userId: user._id.toString(),
    notifyOnScan: privacy.notifyOnScan !== false,
  };
}

/** Persist QR scan audit log and notify card owner (call inside Next.js `after()`). */
export async function recordCardScanAndNotify(userId, ip, notifyOnScan = true) {
  try {
    const { auditLogs } = await getCollections();
    await auditLogs.insertOne({
      type: "card_scan",
      userId,
      ipHash: hashIp(ip),
      createdAt: new Date(),
    });
  } catch {
    /* best-effort audit */
  }

  if (notifyOnScan) {
    await Promise.all([
      emitToUser(userId, "card:scanned", { scannedAt: new Date().toISOString() }),
      createNotification(userId, {
        category: "security",
        title: "Health ID QR Scanned",
        body: "Someone just viewed your public digital medical identity card.",
        url: "/profile",
        urgent: false,
      }),
      sendPushToUser(userId, {
        title: "Health ID Scanned",
        body: "Your public emergency Health ID QR card was just viewed.",
        url: "/profile",
        tag: `card-scan-${userId}`,
        urgent: false,
      }).catch(() => {}),
    ]);
  }
}

/** Public read-only 24h doctor summary snapshot. */
export async function getDoctorSummaryByToken(rawToken) {
  const token = String(rawToken || "").trim();
  if (!token || token.length < 16) {
    return { ok: false, status: 404, error: "Summary not found or expired" };
  }
  const { doctorSummaries } = await getCollections();
  const doc = await doctorSummaries.findOne({
    token,
    expiresAt: { $gt: new Date() },
  });
  if (!doc) {
    return { ok: false, status: 404, error: "Summary not found or expired" };
  }

  return {
    ok: true,
    status: 200,
    summary: {
      memberName: doc.memberName,
      profile: doc.profile,
      prescriptions: doc.prescriptions || [],
      vitals: doc.vitals || [],
      createdAt:
        doc.createdAt instanceof Date ? doc.createdAt.toISOString() : doc.createdAt,
      expiresAt:
        doc.expiresAt instanceof Date ? doc.expiresAt.toISOString() : doc.expiresAt,
    },
  };
}

/** Public shareable urgent blood request card. */
export async function getPublicBloodRequestById(rawId, viewerId = null) {
  const _id = toObjectId(rawId);
  if (!_id) return { ok: false, status: 404, error: "Blood request not found" };
  const { bloodRequests } = await getCollections();
  const row = await bloodRequests.findOne({ _id });
  if (!row) return { ok: false, status: 404, error: "Blood request not found" };
  return { ok: true, status: 200, request: bloodRequestToClient(row, viewerId) };
}

/** Public preview of a Care Circle invite token. */
export async function getCareInviteByToken(rawToken) {
  const token = String(rawToken || "").trim();
  if (!token || token.length < 16) {
    return { ok: false, status: 404, error: "Invite not found or expired" };
  }
  const { careInvites } = await getCollections();
  const inv = await careInvites.findOne({
    token,
    expiresAt: { $gt: new Date() },
  });
  if (!inv) {
    return { ok: false, status: 404, error: "Invite not found or expired" };
  }
  return {
    ok: true,
    status: 200,
    invite: {
      inviterName: inv.inviterName || "Family Member",
      relation: inv.relation,
      role: inv.role,
      label: inv.label || "",
      accepted: Boolean(inv.acceptedAt),
      expiresAt:
        inv.expiresAt instanceof Date ? inv.expiresAt.toISOString() : inv.expiresAt,
    },
  };
}

/** Validate a panic link token without firing any alerts (crawler-safe). */
export async function getPanicPreviewByToken(rawToken) {
  const token = String(rawToken || "").trim();
  if (!token || token.length < 16) {
    return { ok: false, status: 404, error: "Invalid panic link" };
  }
  const { users, documents } = await getCollections();
  const owner = await users.findOne(
    { panicToken: token, verified: true },
    { projection: { _id: 1, name: 1 } }
  );
  if (!owner) {
    return { ok: false, status: 404, error: "Panic link not found or expired" };
  }
  const profileDoc = await documents.findOne({
    userId: owner._id.toString(),
    key: PROFILE_KEY,
  });
  const displayName = profileDoc?.value?.name || owner.name || "this HealthOS member";
  return { ok: true, status: 200, valid: true, displayName };
}
