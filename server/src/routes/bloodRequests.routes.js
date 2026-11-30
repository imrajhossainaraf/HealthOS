import { Router } from "express";
import { collections, toObjectId } from "../db.js";
import { requireAuth } from "../auth.js";
import { validate, bloodRequestSchema, bloodRequestStatusSchema, bloodPledgeSchema } from "../validation.js";
import { emitToUser } from "../realtime.js";
import { sendPushToUsers } from "../push.js";

export const bloodRequestsRouter = Router();

// Recipient -> blood groups that can safely donate RBCs to them.
export const COMPATIBLE_DONORS = {
  "O-": ["O-"],
  "O+": ["O-", "O+"],
  "A-": ["O-", "A-"],
  "A+": ["O-", "O+", "A-", "A+"],
  "B-": ["O-", "B-"],
  "B+": ["O-", "O+", "B-", "B+"],
  "AB-": ["O-", "A-", "B-", "AB-"],
  "AB+": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
};

const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;

function toClient(row, viewerId) {
  const pledges = Array.isArray(row.pledges) ? row.pledges : [];
  return {
    id: row._id?.toString(),
    patientName: row.patientName,
    bloodGroup: row.bloodGroup,
    compatibleGroups: row.compatibleGroups || COMPATIBLE_DONORS[row.bloodGroup] || [row.bloodGroup],
    unitsNeeded: row.unitsNeeded || 1,
    hospitalName: row.hospitalName,
    area: row.area,
    contactPhone: row.contactPhone,
    urgency: row.urgency || "urgent",
    notes: row.notes || "",
    status: row.status || "open",
    lat: row.lat ?? null,
    lng: row.lng ?? null,
    pledgesCount: pledges.length,
    pledges: viewerId && row.userId === viewerId ? pledges : [],
    userPledged: Boolean(viewerId && pledges.some((p) => p.userId === viewerId)),
    isOwner: Boolean(viewerId && row.userId === viewerId),
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
  };
}

// GET /api/blood-requests — authenticated list of blood requests.
bloodRequestsRouter.get("/", requireAuth, async (req, res, next) => {
  try {
    const query = {};
    if (req.query.status && req.query.status !== "all") {
      query.status = req.query.status;
    } else if (!req.query.status) {
      query.status = "open";
    }
    if (req.query.group && req.query.group !== "All") {
      query.bloodGroup = req.query.group;
    }

    const rows = await collections
      .bloodRequests()
      .find(query)
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray();
    res.json({ requests: rows.map((r) => toClient(r, req.user.id)) });
  } catch (err) {
    next(err);
  }
});

// POST /api/blood-requests — create request + alert compatible, eligible donors in real time.
bloodRequestsRouter.post("/", requireAuth, validate(bloodRequestSchema), async (req, res, next) => {
  try {
    const d = req.valid;
    const compatibleGroups = COMPATIBLE_DONORS[d.bloodGroup] || [d.bloodGroup];
    const now = new Date();
    const doc = {
      userId: req.user.id,
      patientName: d.patientName,
      bloodGroup: d.bloodGroup,
      compatibleGroups,
      unitsNeeded: d.unitsNeeded,
      hospitalName: d.hospitalName,
      area: d.area,
      contactPhone: d.contactPhone,
      urgency: d.urgency,
      notes: d.notes || "",
      status: "open",
      lat: d.lat ?? null,
      lng: d.lng ?? null,
      pledges: [],
      createdAt: now,
    };

    const result = await collections.bloodRequests().insertOne(doc);
    const created = toClient({ ...doc, _id: result.insertedId }, req.user.id);

    // Find compatible & currently eligible donors (excluding 90-day cooldown & creator).
    const donorRows = await collections
      .donors()
      .find({
        blood_group: { $in: compatibleGroups },
        available: { $ne: false },
        userId: { $ne: req.user.id },
      })
      .toArray();

    const cutoffMs = Date.now() - NINETY_DAYS_MS;
    const eligibleUserIds = [...new Set(
      donorRows
        .filter((donor) => {
          if (!donor.lastDonatedAt) return true;
          const ms = new Date(donor.lastDonatedAt).getTime();
          return Number.isNaN(ms) || ms <= cutoffMs;
        })
        .map((donor) => donor.userId)
        .filter(Boolean)
    )];

    for (const uid of eligibleUserIds) {
      emitToUser(uid, "blood:urgent", {
        request: {
          id: created.id,
          bloodGroup: created.bloodGroup,
          hospitalName: created.hospitalName,
          area: created.area,
          urgency: created.urgency,
          unitsNeeded: created.unitsNeeded,
        },
      });
    }

    if (eligibleUserIds.length > 0) {
      sendPushToUsers(eligibleUserIds, {
        title: `Urgent ${d.bloodGroup} Blood Needed`,
        body: `${d.unitsNeeded} unit(s) at ${d.hospitalName} (${d.area})`,
        url: `/blood/${created.id}`,
      }).catch(() => {});
    }

    res.status(201).json({
      request: created,
      notifiedDonorsCount: eligibleUserIds.length,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/blood-requests/:id — public shareable blood request card (for WhatsApp/SMS links).
bloodRequestsRouter.get("/:id", async (req, res, next) => {
  try {
    const _id = toObjectId(req.params.id);
    if (!_id) return res.status(404).json({ error: "Blood request not found" });
    const row = await collections.bloodRequests().findOne({ _id });
    if (!row) return res.status(404).json({ error: "Blood request not found" });
    res.json({ request: toClient(row, null) });
  } catch (err) {
    next(err);
  }
});

// POST /api/blood-requests/:id/pledge — volunteer to donate.
bloodRequestsRouter.post("/:id/pledge", requireAuth, validate(bloodPledgeSchema), async (req, res, next) => {
  try {
    const _id = toObjectId(req.params.id);
    if (!_id) return res.status(400).json({ error: "Invalid request id" });
    const row = await collections.bloodRequests().findOne({ _id });
    if (!row) return res.status(404).json({ error: "Blood request not found" });
    if (row.status !== "open") {
      return res.status(409).json({ error: `Request is already ${row.status}` });
    }
    const existingPledges = Array.isArray(row.pledges) ? row.pledges : [];
    if (existingPledges.some((p) => p.userId === req.user.id)) {
      return res.status(409).json({ error: "You have already pledged to this request" });
    }

    const pledge = {
      userId: req.user.id,
      name: req.userDoc?.name || req.user.email?.split("@")[0] || "Donor",
      phone: req.valid.phone || req.userDoc?.phone || "",
      note: req.valid.note || "",
      at: new Date().toISOString(),
    };

    const updated = await collections.bloodRequests().findOneAndUpdate(
      { _id },
      { $push: { pledges: pledge } },
      { returnDocument: "after" }
    );
    const doc = updated?.value ?? updated;

    if (row.userId && row.userId !== req.user.id) {
      emitToUser(row.userId, "blood:pledged", {
        requestId: row._id.toString(),
        donorName: pledge.name,
        bloodGroup: row.bloodGroup,
      });
    }

    res.json({ request: toClient(doc, req.user.id) });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/blood-requests/:id/status — owner marks open/fulfilled/cancelled.
bloodRequestsRouter.patch("/:id/status", requireAuth, validate(bloodRequestStatusSchema), async (req, res, next) => {
  try {
    const _id = toObjectId(req.params.id);
    if (!_id) return res.status(400).json({ error: "Invalid request id" });
    const updated = await collections.bloodRequests().findOneAndUpdate(
      { _id, userId: req.user.id },
      { $set: { status: req.valid.status, updatedAt: new Date() } },
      { returnDocument: "after" }
    );
    const doc = updated?.value ?? updated;
    if (!doc) return res.status(404).json({ error: "Blood request not found" });
    res.json({ request: toClient(doc, req.user.id) });
  } catch (err) {
    next(err);
  }
});
