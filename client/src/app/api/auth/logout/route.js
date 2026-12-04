import { clearSessionCookie } from "@/server/auth.js";
import { json, withHandler } from "@/server/http.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async () => {
  return clearSessionCookie(json({ ok: true }));
});
