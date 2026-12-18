import { after } from "next/server";
import { mongoMemberFilter, normalizeMemberId } from "@/lib/memberScope.js";
import { requireAuth } from "@/server/auth.js";
import { getCollections } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { createNotifications } from "@/server/notifications.js";
import { sendPushToUsers } from "@/server/push.js";
import { emitToUser } from "@/server/realtime.js";
import { classifyVital, defaultUnit, vitalToClient } from "@/server/services/vitals.js";
import { vitalSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_VITAL_TYPES = new Set(["bp", "sugar", "temp", "spo2", "hr", "weight"]);

export const GET = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const sp = request.nextUrl.searchParams;
  const memberIdParam = sp.get("memberId");
  const query = {
    userId: auth.user.id,
    ...(memberIdParam ? mongoMemberFilter(memberIdParam) : {}),
  };
  const type = sp.get("type");
  if (type && VALID_VITAL_TYPES.has(type)) query.type = type;

  const limit = Math.min(Math.max(Number(sp.get("limit")) || 60, 1), 200);
  const { vitals } = await getCollections();
  const rows = await vitals.find(query).sort({ recordedAt: -1 }).limit(limit).toArray();
  const list = rows.map(vitalToClient);

  const latestByType = {};
  for (const v of list) {
    if (!latestByType[v.type]) latestByType[v.type] = v;
  }

  return json({ vitals: list, latestByType });
});

export const POST = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, vitalSchema);
  if (!parsed.ok) return parsed.response;

  const d = parsed.data;
  const memberId = normalizeMemberId(d.memberId);
  const { risk, riskReason } = classifyVital(d);
  const recordedAt =
    d.recordedAt && !Number.isNaN(Date.parse(d.recordedAt))
      ? new Date(d.recordedAt)
      : new Date();

  const doc = {
    userId: auth.user.id,
    memberId,
    type: d.type,
    systolic: d.type === "bp" ? d.systolic : null,
    diastolic: d.type === "bp" ? d.diastolic : null,
    value: d.type === "bp" ? null : d.value,
    unit: defaultUnit(d.type, d.unit),
    context: d.context || "resting",
    note: d.note || "",
    risk,
    riskReason,
    recordedAt,
    createdAt: new Date(),
  };

  const { vitals, careMemberships } = await getCollections();
  const result = await vitals.insertOne(doc);
  const saved = vitalToClient({ ...doc, _id: result.insertedId });

  let guardiansAlerted = 0;
  if (risk === "high") {
    const memberships = await careMemberships
      .find({ $or: [{ ownerUserId: auth.user.id }, { memberUserId: auth.user.id }] })
      .toArray();
    const peerIds = [
      ...new Set(
        memberships
          .map((m) => (m.ownerUserId === auth.user.id ? m.memberUserId : m.ownerUserId))
          .filter((id) => id && id !== auth.user.id)
      ),
    ];
    guardiansAlerted = peerIds.length;
    const memberName = auth.userDoc?.name || auth.user.email;
    const uid = auth.user.id;

    after(async () => {
      await Promise.all([
        emitToUser(uid, "vital:alert", { vital: saved }),
        ...peerIds.map((peerId) =>
          emitToUser(peerId, "vital:alert", { vital: saved, memberName })
        ),
        peerIds.length > 0
          ? createNotifications(peerIds, {
              category: "vital",
              title: `Urgent Vital Alert: ${auth.userDoc?.name || "Family member"}`,
              body: riskReason || "A high-risk vital reading was just logged.",
              url: "/family",
              urgent: true,
            })
          : Promise.resolve(),
        peerIds.length > 0
          ? sendPushToUsers(peerIds, {
              title: `Urgent Vital Alert: ${auth.userDoc?.name || "Family member"}`,
              body: riskReason || "A high-risk vital reading was just logged.",
              url: "/family",
              tag: `vital-alert-${uid}`,
              urgent: true,
            }).catch(() => {})
          : Promise.resolve(),
      ]);
    });
  }

  return json({ vital: saved, guardiansAlerted }, { status: 201 });
});
