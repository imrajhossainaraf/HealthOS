import { after } from "next/server";
import { requireAuth } from "@/server/auth.js";
import { getCollections, toObjectId } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { createNotification } from "@/server/notifications.js";
import { sendPushToUser } from "@/server/push.js";
import { emitToUser } from "@/server/realtime.js";
import { appointmentToClient } from "@/server/services/appointments.js";
import { appointmentPatchSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const PATCH = withHandler(async (request, { params }) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const oid = toObjectId(id);
  if (!oid) return json({ error: "Invalid appointment id" }, { status: 400 });

  const parsed = await parseBody(request, appointmentPatchSchema);
  if (!parsed.ok) return parsed.response;

  const { appointments } = await getCollections();
  const existing = await appointments.findOne({ _id: oid });
  if (!existing) return json({ error: "Appointment not found" }, { status: 404 });

  const isDoctor = existing.doctorUserId === auth.user.id;
  const isPatient = existing.patientUserId === auth.user.id;
  if (!isDoctor && !isPatient) {
    return json({ error: "Forbidden" }, { status: 403 });
  }

  const d = parsed.data;
  const patch = { updatedAt: new Date() };

  if (d.status !== undefined) {
    if (d.status === "confirmed" || d.status === "completed") {
      if (!isDoctor) {
        return json({ error: "Only the assigned doctor can confirm or complete appointments" }, { status: 403 });
      }
      if (d.status === "confirmed" && existing.status !== "pending") {
        return json({ error: "Only pending appointments can be confirmed" }, { status: 400 });
      }
      if (d.status === "completed" && !["pending", "confirmed"].includes(existing.status)) {
        return json({ error: "Cannot complete a cancelled appointment" }, { status: 400 });
      }
    } else if (d.status === "cancelled") {
      if (!["pending", "confirmed"].includes(existing.status)) {
        return json({ error: "Appointment is already closed" }, { status: 400 });
      }
    }
    patch.status = d.status;
  }

  if (d.doctorNotes !== undefined || d.meetingLink !== undefined) {
    if (!isDoctor) {
      return json({ error: "Only the doctor can update notes or meeting link" }, { status: 403 });
    }
    if (d.doctorNotes !== undefined) patch.doctorNotes = d.doctorNotes;
    if (d.meetingLink !== undefined) patch.meetingLink = d.meetingLink;
  }

  if (d.cancelReason !== undefined) {
    patch.cancelReason = d.cancelReason;
  }

  const res = await appointments.findOneAndUpdate(
    { _id: oid },
    { $set: patch },
    { returnDocument: "after" }
  );
  const updated = appointmentToClient(res?.value ?? res);

  if (d.status !== undefined) {
    const notifyUserId = isDoctor ? existing.patientUserId : existing.doctorUserId;
    const targetUrl = isDoctor
      ? existing.memberId && existing.memberId !== "self"
        ? `/family/${encodeURIComponent(existing.memberId)}?tab=appointments`
        : "/appointments"
      : "/appointments/doctor";

    const statusLabel =
      d.status === "confirmed"
        ? "Confirmed"
        : d.status === "completed"
        ? "Completed"
        : "Cancelled";

    const title = isDoctor
      ? `Appointment ${statusLabel}: ${updated.doctorName}`
      : `Appointment Cancelled: ${updated.patientName}`;
    const body = `${updated.dateKey} at ${updated.startTime}${
      updated.meetingLink && d.status === "confirmed" ? " · Meeting link added" : ""
    }`;

    after(async () => {
      await Promise.all([
        createNotification(notifyUserId, {
          category: "appointment",
          title,
          body,
          url: targetUrl,
          urgent: false,
          meta: { appointmentId: updated.id, status: updated.status },
        }),
        emitToUser(notifyUserId, "appointment:updated", { appointment: updated }),
        sendPushToUser(notifyUserId, {
          title,
          body,
          url: targetUrl,
          tag: `appt-upd-${updated.id}`,
        }).catch(() => {}),
      ]);
    });
  }

  return json({ appointment: updated });
});
