import "server-only";
import { NextResponse } from "next/server";
import { getConfig } from "./config.js";

export const DEFAULT_MAX_BODY_BYTES = 512 * 1024; // 512 KB
export const RX_SCAN_MAX_BODY_BYTES = 4_200_000; // safely under Vercel's 4.5 MB cap

export function json(data, init = {}) {
  return NextResponse.json(data, init);
}

export function getClientIp(request) {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "127.0.0.1";
}

/**
 * Safely parse a JSON body while enforcing a hard byte limit (returns 413 if
 * exceeded and 400 on malformed JSON).
 */
export async function readJson(request, { maxBytes = DEFAULT_MAX_BODY_BYTES, allowEmpty = false } = {}) {
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return {
      ok: false,
      response: json({ error: "Payload too large" }, { status: 413 }),
    };
  }

  let rawText = "";
  try {
    if (request.body) {
      const reader = request.body.getReader();
      const chunks = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => {});
          return {
            ok: false,
            response: json({ error: "Payload too large" }, { status: 413 }),
          };
        }
        chunks.push(value);
      }
      const merged = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      rawText = new TextDecoder().decode(merged);
    } else {
      rawText = await request.text();
      if (Buffer.byteLength(rawText, "utf8") > maxBytes) {
        return {
          ok: false,
          response: json({ error: "Payload too large" }, { status: 413 }),
        };
      }
    }
  } catch {
    return {
      ok: false,
      response: json({ error: "Could not read request body" }, { status: 400 }),
    };
  }

  if (!rawText.trim()) {
    if (allowEmpty) return { ok: true, data: {} };
    return {
      ok: false,
      response: json({ error: "Request body is required" }, { status: 400 }),
    };
  }

  try {
    return { ok: true, data: JSON.parse(rawText) };
  } catch {
    return {
      ok: false,
      response: json({ error: "Invalid JSON payload" }, { status: 400 }),
    };
  }
}

/** Parse + validate JSON request body against a Zod schema. */
export async function parseBody(request, schema, opts = {}) {
  const parsed = await readJson(request, opts);
  if (!parsed.ok) return parsed;
  const result = schema.safeParse(parsed.data);
  if (!result.success) {
    return {
      ok: false,
      response: json(
        {
          error: "Validation failed",
          details: result.error.issues.map((i) => ({
            path: i.path.join("."),
            message: i.message,
          })),
        },
        { status: 400 }
      ),
    };
  }
  return { ok: true, data: result.data };
}

/** Standard error-handling wrapper for App Router Route Handlers. */
export function withHandler(handler) {
  return async (request, context) => {
    try {
      return await handler(request, context);
    } catch (err) {
      console.error("[api error]", err);
      const { isProd } = getConfig();
      const status = typeof err?.status === "number" ? err.status : 500;
      return json(
        { error: isProd ? "Internal server error" : String(err?.message || err) },
        { status }
      );
    }
  };
}
