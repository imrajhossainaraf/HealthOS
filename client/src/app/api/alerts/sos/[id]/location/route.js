import { after } from "next/server";
import { requireAuth } from "@/server/auth.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { updateSosLocation } from "@/server/sos.js";
import { sosLocationUpdateSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// PATCH /api/alerts/sos/[id]/location — owner-only live GPS update while SOS is active.
export const PATCH = withHandler(async (request, { params }) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, sosLocationUpdateSchema);
  if (!parsed.ok) return parsed.response;

  const { id } = await params;
  const res = await updateSosLocation(id, auth.user.id, parsed.data);
  if (!res.ok) {
    return json({ error: res.error }, { status: res.status || 404 });
  }

  if (res.broadcastWork) {
    after(res.broadcastWork);
  }

  return json({ ok: true, location: res.location });
});
