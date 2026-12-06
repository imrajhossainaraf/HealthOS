import bcrypt from "bcryptjs";
import { requireAuth } from "@/server/auth.js";
import { ensureUserTokens, getCollections } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { doctorAccessUpdateSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const doc = await ensureUserTokens(auth.userDoc);
  return json({
    configured: Boolean(doc.doctorAccessPasswordHash),
    enabled: Boolean(doc.doctorAccessPasswordHash && doc.doctorPortalEnabled !== false),
    updatedAt:
      doc.doctorPasswordUpdatedAt instanceof Date
        ? doc.doctorPasswordUpdatedAt.toISOString()
        : doc.doctorPasswordUpdatedAt || null,
    publicCardToken: doc.publicCardToken,
  });
});

export const PUT = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, doctorAccessUpdateSchema);
  if (!parsed.ok) return parsed.response;

  const doc = await ensureUserTokens(auth.userDoc);
  const { users } = await getCollections();
  const patch = {};
  let incVersion = false;

  if (parsed.data.password !== undefined) {
    patch.doctorAccessPasswordHash = await bcrypt.hash(parsed.data.password, 10);
    patch.doctorPasswordUpdatedAt = new Date();
    patch.doctorPortalEnabled = parsed.data.enabled ?? true;
    incVersion = true;
  } else if (parsed.data.enabled !== undefined) {
    if (parsed.data.enabled && !doc.doctorAccessPasswordHash) {
      return json(
        { error: "Set a Doctor Access Password before enabling the Doctor Portal." },
        { status: 400 }
      );
    }
    patch.doctorPortalEnabled = parsed.data.enabled;
    if (!parsed.data.enabled) incVersion = true;
  }

  if (parsed.data.revokeSessions) {
    incVersion = true;
  }

  const updateOp = {};
  if (Object.keys(patch).length > 0) updateOp.$set = patch;
  if (incVersion) updateOp.$inc = { doctorTokenVersion: 1 };

  const updated = await users.findOneAndUpdate({ _id: doc._id }, updateOp, {
    returnDocument: "after",
  });
  const nextDoc = updated?.value ?? updated ?? doc;

  return json({
    ok: true,
    configured: Boolean(nextDoc.doctorAccessPasswordHash),
    enabled: Boolean(nextDoc.doctorAccessPasswordHash && nextDoc.doctorPortalEnabled !== false),
    updatedAt:
      nextDoc.doctorPasswordUpdatedAt instanceof Date
        ? nextDoc.doctorPasswordUpdatedAt.toISOString()
        : nextDoc.doctorPasswordUpdatedAt || null,
    publicCardToken: nextDoc.publicCardToken,
  });
});

export const DELETE = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { users } = await getCollections();
  await users.updateOne(
    { _id: auth.userDoc._id },
    {
      $unset: { doctorAccessPasswordHash: "", doctorPasswordUpdatedAt: "" },
      $set: { doctorPortalEnabled: false },
      $inc: { doctorTokenVersion: 1 },
    }
  );
  return json({ ok: true, configured: false, enabled: false });
});
