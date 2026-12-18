import { after } from "next/server";
import { requireAuth } from "@/server/auth.js";
import { getCollections, toObjectId } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { sanitizePhotoDataUrl } from "@/server/photo.js";
import { syncMedicineReminders } from "@/server/reminders.js";
import { docSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_KEY = /^healthos:[A-Za-z0-9:_-]{1,60}$/;

function decodeKey(raw) {
  try {
    return decodeURIComponent(String(raw || ""));
  } catch {
    return "";
  }
}

export const GET = withHandler(async (request, { params }) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { key: rawKey } = await params;
  const key = decodeKey(rawKey);
  if (!ALLOWED_KEY.test(key)) {
    return json({ error: "Invalid key" }, { status: 400 });
  }

  const { documents } = await getCollections();
  const row = await documents.findOne({ userId: auth.user.id, key });
  if (!row) return json({ error: "Not found" }, { status: 404 });
  return json({ value: row.value, updatedAt: row.updatedAt });
});

export const PUT = withHandler(async (request, { params }) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { key: rawKey } = await params;
  const key = decodeKey(rawKey);
  if (!ALLOWED_KEY.test(key)) {
    return json({ error: "Invalid key" }, { status: 400 });
  }

  const parsed = await parseBody(request, docSchema);
  if (!parsed.ok) return parsed.response;

  const { documents, users, doctors } = await getCollections();
  await documents.updateOne(
    { userId: auth.user.id, key },
    { $set: { value: parsed.data.value, updatedAt: new Date().toISOString() } },
    { upsert: true }
  );

  if (key === "healthos:profile") {
    const syncedPhoto = sanitizePhotoDataUrl(parsed.data.value?.photoDataUrl);
    const uidOid = toObjectId(auth.user.id);
    const syncTasks = [
      doctors.updateOne(
        { userId: auth.user.id, customPhoto: { $ne: true } },
        { $set: { photoDataUrl: syncedPhoto, updatedAt: new Date() } }
      ),
    ];
    if (uidOid) {
      syncTasks.push(
        users.updateOne({ _id: uidOid }, { $set: { photoDataUrl: syncedPhoto } })
      );
    }
    await Promise.all(syncTasks).catch(() => {});
  }

  if (key === "healthos:prescriptions") {
    const origin = request.nextUrl.origin;
    const rxValue = parsed.data.value;
    after(async () => {
      await syncMedicineReminders(auth.user.id, rxValue, { origin }).catch(() => {});
    });
  }

  return json({ ok: true });
});
