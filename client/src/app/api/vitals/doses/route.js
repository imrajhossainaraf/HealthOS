import { mongoMemberFilter, normalizeMemberId } from "@/lib/memberScope.js";
import { requireAuth } from "@/server/auth.js";
import { getCollections } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { doseLogSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const rawDate = request.nextUrl.searchParams.get("date");
  const memberIdParam = request.nextUrl.searchParams.get("memberId");
  const dateKey =
    typeof rawDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
      ? rawDate
      : new Date().toISOString().slice(0, 10);

  const { doseLogs } = await getCollections();
  const rows = await doseLogs
    .find({
      userId: auth.user.id,
      dateKey,
      ...(memberIdParam ? mongoMemberFilter(memberIdParam) : {}),
    })
    .sort({ updatedAt: -1 })
    .toArray();

  return json({
    dateKey,
    doses: rows.map((r) => ({
      id: r._id?.toString(),
      memberId: normalizeMemberId(r.memberId),
      dateKey: r.dateKey,
      medicineKey: r.medicineKey,
      medicineName: r.medicineName,
      dose: r.dose || "",
      taken: r.taken !== false,
      updatedAt:
        r.updatedAt instanceof Date ? r.updatedAt.toISOString() : r.updatedAt,
    })),
  });
});

export const POST = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, doseLogSchema);
  if (!parsed.ok) return parsed.response;

  const { dateKey, medicineKey, medicineName, dose, taken } = parsed.data;
  const memberId = normalizeMemberId(parsed.data.memberId);
  const now = new Date();
  const { doseLogs } = await getCollections();
  await doseLogs.updateOne(
    {
      userId: auth.user.id,
      dateKey,
      medicineKey,
      ...(memberId === "self" ? mongoMemberFilter("self") : { memberId }),
    },
    {
      $set: {
        userId: auth.user.id,
        memberId,
        dateKey,
        medicineKey,
        medicineName,
        dose,
        taken,
        updatedAt: now,
      },
    },
    { upsert: true }
  );

  return json({
    dose: {
      memberId,
      dateKey,
      medicineKey,
      medicineName,
      dose,
      taken,
      updatedAt: now.toISOString(),
    },
  });
});
