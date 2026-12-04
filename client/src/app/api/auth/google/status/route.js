import { getConfig } from "@/server/config.js";
import { json, withHandler } from "@/server/http.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async () => {
  const { google } = getConfig();
  return json({ enabled: google.enabled });
});
