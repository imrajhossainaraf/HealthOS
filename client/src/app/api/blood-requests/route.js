import { after } from "next/server";
import { requireAuth } from "@/server/auth.js";
import { getCollections } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { createNotifications } from "@/server/notifications.js";
import { sendPushToUsers } from "@/server/push.js";
import { emitToUser } from "@/server/realtime.js";
import {
  COMPATIBLE_DONORS,
  NINETY_DAYS_MS,
  bloodRequestToClient,
} from "@/server/services/blood.js";
import { bloodRequestSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const sp = request.nextUrl.searchParams;
  const query = {};
  const status = sp.get("status");
  if (status && status !== "all") {
    query.status = status;
  } else if (!status) {
    query.status = "open";
  }
  const group = sp.get("group");
  if (group && group !== "All") query.bloodGroup = group;

  const { bloodRequests } = await getCollections();
  const rows = await bloodRequests
    .find(query)
    .sort({ createdAt: -1 })
    .limit(100)
    .toArray();
  return json({ requests: rows.map((r) => bloodRequestToClient(r, auth.user.id)) });
});

export const POST = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, bloodRequestSchema);
  if (!parsed.ok) return parsed.response;

  const d = parsed.data;
  const compatibleGroups = COMPATIBLE_DONORS[d.bloodGroup] || [d.bloodGroup];
  const now = new Date();
  const doc = {
    userId: auth.user.id,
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

  const { bloodRequests, donors } = await getCollections();
  const result = await bloodRequests.insertOne(doc);
  const created = bloodRequestToClient({ ...doc, _id: result.insertedId }, auth.user.id);

  const donorRows = await donors
    .find({
      blood_group: { $in: compatibleGroups },
      available: { $ne: false },
      userId: { $ne: auth.user.id },
    })
    .toArray();

  const cutoffMs = Date.now() - NINETY_DAYS_MS;
  const eligibleUserIds = [
    ...new Set(
      donorRows
        .filter((donor) => {
          if (!donor.lastDonatedAt) return true;
          const ms = new Date(donor.lastDonatedAt).getTime();
          return Number.isNaN(ms) || ms <= cutoffMs;
        })
        .map((donor) => donor.userId)
        .filter(Boolean)
    ),
  ];

  after(async () => {
    await Promise.all([
      ...eligibleUserIds.map((uid) =>
        emitToUser(uid, "blood:urgent", {
          request: {
            id: created.id,
            bloodGroup: created.bloodGroup,
            hospitalName: created.hospitalName,
            area: created.area,
            urgency: created.urgency,
            unitsNeeded: created.unitsNeeded,
          },
        })
      ),
      eligibleUserIds.length > 0
        ? createNotifications(eligibleUserIds, {
            category: "blood",
            title: `Urgent ${d.bloodGroup} Blood Needed`,
            body: `${d.unitsNeeded} unit(s) at ${d.hospitalName} (${d.area})`,
            url: `/blood/${created.id}`,
            urgent: true,
          })
        : Promise.resolve(),
      eligibleUserIds.length > 0
        ? sendPushToUsers(eligibleUserIds, {
            title: `Urgent ${d.bloodGroup} Blood Needed`,
            body: `${d.unitsNeeded} unit(s) at ${d.hospitalName} (${d.area})`,
            url: `/blood/${created.id}`,
            tag: `blood-${created.id}`,
            urgent: true,
          }).catch(() => {})
        : Promise.resolve(),
    ]);
  });

  return json(
    { request: created, notifiedDonorsCount: eligibleUserIds.length },
    { status: 201 }
  );
});
