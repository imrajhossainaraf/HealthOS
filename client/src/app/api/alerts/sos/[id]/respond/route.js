import { after } from "next/server";
import { requireAuth } from "@/server/auth.js";
import { getCollections, toObjectId } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { createNotification } from "@/server/notifications.js";
import { sendPushToUser } from "@/server/push.js";
import { emitToAuthed, emitToUser } from "@/server/realtime.js";
import { canViewSosAlert, rememberUserLocation } from "@/server/sos.js";
import { sosRespondSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/alerts/sos/[id]/respond — eligible non-creator accepts an active SOS.
export const POST = withHandler(async (request, { params }) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, sosRespondSchema, { allowEmpty: true });
  if (!parsed.ok) return parsed.response;
  const initLoc = parsed.data || {};

  const { id } = await params;
  const oid = toObjectId(id);
  if (!oid) return json({ error: "Invalid alert id" }, { status: 400 });

  const { alerts } = await getCollections();
  const alert = await alerts.findOne({ _id: oid });
  if (!alert) {
    return json({ error: "Alert not found" }, { status: 404 });
  }

  // Creator must never be able to respond to their own SOS alert.
  if (alert.userId === auth.user.id) {
    return json(
      { error: "You cannot respond to your own SOS alert. You can only cancel it." },
      { status: 403 }
    );
  }

  if (alert.status !== "active") {
    return json(
      { error: "This emergency alert has been cancelled and can no longer be responded to." },
      { status: 409 }
    );
  }

  const eligible = await canViewSosAlert(alert, auth.user.id);
  if (!eligible) {
    return json({ error: "Not authorized to respond to this alert yet" }, { status: 403 });
  }

  const name = auth.user.name || "A responder";
  const at = new Date();
  const hasCoords = typeof initLoc.lat === "number" && typeof initLoc.lng === "number";
  const responderStatus = initLoc.status || "en_route";
  const dbResponder = {
    userId: auth.user.id,
    name,
    at,
    status: responderStatus,
    lat: hasCoords ? initLoc.lat : null,
    lng: hasCoords ? initLoc.lng : null,
    accuracy: hasCoords ? initLoc.accuracy ?? null : null,
    heading: hasCoords ? initLoc.heading ?? null : null,
    speed: hasCoords ? initLoc.speed ?? null : null,
    locationUpdatedAt: hasCoords ? at : null,
  };
  const publicResponder = {
    userId: auth.user.id,
    name,
    at: at.toISOString(),
    status: responderStatus,
    lat: dbResponder.lat,
    lng: dbResponder.lng,
    accuracy: dbResponder.accuracy,
    heading: dbResponder.heading,
    speed: dbResponder.speed,
    locationUpdatedAt: hasCoords ? at.toISOString() : null,
  };

  const result = await alerts.updateOne(
    { _id: oid, status: "active", "responders.userId": { $ne: auth.user.id } },
    {
      $push: { responders: dbResponder },
      $addToSet: { notifiedUserIds: auth.user.id },
    }
  );
  const isNew = result.modifiedCount > 0;

  after(async () => {
    const detailsUrl = `/emergency/${id}`;
    const directRecipientIds = new Set();
    if (alert.userId) directRecipientIds.add(String(alert.userId));
    if (Array.isArray(alert.notifiedUserIds)) {
      for (const uid of alert.notifiedUserIds) {
        if (uid) directRecipientIds.add(String(uid));
      }
    }
    await Promise.all([
      hasCoords ? rememberUserLocation(auth.user.id, initLoc.lat, initLoc.lng) : Promise.resolve(),
      emitToAuthed("sos:responded", { id, responder: publicResponder }),
      ...[...directRecipientIds].map((uid) =>
        emitToUser(uid, "sos:responded", { id, responder: publicResponder })
      ),
      ...(isNew && alert.userId
        ? [
            emitToUser(alert.userId, "sos:responder-incoming", {
              id,
              responder: publicResponder,
            }),
            createNotification(alert.userId, {
              category: "emergency",
              title: "🚑 Help is on the way",
              body: `${name} is responding to your active SOS.`,
              url: detailsUrl,
              urgent: true,
              meta: { alertId: id, responderName: name },
            }),
            sendPushToUser(alert.userId, {
              title: "🚑 Help is on the way",
              body: `${name} is responding to your SOS and is incoming.`,
              url: detailsUrl,
              tag: `sos-resp-${id}`,
              urgent: true,
            }).catch(() => {}),
          ]
        : []),
    ]);
  });

  return json({ ok: true, id, responder: publicResponder, isNew });
});
