import { requireAuth } from "@/server/auth.js";
import { DEFAULT_CARD_PRIVACY, ensureUserTokens, getCollections } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { cardPrivacySchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const PUT = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, cardPrivacySchema);
  if (!parsed.ok) return parsed.response;

  const doc = await ensureUserTokens(auth.userDoc);
  const nextPrivacy = {
    ...DEFAULT_CARD_PRIVACY,
    ...(doc.cardPrivacy || {}),
    ...parsed.data,
  };
  const { users } = await getCollections();
  await users.updateOne({ _id: doc._id }, { $set: { cardPrivacy: nextPrivacy } });
  return json({ cardPrivacy: nextPrivacy });
});
