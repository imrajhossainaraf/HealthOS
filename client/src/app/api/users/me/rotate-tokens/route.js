import { requireAuth } from "@/server/auth.js";
import {
  DEFAULT_CARD_PRIVACY,
  ensureUserTokens,
  getCollections,
  newRandomToken,
} from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { rotateTokensSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, rotateTokensSchema, { allowEmpty: true });
  if (!parsed.ok) return parsed.response;

  const doc = await ensureUserTokens(auth.userDoc);
  const { target } = parsed.data;
  const patch = {};
  if (target === "card" || target === "both") patch.publicCardToken = newRandomToken();
  if (target === "panic" || target === "both") patch.panicToken = newRandomToken();

  const { users } = await getCollections();
  await users.updateOne({ _id: doc._id }, { $set: patch });

  return json({
    publicCardToken: patch.publicCardToken || doc.publicCardToken,
    panicToken: patch.panicToken || doc.panicToken,
    cardPrivacy: { ...DEFAULT_CARD_PRIVACY, ...(doc.cardPrivacy || {}) },
  });
});
