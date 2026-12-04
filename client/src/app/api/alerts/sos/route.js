import { after } from "next/server";
import { requireAuth } from "@/server/auth.js";
import { getCollections } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { sosActivateSchema } from "@/server/validation.js";
import { emitToUser } from "@/server/realtime.js";
import {
  SOS_COOLDOWN_MS,
  alertToClient,
  rememberUserLocation,
  runStage1,
  scheduleSosEscalations,
} from "@/server/sos.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// POST /api/alerts/sos — initiate a staged SOS alert (Stage 1 now, Stage 2 @ 15s, Stage 3 @ 35s).
export const POST = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, sosActivateSchema, { allowEmpty: true });
  if (!parsed.ok) return parsed.response;

  const { lat, lng, reason, area, radiusKm, socketId } = parsed.data;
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

  const hasLoc = typeof lat === "number" && typeof lng === "number";
  const record = {
    userId: auth.user.id,
    victim: auth.user.name || "Someone nearby",
    reason: String(reason || "Emergency").slice(0, 120),
    area: String(area || "").slice(0, 80),
    lat: hasLoc ? lat : null,
    lng: hasLoc ? lng : null,
    stage: 1,
    status: "active",
    responders: [],
    qstashMessageIds: [],
    createdAt: new Date(),
  };

  const result = await alerts.insertOne(record);
  const saved = { ...record, _id: result.insertedId };
  const alertId = saved._id.toString();
  const payload = alertToClient(saved);

  // Stage 1 immediately
  const stage1Count = await runStage1(auth.user.id, payload).catch(() => 0);

  // Schedule durable Stage 2 & Stage 3 callbacks before responding
  await scheduleSosEscalations({
    alertId,
    radiusKm,
    origin: request.nextUrl.origin,
    excludeSocketId: socketId,
  });

  after(async () => {
    if (hasLoc) await rememberUserLocation(auth.user.id, lat, lng);
    await emitToUser(auth.user.id, "sos:stage", {
      id: alertId,
      stage: 1,
      label: "Family & Guardian",
      notifiedCount: stage1Count,
    });
  });

  return json({ reachedCount: stage1Count, alert: payload, stage: 1 }, { status: 201 });
});
