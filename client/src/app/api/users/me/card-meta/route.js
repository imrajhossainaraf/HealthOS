import { requireAuth } from "@/server/auth.js";
import { DEFAULT_CARD_PRIVACY, ensureUserTokens } from "@/server/db.js";
import { json, withHandler } from "@/server/http.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const doc = await ensureUserTokens(auth.userDoc);
  return json({
    publicCardToken: doc.publicCardToken,
    panicToken: doc.panicToken,
    cardPrivacy: { ...DEFAULT_CARD_PRIVACY, ...(doc.cardPrivacy || {}) },
  });
});
