import { after } from "next/server";
import { requireAuth } from "@/server/auth.js";
import { getCollections, toObjectId } from "@/server/db.js";
import { json, withHandler } from "@/server/http.js";
import { alertToClient, canViewSosAlert, cancelSosAlert } from "@/server/sos.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/alerts/sos/[id] — authorized SOS details (live location + medical snapshot + status).
export const GET = withHandler(async (request, { params }) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const oid = toObjectId(id);
  if (!oid) return json({ error: "Invalid alert id" }, { status: 400 });

  const { alerts } = await getCollections();
  const doc = await alerts.findOne({ _id: oid });
  if (!doc) return json({ error: "Alert not found" }, { status: 404 });

  const allowed = await canViewSosAlert(doc, auth.user.id);
  if (!allowed) return json({ error: "Not authorized to view this SOS alert" }, { status: 403 });

  const alert = alertToClient(doc);
  const isOwner = doc.userId === auth.user.id;
  const canRespond =
    !isOwner &&
    doc.status === "active" &&
    !(doc.responders || []).some((r) => r?.userId === auth.user.id);

  return json({ alert, isOwner, canRespond });
});

// DELETE /api/alerts/sos/[id] — owner-only SOS cancel: marks status="cancelled",
// stops pending escalations, and notifies all alerted recipients & responders.
export const DELETE = withHandler(async (request, { params }) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const res = await cancelSosAlert(id, auth.user.id);
  if (!res.ok) {
    return json({ error: res.error }, { status: res.status || 404 });
  }

  if (res.notifyWork) {
    after(res.notifyWork);
  }

  return json({
    ok: true,
    id,
    status: "cancelled",
    notifiedCancelledCount: res.recipientIds?.length || 0,
  });
});
