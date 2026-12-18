import { mongoMemberFilter, normalizeMemberId } from "@/lib/memberScope.js";
import { requireAuth } from "@/server/auth.js";
import { getCollections, newRandomToken } from "@/server/db.js";
import { getUserEntitlements } from "@/server/entitlements.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { sanitizePhotoDataUrl } from "@/server/photo.js";
import { summaryCreateSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function flatText(v, max = 400) {
  if (Array.isArray(v)) return v.map((s) => String(s || "").trim()).filter(Boolean).join(", ").slice(0, max);
  return String(v || "").slice(0, max);
}

function sanitizeProfile(profile = {}, fallbackName = "") {
  return {
    name: String(profile.name || fallbackName || "Patient").slice(0, 80),
    photoDataUrl: sanitizePhotoDataUrl(profile.photoDataUrl),
    dob: String(profile.dob || "").slice(0, 20),
    gender: String(profile.gender || "").slice(0, 20),
    bloodGroup: String(profile.bloodGroup || "").slice(0, 10),
    heightCm: profile.heightCm || "",
    weightKg: profile.weightKg || "",
    allergies: flatText(profile.allergies, 400),
    conditions: flatText(profile.conditions, 400),
    medications: flatText(profile.medications, 400),
    vaccinations: flatText(profile.vaccinations, 400),
    emergencyContacts: Array.isArray(profile.emergencyContacts)
      ? profile.emergencyContacts.slice(0, 5).map((c) => ({
          name: String(c?.name || "").slice(0, 60),
          relation: String(c?.relation || "").slice(0, 40),
          phone: String(c?.phone || "").slice(0, 30),
        }))
      : [],
  };
}

export const POST = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, summaryCreateSchema);
  if (!parsed.ok) return parsed.response;

  const { profile, prescriptions, includeVitals, memberName } = parsed.data;
  const memberId = normalizeMemberId(parsed.data.memberId);
  const entitlements = getUserEntitlements(auth.userDoc);
  const ttlHours = entitlements.summaryTtlHours || 24;
  const token = newRandomToken();
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + ttlHours * 3600_000);

  const { vitals, doctorSummaries } = await getCollections();
  let recentVitals = [];
  if (includeVitals) {
    const rows = await vitals
      .find({ userId: auth.user.id, ...mongoMemberFilter(memberId) })
      .sort({ recordedAt: -1 })
      .limit(15)
      .toArray();
    recentVitals = rows.map((v) => ({
      type: v.type,
      systolic: v.systolic ?? null,
      diastolic: v.diastolic ?? null,
      value: v.value ?? null,
      unit: v.unit || "",
      risk: v.risk || "normal",
      recordedAt:
        v.recordedAt instanceof Date ? v.recordedAt.toISOString() : v.recordedAt,
    }));
  }

  const safePrescriptions = (prescriptions || []).slice(0, 20).map((rx) => ({
    title: String(rx?.title || "Prescription").slice(0, 120),
    date: String(rx?.date || "").slice(0, 30),
    notes: String(rx?.notes || "").slice(0, 500),
    medicines: Array.isArray(rx?.medicines)
      ? rx.medicines.slice(0, 20).map((m) => ({
          name: String(m?.name || "").slice(0, 120),
          dose: String(m?.dose || "").slice(0, 80),
          when: String(m?.when || "").slice(0, 80),
          meal: String(m?.meal || "").slice(0, 40),
        }))
      : [],
  }));

  const summaryDoc = {
    token,
    userId: auth.user.id,
    memberId,
    memberName: memberName || profile.name || auth.userDoc?.name || "Patient",
    profile: sanitizeProfile(profile, auth.userDoc?.name),
    prescriptions: safePrescriptions,
    vitals: recentVitals,
    createdAt,
    expiresAt,
  };

  await doctorSummaries.insertOne(summaryDoc);

  return json(
    {
      token,
      expiresAt: expiresAt.toISOString(),
      summary: {
        memberName: summaryDoc.memberName,
        profile: summaryDoc.profile,
        prescriptions: summaryDoc.prescriptions,
        vitals: summaryDoc.vitals,
        createdAt: createdAt.toISOString(),
        expiresAt: expiresAt.toISOString(),
      },
    },
    { status: 201 }
  );
});
