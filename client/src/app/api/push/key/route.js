import { getConfig } from "@/server/config.js";
import { json, withHandler } from "@/server/http.js";
import { isPushEnabled } from "@/server/push.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async () => {
  const enabled = isPushEnabled();
  const { push } = getConfig();
  return json(
    { enabled, key: push.publicKey || null },
    { headers: { "Cache-Control": "public, max-age=3600" } }
  );
});
