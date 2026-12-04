import { after } from "next/server";
import { requireAuth } from "@/server/auth.js";
import { json, parseBody, withHandler } from "@/server/http.js";
import { volunteerPresenceSchema } from "@/server/validation.js";
import {
  broadcastVolunteers,
  removeVolunteerPresence,
  setVolunteerPresence,
} from "@/server/realtime.js";
import { rememberUserLocation } from "@/server/sos.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request) => {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseBody(request, volunteerPresenceSchema);
  if (!parsed.ok) return parsed.response;

  const { online, lat, lng } = parsed.data;
  if (online) {
    await setVolunteerPresence({
      userId: auth.user.id,
      name: auth.user.name || "Volunteer",
      email: auth.user.email || "",
      lat,
      lng,
    });
    after(async () => {
      await rememberUserLocation(auth.user.id, lat, lng);
      await broadcastVolunteers();
    });
  } else {
    await removeVolunteerPresence(auth.user.id);
    after(async () => {
      await broadcastVolunteers();
    });
  }

  return json({ ok: true, online });
});
