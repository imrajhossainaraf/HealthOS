import { NextResponse } from "next/server";
import { mongoMemberFilter } from "@/lib/memberScope.js";
import { requireAuth } from "@/server/auth.js";
import { getCollections, toObjectId } from "@/server/db.js";
import { json, withHandler } from "@/server/http.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SAFE_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

export const GET = withHandler(async (request, { params }) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { id, docId } = await params;
  const membershipOid = toObjectId(id);
  const docOid = toObjectId(docId);
  if (!membershipOid || !docOid) {
    return json({ error: "Document not found" }, { status: 404 });
  }

  const uid = auth.user.id;
  const { careMemberships, medicalDocuments } = await getCollections();

  const membership = await careMemberships.findOne({
    _id: membershipOid,
    $or: [{ ownerUserId: uid }, { memberUserId: uid }],
  });
  if (!membership) {
    return json({ error: "Care Circle member not found" }, { status: 404 });
  }

  const peerUserId =
    membership.ownerUserId === uid ? membership.memberUserId : membership.ownerUserId;

  const doc = await medicalDocuments.findOne({
    _id: docOid,
    userId: peerUserId,
    ...mongoMemberFilter("self"),
  });
  if (!doc || !doc.fileDataUrl) {
    return json({ error: "Document attachment not found" }, { status: 404 });
  }

  const comma = doc.fileDataUrl.indexOf(",");
  if (comma === -1) return json({ error: "Corrupted attachment" }, { status: 500 });

  const header = doc.fileDataUrl.slice(0, comma);
  const mimeMatch = header.match(/^data:([^;]+);base64$/i);
  const mime = mimeMatch?.[1] || doc.mimeType || "application/octet-stream";
  if (!SAFE_MIME.has(mime)) {
    return json({ error: "Unsupported file type" }, { status: 400 });
  }

  const buf = Buffer.from(doc.fileDataUrl.slice(comma + 1), "base64");
  const safeName = (doc.fileName || doc.title || "medical-document").replace(
    /[^a-zA-Z0-9._-]/g,
    "_"
  );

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
