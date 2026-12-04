import { after } from "next/server";
import { requireAuth } from "@/server/auth.js";
import { getCollections, toObjectId } from "@/server/db.js";
import { json, withHandler } from "@/server/http.js";
import { emitToAuthed } from "@/server/realtime.js";
import { cancelSosEscalations } from "@/server/sos.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// DELETE /api/alerts/sos/[id] — owner-only SOS cancel + stops pending escalations.
export const DELETE = withHandler(async (request, { params }) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const oid = toObjectId(id);
  if (!oid) return json({ error: "Invalid alert id" }, { status: 400 });

  const { alerts } = await getCollections();
  const deleted = await alerts.findOneAndDelete({ _id: oid, userId: auth.user.id });
  const doc = deleted?.value ?? deleted;
  if (!doc) {
    return json({ error: "Alert not found" }, { status: 404 });
  }

  await cancelSosEscalations(doc);
  after(async () => {
    await emitToAuthed("sos:cancel", { id });
  });

  return json({ ok: true, id });
});
