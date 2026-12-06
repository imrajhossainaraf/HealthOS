import { NextResponse } from "next/server";
import { requireAuth } from "@/server/auth.js";
import { getCollections, toObjectId } from "@/server/db.js";
import { json, withHandler } from "@/server/http.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SAFE_MIME = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

export const GET = withHandler(async (request, { params }) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const oid = toObjectId(id);
  if (!oid) return json({ error: "Invalid document id" }, { status: 400 });

  const { medicalDocuments } = await getCollections();
  const doc = await medicalDocuments.findOne({ _id: oid, userId: auth.user.id });
  if (!doc) return json({ error: "Document not found" }, { status: 404 });
  if (!doc.fileDataUrl) return json({ error: "No attachment on this document" }, { status: 404 });

  const comma = doc.fileDataUrl.indexOf(",");
  if (comma === -1) return json({ error: "Corrupted file data" }, { status: 500 });
  const header = doc.fileDataUrl.slice(0, comma);
  const mimeMatch = header.match(/^data:([^;]+);base64$/i);
  const mime = mimeMatch?.[1] || doc.mimeType || "application/octet-stream";
  if (!SAFE_MIME.has(mime)) return json({ error: "Unsupported file type" }, { status: 400 });

  const buf = Buffer.from(doc.fileDataUrl.slice(comma + 1), "base64");
  const safeName = (doc.fileName || doc.title || "document").replace(/[^a-zA-Z0-9._-]/g, "_");
  return new NextResponse(buf, {
    status: 200,
    headers: {
      "Content-Type": mime,
      "Content-Disposition": `inline; filename="${safeName}"`,
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
});

export const DELETE = withHandler(async (request, { params }) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const oid = toObjectId(id);
  if (!oid) return json({ error: "Invalid document id" }, { status: 400 });

  const { medicalDocuments } = await getCollections();
  const res = await medicalDocuments.deleteOne({ _id: oid, userId: auth.user.id });
  if (res.deletedCount === 0) {
    return json({ error: "Document not found" }, { status: 404 });
  }
  return json({ ok: true, id });
});
