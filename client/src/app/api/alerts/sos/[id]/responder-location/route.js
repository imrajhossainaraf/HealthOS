import { after } from "next/server";
import { requireAuth } from "@/server/auth.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { updateResponderLocation } from "@/server/sos.js";
import { sosResponderLocationSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// PATCH /api/alerts/sos/[id]/responder-location — accepted responder live GPS & arrival status updates.
export const PATCH = withHandler(async (request, { params }) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, sosResponderLocationSchema);
  if (!parsed.ok) return parsed.response;

  const { id } = await params;
  const res = await updateResponderLocation(id, auth.user.id, parsed.data);
  if (!res.ok) {
    return json({ error: res.error }, { status: res.status || 400 });
  }

  if (res.broadcastWork) {
    after(res.broadcastWork);
  }

  return json({ ok: true, responder: res.responder });
});
