import { NextResponse } from "next/server";
import { DEFAULT_CARD_PRIVACY, getCollections, toObjectId } from "@/server/db.js";
import { requireDoctorSession } from "@/server/doctorAuth.js";
import { json, withHandler } from "@/server/http.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SAFE_MIME = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

// GET /api/users/card/[token]/documents/[docId] — serves an authorized medical document
// attachment when scanning the patient's QR card (if showDocuments is enabled) or when
// signed into the patient's Doctor Portal.
export const GET = withHandler(async (request, { params }) => {
  const { token: rawToken, docId } = await params;
  const token = String(rawToken || "").trim();
  const oid = toObjectId(docId);
  if (!token || token.length < 16 || !oid) {
    return json({ error: "Document not found" }, { status: 404 });
  }

  const { users, medicalDocuments } = await getCollections();
  const user = await users.findOne({ publicCardToken: token });
  if (!user) return json({ error: "Card not found" }, { status: 404 });

  const privacy = { ...DEFAULT_CARD_PRIVACY, ...(user.cardPrivacy || {}) };
  const doctorAuth = await requireDoctorSession(request, token);
  const allowedPublic = Boolean(privacy.enabled && privacy.showDocuments);

  if (!allowedPublic && !doctorAuth.ok) {
    return json({ error: "Document access is restricted by patient" }, { status: 403 });
  }

  const doc = await medicalDocuments.findOne({ _id: oid, userId: user._id.toString() });
  if (!doc || !doc.fileDataUrl) {
    return json({ error: "Document attachment not found" }, { status: 404 });
  }

  const comma = doc.fileDataUrl.indexOf(",");
  if (comma === -1) return json({ error: "Corrupted attachment" }, { status: 500 });
  const header = doc.fileDataUrl.slice(0, comma);
  const mimeMatch = header.match(/^data:([^;]+);base64$/i);
  const mime = mimeMatch?.[1] || doc.mimeType || "application/octet-stream";
  if (!SAFE_MIME.has(mime)) return json({ error: "Unsupported file type" }, { status: 400 });

  const buf = Buffer.from(doc.fileDataUrl.slice(comma + 1), "base64");
  const safeName = (doc.fileName || doc.title || "medical-document").replace(/[^a-zA-Z0-9._-]/g, "_");

  return new NextResponse(buf, {
    status: 200,
    headers: {
      "Content-Type": mime,
      "Content-Disposition": `inline; filename="${safeName}"`,
      "Cache-Control": "private, max-age=120",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
