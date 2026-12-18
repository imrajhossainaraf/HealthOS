import { mongoMemberFilter, normalizeMemberId } from "@/lib/memberScope.js";
import { requireAuth } from "@/server/auth.js";
import { getCollections } from "@/server/db.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { medicalDocumentSchema } from "@/server/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_DOCS_PER_USER = 60;

function toClientDoc(row) {
  return {
    id: row._id?.toString(),
    memberId: normalizeMemberId(row.memberId),
    title: row.title || "Medical Document",
    category: row.category || "Other",
    date: row.date || "",
    provider: row.provider || "",
    summary: row.summary || "",
    fileName: row.fileName || "",
    mimeType: row.mimeType || "",
    hasFile: Boolean(row.hasFile ?? row.fileDataUrl),
    createdAt:
      row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
  };
}

export const GET = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const memberIdParam = request.nextUrl.searchParams.get("memberId");
  const { medicalDocuments } = await getCollections();
  const rows = await medicalDocuments
    .find(
      {
        userId: auth.user.id,
        ...(memberIdParam ? mongoMemberFilter(memberIdParam) : {}),
      },
      { projection: { fileDataUrl: 0 } }
    )
    .sort({ createdAt: -1 })
    .limit(MAX_DOCS_PER_USER)
    .toArray();

  // Check file existence cleanly using a lightweight second projection or stored flag
  return json({
    documents: rows.map((r) => ({
      ...toClientDoc(r),
      hasFile: Boolean(r.hasFile),
    })),
  });
});

export const POST = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, medicalDocumentSchema);
  if (!parsed.ok) return parsed.response;

  const { medicalDocuments } = await getCollections();
  const count = await medicalDocuments.countDocuments({ userId: auth.user.id });
  if (count >= MAX_DOCS_PER_USER) {
    return json(
      { error: `Maximum ${MAX_DOCS_PER_USER} medical documents reached. Delete an older file first.` },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const memberId = normalizeMemberId(d.memberId);
  const now = new Date();
  const doc = {
    userId: auth.user.id,
    memberId,
    title: d.title,
    category: d.category,
    date: d.date || now.toISOString().slice(0, 10),
    provider: d.provider || "",
    summary: d.summary || "",
    fileName: d.fileName || "",
    mimeType: d.mimeType || "",
    fileDataUrl: d.fileDataUrl || "",
    hasFile: Boolean(d.fileDataUrl),
    createdAt: now,
  };

  const result = await medicalDocuments.insertOne(doc);
  return json(
    {
      document: {
        ...toClientDoc({ ...doc, _id: result.insertedId }),
        hasFile: doc.hasFile,
      },
    },
    { status: 201 }
  );
});
