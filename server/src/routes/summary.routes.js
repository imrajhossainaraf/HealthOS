import { Router } from "express";
import { collections, newRandomToken } from "../db.js";
import { requireAuth } from "../auth.js";
import { validate, summaryCreateSchema } from "../validation.js";
import { getUserEntitlements } from "../entitlements.js";

export const summaryRouter = Router();

function sanitizeProfile(profile = {}, fallbackName = "") {
  return {
    name: String(profile.name || fallbackName || "Patient").slice(0, 80),
    dob: String(profile.dob || "").slice(0, 20),
    gender: String(profile.gender || "").slice(0, 20),
    bloodGroup: String(profile.bloodGroup || "").slice(0, 10),
    heightCm: profile.heightCm || "",
    weightKg: profile.weightKg || "",
    allergies: String(profile.allergies || "").slice(0, 400),
    conditions: String(profile.conditions || "").slice(0, 400),
    medications: String(profile.medications || "").slice(0, 400),
    vaccinations: String(profile.vaccinations || "").slice(0, 400),
    emergencyContacts: Array.isArray(profile.emergencyContacts)
      ? profile.emergencyContacts.slice(0, 5).map((c) => ({
          name: String(c?.name || "").slice(0, 60),
          relation: String(c?.relation || "").slice(0, 40),
          phone: String(c?.phone || "").slice(0, 30),
        }))
      : [],
  };
}

// POST /api/summaries — generate a 24h read-only doctor visit summary token.
summaryRouter.post("/", requireAuth, validate(summaryCreateSchema), async (req, res, next) => {
  try {
    const { profile, prescriptions, includeVitals, memberName } = req.valid;
    const entitlements = getUserEntitlements(req.userDoc);
    const ttlHours = entitlements.summaryTtlHours || 24;
    const token = newRandomToken();
    const createdAt = new Date();
    const expiresAt = new Date(createdAt.getTime() + ttlHours * 3600_000);

    let recentVitals = [];
    if (includeVitals) {
      const rows = await collections
        .vitals()
        .find({ userId: req.user.id })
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
        recordedAt: v.recordedAt instanceof Date ? v.recordedAt.toISOString() : v.recordedAt,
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
      userId: req.user.id,
      memberName: memberName || profile.name || req.userDoc?.name || "Patient",
      profile: sanitizeProfile(profile, req.userDoc?.name),
      prescriptions: safePrescriptions,
      vitals: recentVitals,
      createdAt,
      expiresAt,
    };

    await collections.doctorSummaries().insertOne(summaryDoc);

    res.status(201).json({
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
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/summaries/:token — public read-only doctor summary snapshot.
summaryRouter.get("/:token", async (req, res, next) => {
  try {
    const token = String(req.params.token || "").trim();
    if (!token || token.length < 16) {
      return res.status(404).json({ error: "Summary not found or expired" });
    }
    const doc = await collections.doctorSummaries().findOne({
      token,
      expiresAt: { $gt: new Date() },
    });
    if (!doc) {
      return res.status(404).json({ error: "Summary not found or expired" });
    }

    res.json({
      summary: {
        memberName: doc.memberName,
        profile: doc.profile,
        prescriptions: doc.prescriptions || [],
        vitals: doc.vitals || [],
        createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : doc.createdAt,
        expiresAt: doc.expiresAt instanceof Date ? doc.expiresAt.toISOString() : doc.expiresAt,
      },
    });
  } catch (err) {
    next(err);
  }
});
