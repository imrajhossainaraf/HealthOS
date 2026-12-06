import { after } from "next/server";
import { requireAuth } from "@/server/auth.js";
import { getCollections } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { sanitizeTimezone, syncMedicineReminders } from "@/server/reminders.js";
import { timezoneSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// PUT /api/users/me/timezone — persist user's browser IANA timezone and re-align medicine reminders.
export const PUT = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, timezoneSchema);
  if (!parsed.ok) return parsed.response;

  const tz = sanitizeTimezone(parsed.data.timezone);
  const { users, documents } = await getCollections();
  const changed = auth.userDoc?.timezone !== tz;

  if (changed) {
    await users.updateOne({ _id: auth.userDoc._id }, { $set: { timezone: tz } });
    const origin = request.nextUrl.origin;
    after(async () => {
      const rxDoc = await documents.findOne({
        userId: auth.user.id,
        key: "healthos:prescriptions",
      });
      if (Array.isArray(rxDoc?.value)) {
        await syncMedicineReminders(auth.user.id, rxDoc.value, {
          origin,
          timezone: tz,
        }).catch(() => {});
      }
    });
  }

  return json({ ok: true, timezone: tz });
});
