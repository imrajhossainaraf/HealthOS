import { after } from "next/server";
import { requireAuth } from "@/server/auth.js";
import { getCollections, toObjectId } from "@/server/db.js";
import { json, withHandler } from "@/server/http.js";
import { sendPushToUser } from "@/server/push.js";
import { emitToAuthed, emitToUser } from "@/server/realtime.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/alerts/sos/[id]/respond — authenticated responder accepts SOS (never exposes email).
export const POST = withHandler(async (request, { params }) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const oid = toObjectId(id);
  if (!oid) return json({ error: "Invalid alert id" }, { status: 400 });

  const { alerts } = await getCollections();
  const alert = await alerts.findOne(
    { _id: oid },
    { projection: { userId: 1, victim: 1, status: 1 } }
  );
  if (!alert || alert.status === "cancelled") {
    return json({ error: "Alert not found" }, { status: 404 });
  }

  const name = auth.user.name || "A responder";
  const at = new Date();
  const dbResponder = { userId: auth.user.id, name, at };
  const publicResponder = { userId: auth.user.id, name, at: at.toISOString() };

  const result = await alerts.updateOne(
    { _id: oid, "responders.userId": { $ne: auth.user.id } },
    { $push: { responders: dbResponder } }
  );
  const isNew = result.modifiedCount > 0;

  after(async () => {
    await emitToAuthed("sos:responded", { id, responder: publicResponder });
    if (isNew && alert.userId) {
      await Promise.all([
        emitToUser(alert.userId, "sos:responder-incoming", {
          id,
          responder: publicResponder,
        }),
        sendPushToUser(alert.userId, {
          title: "🚑 Help is on the way",
          body: `${name} is responding to your SOS and is incoming.`,
          url: "/emergency",
        }).catch(() => {}),
      ]);
    }
  });

  return json({ ok: true, id, responder: publicResponder, isNew });
});
