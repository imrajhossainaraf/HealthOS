import { after } from "next/server";
import { requireAuth } from "@/server/auth.js";
import { getCollections, toObjectId } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { createNotification } from "@/server/notifications.js";
import { sendPushToUser } from "@/server/push.js";
import { emitToUser } from "@/server/realtime.js";
import { bloodRequestToClient } from "@/server/services/blood.js";
import { bloodPledgeSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request, { params }) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const _id = toObjectId(id);
  if (!_id) return json({ error: "Invalid request id" }, { status: 400 });

  const parsed = await parseBody(request, bloodPledgeSchema, { allowEmpty: true });
  if (!parsed.ok) return parsed.response;

  const { bloodRequests } = await getCollections();
  const row = await bloodRequests.findOne({ _id });
  if (!row) return json({ error: "Blood request not found" }, { status: 404 });
  if (row.status !== "open") {
    return json({ error: `Request is already ${row.status}` }, { status: 409 });
  }

  const pledge = {
    userId: auth.user.id,
    name: auth.userDoc?.name || auth.user.email?.split("@")[0] || "Donor",
    phone: parsed.data.phone || auth.userDoc?.phone || "",
    note: parsed.data.note || "",
    at: new Date().toISOString(),
  };

  // Atomic guard prevents duplicate pledges even under concurrent requests.
  const updated = await bloodRequests.findOneAndUpdate(
    { _id, status: "open", "pledges.userId": { $ne: auth.user.id } },
    { $push: { pledges: pledge } },
    { returnDocument: "after" }
  );
  const doc = updated?.value ?? updated;
  if (!doc) {
    return json({ error: "You have already pledged to this request" }, { status: 409 });
  }

  if (row.userId && row.userId !== auth.user.id) {
    const requestId = row._id.toString();
    const url = `/blood/${requestId}`;
    const title = `Blood Donor Pledged (${row.bloodGroup})`;
    const body = `${pledge.name} pledged to donate for your ${row.bloodGroup} request at ${row.hospitalName || "hospital"}.`;
    after(async () => {
      await Promise.all([
        emitToUser(row.userId, "blood:pledged", {
          requestId,
          donorName: pledge.name,
          bloodGroup: row.bloodGroup,
        }),
        createNotification(row.userId, {
          category: "blood",
          title,
          body,
          url,
          urgent: true,
          meta: { requestId, donorName: pledge.name, bloodGroup: row.bloodGroup },
        }),
        sendPushToUser(row.userId, {
          title,
          body,
          url,
          tag: `blood-pledge-${requestId}`,
          urgent: true,
        }).catch(() => {}),
      ]);
    });
  }

  return json({ request: bloodRequestToClient(doc, auth.user.id) });
});
