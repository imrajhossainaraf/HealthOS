import { requireAuth } from "@/server/auth";
import { getCollections } from "@/server/db";
import { checkRateLimit } from "@/server/ratelimit";
import { json, parseBody, withHandler } from "@/server/http";
import { hospitalBedReportSchema } from "@/server/validation";
import { NOAKHALI_HOSPITAL_MAP } from "@/lib/noakhaliHospitals";

/**
 * GET /api/noakhali-hospitals/beds
 * Public read:
 * - Default: returns `{ reportsById, updatedAt }` with the latest live/crowd report per hospitalId.
 * - With `?hospitalId=<id>`: also returns `history` (last 5 updates) for that facility.
 */
export const GET = withHandler(async (request) => {
  const limited = checkRateLimit(request, "api");
  if (limited) return limited;

  const { hospitalBedReports } = await getCollections();
  const { searchParams } = new URL(request.url);
  const hospitalId = String(searchParams.get("hospitalId") || "").trim();

  const pipeline = [
    { $sort: { updatedAt: -1 } },
    { $group: { _id: "$hospitalId", latest: { $first: "$$ROOT" } } },
  ];

  const latestDocs = await hospitalBedReports.aggregate(pipeline).toArray();
  const reportsById = {};
  for (const row of latestDocs) {
    const doc = row?.latest;
    if (!doc || !row._id) continue;
    reportsById[row._id] = {
      id: doc._id.toString(),
      hospitalId: doc.hospitalId,
      status: doc.status,
      generalAvailable: doc.generalAvailable ?? null,
      cabinAvailable: doc.cabinAvailable ?? null,
      icuAvailable: doc.icuAvailable ?? null,
      note: doc.note || "",
      reporterRole: doc.reporterRole || "patient_family",
      reporterName: doc.reporterName || "Community Reporter",
      updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : doc.updatedAt,
    };
  }

  let history = undefined;
  if (hospitalId && NOAKHALI_HOSPITAL_MAP[hospitalId]) {
    const recent = await hospitalBedReports
      .find({ hospitalId })
      .sort({ updatedAt: -1 })
      .limit(5)
      .toArray();
    history = recent.map((doc) => ({
      id: doc._id.toString(),
      hospitalId: doc.hospitalId,
      status: doc.status,
      generalAvailable: doc.generalAvailable ?? null,
      cabinAvailable: doc.cabinAvailable ?? null,
      icuAvailable: doc.icuAvailable ?? null,
      note: doc.note || "",
      reporterRole: doc.reporterRole || "patient_family",
      reporterName: doc.reporterName || "Community Reporter",
      updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : doc.updatedAt,
    }));
  }

  return json({
    reportsById,
    ...(history !== undefined ? { history } : {}),
  });
});

/**
 * POST /api/noakhali-hospitals/beds
 * Authenticated community / hospital staff seat & bed status update.
 */
export const POST = withHandler(async (request) => {
  const limited = checkRateLimit(request, "api");
  if (limited) return limited;

  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  const parsed = await parseBody(request, hospitalBedReportSchema);
  if (parsed.error) return parsed.error;

  const hospital = NOAKHALI_HOSPITAL_MAP[parsed.data.hospitalId];
  if (!hospital) {
    return json({ error: "Unknown Noakhali/Sonaimuri hospital" }, { status: 400 });
  }

  const now = new Date();
  const doc = {
    hospitalId: parsed.data.hospitalId,
    status: parsed.data.status,
    generalAvailable:
      parsed.data.generalAvailable === undefined ? null : parsed.data.generalAvailable,
    cabinAvailable:
      parsed.data.cabinAvailable === undefined ? null : parsed.data.cabinAvailable,
    icuAvailable:
      parsed.data.icuAvailable === undefined ? null : parsed.data.icuAvailable,
    note: parsed.data.note || "",
    reporterRole: parsed.data.reporterRole,
    reporterName: auth.user?.name || "HealthORE Member",
    reporterUserId: auth.userId,
    updatedAt: now,
  };

  const { hospitalBedReports } = await getCollections();
  const inserted = await hospitalBedReports.insertOne(doc);

  return json(
    {
      report: {
        id: inserted.insertedId.toString(),
        hospitalId: doc.hospitalId,
        status: doc.status,
        generalAvailable: doc.generalAvailable,
        cabinAvailable: doc.cabinAvailable,
        icuAvailable: doc.icuAvailable,
        note: doc.note,
        reporterRole: doc.reporterRole,
        reporterName: doc.reporterName,
        updatedAt: now.toISOString(),
      },
    },
    { status: 201 }
  );
});
