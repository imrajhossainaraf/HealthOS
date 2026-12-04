import { json, withHandler } from "@/server/http.js";
import { getDoctorSummaryByToken } from "@/server/services/publicReads.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async (_request, { params }) => {
  const { token } = await params;
  const result = await getDoctorSummaryByToken(token);
  if (!result.ok) {
    return json({ error: result.error }, { status: result.status });
  }
  return json({ summary: result.summary });
});
