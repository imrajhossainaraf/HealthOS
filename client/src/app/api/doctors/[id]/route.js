import { getCollections, toObjectId } from "@/server/db.js";
import { json, withHandler } from "@/server/http.js";
import {
  doctorToClient,
  generateSlotsForDate,
  getTodayDateKey,
  resolveDoctorPhotos,
} from "@/server/services/appointments.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async (request, { params }) => {
  const { id } = await params;
  const oid = toObjectId(id);
  if (!oid) return json({ error: "Invalid doctor id" }, { status: 400 });

  const rawDate = request.nextUrl.searchParams.get("date");
  const dateKey =
    typeof rawDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
      ? rawDate
      : getTodayDateKey();

  const { doctors, appointments, users, documents } = await getCollections();
  const rawDoctor = await doctors.findOne({ _id: oid, active: { $ne: false } });
  if (!rawDoctor) return json({ error: "Doctor not found" }, { status: 404 });
  const [doctor] = await resolveDoctorPhotos([rawDoctor], { users, documents });

  const existing = await appointments
    .find(
      {
        doctorId: oid.toString(),
        dateKey,
        status: { $in: ["pending", "confirmed"] },
      },
      { projection: { startTime: 1 } }
    )
    .toArray();
  const bookedSet = new Set(existing.map((a) => a.startTime));
  const slots = generateSlotsForDate(doctor, dateKey, bookedSet);

  return json({
    doctor: doctorToClient(doctor),
    dateKey,
    slots,
  });
});
