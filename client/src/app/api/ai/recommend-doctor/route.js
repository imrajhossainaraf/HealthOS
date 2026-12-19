import { recommendDoctorSpecialty } from "@/server/ai.js";
import { requireAuth } from "@/server/auth.js";
import { getCollections } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { checkRateLimit } from "@/server/ratelimit.js";
import { doctorToClient, resolveDoctorPhotos } from "@/server/services/appointments.js";
import { doctorRecommendSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 45;

const TIER_RANK = { primary: 0, secondary: 1, general: 2 };

// POST /api/ai/recommend-doctor — Signed-in hybrid symptom-to-doctor recommender + live bookable matches.
export const POST = withHandler(async (request) => {
  const rl = await checkRateLimit(request, "ai");
  if (!rl.ok) return rl.response;

  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, doctorRecommendSchema);
  if (!parsed.ok) return parsed.response;

  const input = parsed.data;
  const recommendation = await recommendDoctorSpecialty(input);

  const hasOrigin =
    typeof input.lat === "number" &&
    typeof input.lng === "number" &&
    Number.isFinite(input.lat) &&
    Number.isFinite(input.lng);

  const candidateSpecialties = [
    ...new Set([
      recommendation.primarySpecialty,
      ...(recommendation.secondarySpecialties || []),
      "General Physician",
    ]),
  ];

  const { doctors, users, documents } = await getCollections();
  const rawRows = await doctors
    .find({
      active: { $ne: false },
      specialty: { $in: candidateSpecialties },
    })
    .limit(40)
    .toArray();

  const rows = await resolveDoctorPhotos(rawRows, { users, documents });
  const list = rows
    .map((d) => {
      const clientDoc = doctorToClient(
        d,
        hasOrigin ? input.lat : null,
        hasOrigin ? input.lng : null
      );
      const matchTier =
        clientDoc.specialty === recommendation.primarySpecialty
          ? "primary"
          : (recommendation.secondarySpecialties || []).includes(clientDoc.specialty)
          ? "secondary"
          : "general";
      return { ...clientDoc, matchTier };
    })
    .sort((a, b) => {
      const tierDiff = (TIER_RANK[a.matchTier] ?? 9) - (TIER_RANK[b.matchTier] ?? 9);
      if (tierDiff !== 0) return tierDiff;
      if (a.distanceKm !== null && b.distanceKm !== null) return a.distanceKm - b.distanceKm;
      if (a.distanceKm !== null) return -1;
      if (b.distanceKm !== null) return 1;
      return 0;
    });

  return json({
    recommendation,
    matchingDoctors: list.slice(0, 6),
    totalMatches: list.length,
  });
});
