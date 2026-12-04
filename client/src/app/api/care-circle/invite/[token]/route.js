import { json, withHandler } from "@/server/http.js";
import { getCareInviteByToken } from "@/server/services/publicReads.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async (_request, { params }) => {
  const { token } = await params;
  const result = await getCareInviteByToken(token);
  if (!result.ok) {
    return json({ error: result.error }, { status: result.status });
  }
  return json({ invite: result.invite });
});
