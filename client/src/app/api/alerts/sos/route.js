import { after } from "next/server";
import { requireAuth } from "@/server/auth.js";
import { getCollections } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { sosActivateSchema } from "@/server/validation.js";
import { emitToAuthed, emitToUser } from "@/server/realtime.js";
import {
  SOS_COOLDOWN_MS,
  alertToClient,
  buildSosMedicalSnapshot,
  rememberUserLocation,
  runStage1,
  scheduleSosEscalations,
} from "@/server/sos.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// POST /api/alerts/sos — immediate SOS activation (no countdown):
// Priority 1: Family & Care Circle immediately; Priority 2: Contacts & Community Volunteers.
export const POST = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, sosActivateSchema, { allowEmpty: true });
  if (!parsed.ok) return parsed.response;

  const { lat, lng, accuracy, reason, area, radiusKm, escalationDelaySec, socketId } = parsed.data;
  const { alerts } = await getCollections();

  // Enforce max 1 active alert within the cooldown window per user.
  const cutoff = new Date(Date.now() - SOS_COOLDOWN_MS);
  const existing = await alerts.findOne({
    userId: auth.user.id,
    status: "active",
    createdAt: { $gte: cutoff },
  });
  if (existing) {
    return json({
      reachedCount: 0,
      alert: alertToClient(existing),
      stage: existing.stage || 1,
      alreadyActive: true,
    });
  }

  const medicalSnapshot = await buildSosMedicalSnapshot(auth.user.id, auth.userDoc);
  const hasLoc = typeof lat === "number" && typeof lng === "number";
  const now = new Date();
  const record = {
    userId: auth.user.id,
    victim: medicalSnapshot.identity.name || auth.user.name || "Someone nearby",
    reason: String(reason || "Emergency").slice(0, 120),
    area: String(area || "").slice(0, 80),
    lat: hasLoc ? lat : null,
    lng: hasLoc ? lng : null,
    accuracy: typeof accuracy === "number" ? accuracy : null,
    locationUpdatedAt: hasLoc ? now : null,
    escalationDelaySec: typeof escalationDelaySec === "number" ? escalationDelaySec : null,
    medicalSnapshot,
    stage: 1,
    status: "active",
    notifiedUserIds: [],
    responders: [],
    qstashMessageIds: [],
    createdAt: now,
  };

  const result = await alerts.insertOne(record);
  const saved = { ...record, _id: result.insertedId };
  const alertId = saved._id.toString();
  const payload = alertToClient(saved);

  // Priority 1 immediately: Family Care Circle & Guardian
  const stage1Count = await runStage1(auth.user.id, payload).catch(() => 0);

  // Schedule configurable Priority 2 escalation (Emergency Contacts & Community Volunteers)
  const sched = await scheduleSosEscalations({
    alertId,
    radiusKm,
    origin: request.nextUrl.origin,
    excludeSocketId: socketId,
    escalationDelaySec,
  });

  const finalStage = sched?.mode === "immediate" ? 3 : 1;
  const finalAlert = finalStage === 3 ? { ...payload, stage: 3 } : payload;

  after(async () => {
    if (hasLoc) await rememberUserLocation(auth.user.id, lat, lng);
    await Promise.all([
      // Immediately publish active SOS coordinates to every signed-in user's /emergency map
      // (while Priority 1 Family -> Priority 2 Community notification/siren escalation still applies).
      emitToAuthed("sos:active", finalAlert, { excludeSocketId: socketId }),
      finalStage === 1
        ? emitToUser(auth.user.id, "sos:stage", {
            id: alertId,
            stage: 1,
            label: "Family & Care Circle",
            notifiedCount: stage1Count,
          })
        : Promise.resolve(),
    ]);
  });

  return json({ reachedCount: stage1Count, alert: finalAlert, stage: finalStage }, { status: 201 });
});
