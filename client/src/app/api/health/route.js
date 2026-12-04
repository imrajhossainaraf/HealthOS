import { getDb } from "@/server/db.js";
import { json, withHandler } from "@/server/http.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async (request) => {
  const deep = request.nextUrl.searchParams.get("deep") === "1";
  if (deep) {
    const db = await getDb();
    await db.command({ ping: 1 });
  }
  return json({
    status: "ok",
    service: "HealthOS API",
    time: new Date().toISOString(),
  });
});
