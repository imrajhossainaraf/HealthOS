import bcrypt from "bcryptjs";
import { clearSessionCookie, requireAuth } from "@/server/auth.js";
import { getCollections, toObjectId } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { checkRateLimit } from "@/server/ratelimit.js";
import { removeVolunteerPresence } from "@/server/realtime.js";
import { cancelAllUserReminders } from "@/server/reminders.js";
import { cancelSosEscalations } from "@/server/sos.js";
import { deleteAccountSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const DELETE = withHandler(async (request) => {
  const rl = await checkRateLimit(request, "auth");
  if (!rl.ok) return rl.response;

  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, deleteAccountSchema);
  if (!parsed.ok) return parsed.response;

  const doc = auth.userDoc;
  if (doc.passwordHash) {
    const ok = await bcrypt.compare(parsed.data.password || "", doc.passwordHash);
    if (!ok) return json({ error: "Password is incorrect" }, { status: 401 });
  }

  const userId = doc._id.toString();
  const oid = toObjectId(userId);
  const cols = await getCollections();

  // Cancel any pending scheduled QStash/local callbacks before purging records
  const activeAlerts = await cols.alerts
    .find({ userId, status: "active" })
    .toArray()
    .catch(() => []);
  await Promise.all([
    ...activeAlerts.map((a) => cancelSosEscalations(a).catch(() => {})),
    cancelAllUserReminders(userId).catch(() => {}),
  ]);

  await Promise.all([
    cols.documents.deleteMany({ userId }),
    cols.medicalDocuments.deleteMany({ userId }),
    cols.notifications.deleteMany({ userId }),
    cols.medicineReminders.deleteMany({ userId }),
    cols.pushSubs.deleteMany({ userId }),
    cols.donors.deleteMany({ userId }),
    cols.alerts.deleteMany({ userId }),
    cols.otps.deleteMany({ email: doc.email }),
    cols.auditLogs.deleteMany({ userId }),
    cols.vitals.deleteMany({ userId }),
    cols.doseLogs.deleteMany({ userId }),
    cols.careInvites.deleteMany({ ownerUserId: userId }),
    cols.careMemberships.deleteMany({
      $or: [{ ownerUserId: userId }, { memberUserId: userId }],
    }),
    cols.doctorSummaries.deleteMany({ userId }),
    cols.bloodRequests.deleteMany({ userId }),
    cols.doctors.deleteMany({ userId }),
    cols.appointments.deleteMany({
      $or: [{ patientUserId: userId }, { doctorUserId: userId }],
    }),
    cols.users.deleteOne({ _id: oid }),
    removeVolunteerPresence(userId).catch(() => {}),
  ]);

  return clearSessionCookie(json({ ok: true }));
});
