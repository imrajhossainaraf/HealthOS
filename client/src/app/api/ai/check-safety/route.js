import { checkClinicalSafety } from "@/server/ai.js";
import { requireAuth } from "@/server/auth.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { safetyCheckSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, safetyCheckSchema);
  if (!parsed.ok) return parsed.response;

  return json(checkClinicalSafety(parsed.data));
});
