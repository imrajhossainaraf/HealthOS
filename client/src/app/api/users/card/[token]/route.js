import { after } from "next/server";
import { getClientIp, json, withHandler } from "@/server/http.js";
import {
  getPublicCardByToken,
  recordCardScanAndNotify,
} from "@/server/services/publicReads.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async (request, { params }) => {
  const { token } = await params;
  const result = await getPublicCardByToken(token);
  if (!result.ok) {
    return json({ error: result.error }, { status: result.status });
  }

  const ip = getClientIp(request);
  after(async () => {
    await recordCardScanAndNotify(result.userId, ip, result.notifyOnScan);
  });

  return json({ card: result.card });
});
