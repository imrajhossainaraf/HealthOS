import bcrypt from "bcryptjs";
import { attachSessionCookie, requireAuth, signToken } from "@/server/auth.js";
import { getCollections, publicUser } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { checkRateLimit } from "@/server/ratelimit.js";
import { changePasswordSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request) => {
  const rl = await checkRateLimit(request, "auth");
  if (!rl.ok) return rl.response;

  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, changePasswordSchema);
  if (!parsed.ok) return parsed.response;

  const { currentPassword, newPassword } = parsed.data;
  const doc = auth.userDoc;

  if (doc.passwordHash) {
    const ok = await bcrypt.compare(currentPassword || "", doc.passwordHash);
    if (!ok) return json({ error: "Current password is incorrect" }, { status: 401 });
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  const { users } = await getCollections();
  const row = await users.findOneAndUpdate(
    { _id: doc._id },
    {
      $set: { passwordHash },
      $inc: { tokenVersion: 1 },
    },
    { returnDocument: "after" }
  );
  const updated = row?.value ?? row;
  const user = publicUser(updated);
  const token = signToken(user, updated.tokenVersion ?? 0);
  return attachSessionCookie(json({ token, user }), token);
});
