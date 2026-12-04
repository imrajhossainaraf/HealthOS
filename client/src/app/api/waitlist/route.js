import { getCollections } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { checkRateLimit } from "@/server/ratelimit.js";
import { waitlistSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request) => {
  const rl = await checkRateLimit(request, "waitlist");
  if (!rl.ok) return rl.response;

  const parsed = await parseBody(request, waitlistSchema);
  if (!parsed.ok) return parsed.response;

  const email = parsed.data.email.toLowerCase();
  const now = new Date();
  const { partnerWaitlist } = await getCollections();
  await partnerWaitlist.updateOne(
    { email },
    {
      $set: {
        organization: parsed.data.organization,
        orgType: parsed.data.orgType,
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true }
  );

  return json({ ok: true }, { status: 201 });
});
