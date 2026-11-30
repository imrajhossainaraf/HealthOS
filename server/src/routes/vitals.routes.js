import { Router } from "express";
import { collections, toObjectId } from "../db.js";
import { requireAuth } from "../auth.js";
import { validate, vitalSchema, doseLogSchema } from "../validation.js";
import { emitToUser } from "../realtime.js";
import { sendPushToUsers } from "../push.js";

export const vitalsRouter = Router();

function classifyVital(v) {
  if (v.type === "bp") {
    const sys = Number(v.systolic);
    const dia = Number(v.diastolic);
    if (sys >= 160 || dia >= 100 || sys < 80 || dia < 50) {
      return {
        risk: "high",
        riskReason:
          sys >= 160 || dia >= 100
            ? `Severe high blood pressure (${sys}/${dia} mmHg)`
            : `Critically low blood pressure (${sys}/${dia} mmHg)`,
      };
    }
    if (sys >= 130 || dia >= 85) {
      return { risk: "elevated", riskReason: `Elevated blood pressure (${sys}/${dia} mmHg)` };
    }
    return { risk: "normal", riskReason: "" };
  }

  const val = Number(v.value);
  const unit = (v.unit || "").toLowerCase();

  if (v.type === "sugar") {
    const isMmol = unit.includes("mmol") || (!unit.includes("mg") && val < 35);
    if (isMmol) {
      if (val >= 14.0 || val < 3.5) {
        return {
          risk: "high",
          riskReason: val < 3.5 ? `Low blood sugar (${val} mmol/L)` : `Very high blood sugar (${val} mmol/L)`,
        };
      }
      if (val >= 10.0 || (v.context === "fasting" && val >= 7.0)) {
        return { risk: "elevated", riskReason: `Elevated blood sugar (${val} mmol/L)` };
      }
    } else {
      if (val >= 250 || val < 65) {
        return {
          risk: "high",
          riskReason: val < 65 ? `Low blood sugar (${val} mg/dL)` : `Very high blood sugar (${val} mg/dL)`,
        };
      }
      if (val >= 180 || (v.context === "fasting" && val >= 126)) {
        return { risk: "elevated", riskReason: `Elevated blood sugar (${val} mg/dL)` };
      }
    }
    return { risk: "normal", riskReason: "" };
  }

  if (v.type === "spo2") {
    if (val < 90) return { risk: "high", riskReason: `Low oxygen saturation (${val}%)` };
    if (val < 95) return { risk: "elevated", riskReason: `Borderline oxygen saturation (${val}%)` };
    return { risk: "normal", riskReason: "" };
  }

  if (v.type === "temp") {
    const isCelsius = unit.includes("c") || (!unit.includes("f") && val < 45);
    if (isCelsius ? val >= 39.2 : val >= 102.5) {
      return { risk: "high", riskReason: `High fever (${val}°${isCelsius ? "C" : "F"})` };
    }
    if (isCelsius ? val >= 37.6 : val >= 99.6) {
      return { risk: "elevated", riskReason: `Mild fever (${val}°${isCelsius ? "C" : "F"})` };
    }
    return { risk: "normal", riskReason: "" };
  }

  if (v.type === "hr") {
    if (val >= 130 || val < 45) return { risk: "high", riskReason: `Abnormal resting heart rate (${val} bpm)` };
    if (val >= 105 || val < 55) return { risk: "elevated", riskReason: `Out-of-range heart rate (${val} bpm)` };
    return { risk: "normal", riskReason: "" };
  }

  return { risk: "normal", riskReason: "" };
}

function defaultUnit(type, unit) {
  if (unit) return unit;
  return { bp: "mmHg", sugar: "mmol/L", temp: "°F", spo2: "%", hr: "bpm", weight: "kg" }[type] || "";
}

function toClientVital(row) {
  return {
    id: row._id?.toString(),
    type: row.type,
    systolic: row.systolic ?? null,
    diastolic: row.diastolic ?? null,
    value: row.value ?? null,
    unit: row.unit || "",
    context: row.context || "resting",
    note: row.note || "",
    risk: row.risk || "normal",
    riskReason: row.riskReason || "",
    recordedAt: row.recordedAt instanceof Date ? row.recordedAt.toISOString() : row.recordedAt,
  };
}

// GET /api/vitals
vitalsRouter.get("/", requireAuth, async (req, res, next) => {
  try {
    const query = { userId: req.user.id };
    if (req.query.type && ["bp", "sugar", "temp", "spo2", "hr", "weight"].includes(req.query.type)) {
      query.type = req.query.type;
    }
    const limit = Math.min(Math.max(Number(req.query.limit) || 60, 1), 200);
    const rows = await collections.vitals().find(query).sort({ recordedAt: -1 }).limit(limit).toArray();
    const vitals = rows.map(toClientVital);

    const latestByType = {};
    for (const v of vitals) {
      if (!latestByType[v.type]) latestByType[v.type] = v;
    }

    res.json({ vitals, latestByType });
  } catch (err) {
    next(err);
  }
});

// POST /api/vitals
vitalsRouter.post("/", requireAuth, validate(vitalSchema), async (req, res, next) => {
  try {
    const d = req.valid;
    const { risk, riskReason } = classifyVital(d);
    const recordedAt = d.recordedAt && !Number.isNaN(Date.parse(d.recordedAt))
      ? new Date(d.recordedAt)
      : new Date();

    const doc = {
      userId: req.user.id,
      type: d.type,
      systolic: d.type === "bp" ? d.systolic : null,
      diastolic: d.type === "bp" ? d.diastolic : null,
      value: d.type === "bp" ? null : d.value,
      unit: defaultUnit(d.type, d.unit),
      context: d.context || "resting",
      note: d.note || "",
      risk,
      riskReason,
      recordedAt,
      createdAt: new Date(),
    };
    const result = await collections.vitals().insertOne(doc);
    const saved = toClientVital({ ...doc, _id: result.insertedId });

    let guardiansAlerted = 0;
    if (risk === "high") {
      emitToUser(req.user.id, "vital:alert", { vital: saved });
      const memberships = await collections
        .careMemberships()
        .find({ $or: [{ ownerUserId: req.user.id }, { memberUserId: req.user.id }] })
        .toArray();
      const peerIds = [...new Set(
        memberships
          .map((m) => (m.ownerUserId === req.user.id ? m.memberUserId : m.ownerUserId))
          .filter((id) => id && id !== req.user.id)
      )];
      guardiansAlerted = peerIds.length;
      for (const peerId of peerIds) {
        emitToUser(peerId, "vital:alert", {
          vital: saved,
          memberName: req.userDoc?.name || req.user.email,
        });
      }
      if (peerIds.length > 0) {
        sendPushToUsers(peerIds, {
          title: `Urgent Vital Alert: ${req.userDoc?.name || "Family member"}`,
          body: riskReason || "A high-risk vital reading was just logged.",
          url: "/family",
        }).catch(() => {});
      }
    }

    res.status(201).json({ vital: saved, guardiansAlerted });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/vitals/:id
vitalsRouter.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    const _id = toObjectId(req.params.id);
    if (!_id) return res.status(400).json({ error: "Invalid vital id" });
    const result = await collections.vitals().deleteOne({ _id, userId: req.user.id });
    if (result.deletedCount === 0) return res.status(404).json({ error: "Vital entry not found" });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// GET /api/vitals/doses?date=YYYY-MM-DD
vitalsRouter.get("/doses", requireAuth, async (req, res, next) => {
  try {
    const dateKey =
      typeof req.query.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
        ? req.query.date
        : new Date().toISOString().slice(0, 10);
    const rows = await collections
      .doseLogs()
      .find({ userId: req.user.id, dateKey })
      .sort({ updatedAt: -1 })
      .toArray();
    res.json({
      dateKey,
      doses: rows.map((r) => ({
        id: r._id?.toString(),
        dateKey: r.dateKey,
        medicineKey: r.medicineKey,
        medicineName: r.medicineName,
        dose: r.dose || "",
        taken: r.taken !== false,
        updatedAt: r.updatedAt instanceof Date ? r.updatedAt.toISOString() : r.updatedAt,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/vitals/doses
vitalsRouter.post("/doses", requireAuth, validate(doseLogSchema), async (req, res, next) => {
  try {
    const { dateKey, medicineKey, medicineName, dose, taken } = req.valid;
    const now = new Date();
    await collections.doseLogs().updateOne(
      { userId: req.user.id, dateKey, medicineKey },
      {
        $set: {
          userId: req.user.id,
          dateKey,
          medicineKey,
          medicineName,
          dose,
          taken,
          updatedAt: now,
        },
      },
      { upsert: true }
    );
    res.json({
      dose: {
        dateKey,
        medicineKey,
        medicineName,
        dose,
        taken,
        updatedAt: now.toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
});
