import { after } from "next/server";
import { getCollections } from "@/server/db.js";
import { sendSosEmail } from "@/server/email.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { normalizePhone } from "@/server/phone.js";
import { sendPushToUsers } from "@/server/push.js";
import { emitToUser } from "@/server/realtime.js";
import { getPanicPreviewByToken } from "@/server/services/publicReads.js";
import { panicConfirmSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PANIC_COOLDOWN_MS = 5 * 60_000;

// GET /api/alert/p/[token] — validate token without triggering alerts.
export const GET = withHandler(async (_request, { params }) => {
  const { token } = await params;
  const result = await getPanicPreviewByToken(token);
  if (!result.ok) {
    return json({ error: result.error }, { status: result.status });
  }
  return json({ valid: true, displayName: result.displayName });
});

// POST /api/alert/p/[token] — explicitly confirmed panic trigger with 5-min cooldown.
export const POST = withHandler(async (request, { params }) => {
  const { token: rawToken } = await params;
  const token = String(rawToken || "").trim();
  if (!token || token.length < 16) {
    return json({ error: "Invalid panic link" }, { status: 404 });
  }

  const parsed = await parseBody(request, panicConfirmSchema);
  if (!parsed.ok) return parsed.response;

  const { users, documents, auditLogs } = await getCollections();
  const cutoff = new Date(Date.now() - PANIC_COOLDOWN_MS);
  const updated = await users.findOneAndUpdate(
    {
      panicToken: token,
      verified: true,
      $or: [
        { lastPanicAlertAt: { $exists: false } },
        { lastPanicAlertAt: null },
        { lastPanicAlertAt: { $lt: cutoff } },
      ],
    },
    { $set: { lastPanicAlertAt: new Date() } },
    { returnDocument: "after" }
  );
  const owner = updated?.value ?? updated;
  if (!owner) {
    const existing = await users.findOne(
      { panicToken: token, verified: true },
      { projection: { _id: 1 } }
    );
    if (existing) {
      return json(
        {
          error:
            "An alert was already sent recently. Call 999 if immediate help is needed.",
        },
        { status: 429 }
      );
    }
    return json({ error: "Panic link not found or revoked" }, { status: 404 });
  }

  const userId = owner._id.toString();
  const [profileDoc, contactsDoc] = await Promise.all([
    documents.findOne({ userId, key: "healthos:profile" }),
    documents.findOne({ userId, key: "healthos:emergencyContacts" }),
  ]);
  const profile = profileDoc?.value || {};
  const contacts = Array.isArray(contactsDoc?.value) ? contactsDoc.value : [];
  const ownerName = profile.name || owner.name || "A HealthOS user";

  const hasLatLng =
    typeof parsed.data.lat === "number" && typeof parsed.data.lng === "number";
  const alert = {
    victim: ownerName,
    reason: parsed.data.note
      ? `Emergency alert via panic link — ${parsed.data.note}`
      : "Emergency alert triggered via panic link",
    area: profile.area || profile.city || "",
    lat: hasLatLng ? parsed.data.lat : null,
    lng: hasLatLng ? parsed.data.lng : null,
    createdAt: new Date(),
  };

  const emails = new Map();
  const phones = new Set();
  if (EMAIL_RE.test(profile.guardianEmail || "")) {
    emails.set(
      profile.guardianEmail.toLowerCase(),
      profile.guardianName ? `guardian (${profile.guardianName})` : "guardian"
    );
  }
  if (profile.guardianPhone) {
    const p = normalizePhone(profile.guardianPhone);
    if (p) phones.add(p);
  }
  for (const c of contacts) {
    if (EMAIL_RE.test(c.email || "")) {
      emails.set(
        c.email.toLowerCase(),
        c.relation ? `emergency contact (${c.relation})` : "emergency contact"
      );
    }
    if (c.phone) {
      const p = normalizePhone(c.phone);
      if (p) phones.add(p);
    }
  }

  if (emails.size === 0 && phones.size === 0) {
    return json({
      ok: true,
      name: ownerName,
      notified: 0,
      toasted: 0,
      message: "No guardian or emergency contacts on file.",
    });
  }

  await Promise.all(
    [...emails].map(([email, relationship]) =>
      sendSosEmail(email, alert, { relationship })
    )
  );

  const queryOr = [];
  if (emails.size > 0) queryOr.push({ email: { $in: [...emails.keys()] } });
  if (phones.size > 0) queryOr.push({ phone: { $in: [...phones] } });

  const matchedIds = new Set();
  if (queryOr.length > 0) {
    const matchedUsers = await users
      .find({ verified: true, $or: queryOr })
      .project({ _id: 1 })
      .toArray();
    for (const u of matchedUsers) matchedIds.add(u._id.toString());
  }
  matchedIds.delete(userId);

  const toastBody = `${ownerName} may need help — an emergency alert was triggered for them.`;
  const matchedList = [...matchedIds];

  after(async () => {
    await Promise.all([
      ...matchedList.map((id) =>
        emitToUser(id, "alert:incoming", {
          title: "🚨 Emergency alert",
          body: toastBody,
        })
      ),
      matchedList.length > 0
        ? sendPushToUsers(matchedList, {
            title: "🚨 Emergency alert",
            body: toastBody,
            url: "/emergency",
          }).catch(() => {})
        : Promise.resolve(),
      auditLogs
        .insertOne({
          type: "panic_link_triggered",
          userId,
          notifiedCount: emails.size,
          toastedCount: matchedIds.size,
          createdAt: new Date(),
        })
        .catch(() => {}),
    ]);
  });

  return json({
    ok: true,
    name: ownerName,
    notified: emails.size,
    toasted: matchedIds.size,
  });
});
