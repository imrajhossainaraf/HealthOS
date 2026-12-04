import "server-only";
// Shared read services used by both App Router Route Handlers and Server Component
// SSR pages (eliminates internal HTTP self-fetches on public shareable pages).
import { createHash } from "node:crypto";
import { DEFAULT_CARD_PRIVACY, getCollections, toObjectId } from "../db.js";
import { emitToUser } from "../realtime.js";
import { sendPushToUser } from "../push.js";
import { bloodRequestToClient } from "./blood.js";

const PROFILE_KEY = "healthos:profile";
const CONTACTS_KEY = "healthos:emergencyContacts";

export function hashIp(ip) {
  if (!ip) return "";
  return createHash("sha256").update(String(ip)).digest("hex").slice(0, 16);
}

/** Assemble the privacy-filtered public emergency card for a user document. */
async function buildPublicEmergencyCard(user) {
  const userId = user._id.toString();
  const privacy = { ...DEFAULT_CARD_PRIVACY, ...(user.cardPrivacy || {}) };
  const { documents } = await getCollections();
  const [profileDoc, contactsDoc] = await Promise.all([
    documents.findOne({ userId, key: PROFILE_KEY }),
    documents.findOne({ userId, key: CONTACTS_KEY }),
  ]);
  const p = profileDoc?.value || {};
  const list = Array.isArray(contactsDoc?.value) ? contactsDoc.value : [];

  return {
    name: privacy.showName ? p.name || user.name || "" : "HealthOS Member",
    bloodGroup: privacy.showBloodGroup ? p.bloodGroup || "" : "",
    area: p.area || p.city || "",
    allergies: privacy.showAllergies && Array.isArray(p.allergies) ? p.allergies : [],
    conditions: privacy.showConditions && Array.isArray(p.conditions) ? p.conditions : [],
    medications: privacy.showMedications && Array.isArray(p.medications) ? p.medications : [],
    guardian:
      privacy.showGuardianPhone && (p.guardianName || p.guardianPhone)
        ? {
            name: p.guardianName || "",
            phone: p.guardianPhone || "",
          }
        : null,
    contacts: privacy.showContacts
      ? list.map((c) => ({
          name: c.name || "",
          relation: c.relation || "",
          phone: c.phone || "",
        }))
      : [],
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
      sendPushToUser(userId, {
        title: "Health ID Scanned",
        body: "Your public emergency Health ID QR card was just viewed.",
        url: "/profile",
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
