import { requireAuth } from "@/server/auth.js";
import { json, withHandler } from "@/server/http.js";
import { authorizeChannel } from "@/server/realtime.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const contentType = request.headers.get("content-type") || "";
  let socketId = "";
  let channelName = "";

  if (contentType.includes("application/x-www-form-urlencoded")) {
    const text = await request.text();
    const params = new URLSearchParams(text);
    socketId = params.get("socket_id") || "";
    channelName = params.get("channel_name") || "";
  } else {
    let body = null;
    try {
      body = await request.json();
    } catch {
      return json({ error: "Invalid auth payload" }, { status: 400 });
    }
    socketId = String(body?.socket_id || "");
    channelName = String(body?.channel_name || "");
  }

  if (!socketId || !channelName) {
    return json({ error: "socket_id and channel_name are required" }, { status: 400 });
  }

  const authResponse = authorizeChannel(socketId, channelName, auth.user);
  if (!authResponse) {
    return json({ error: "Forbidden channel" }, { status: 403 });
  }
  return json(authResponse);
});
