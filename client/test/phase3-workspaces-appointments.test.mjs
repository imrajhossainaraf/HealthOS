import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import { spawn } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

process.env.NODE_ENV = "test";
process.env.APP_ENV = "test";
process.env.MONGODB_DB = "healthos_phase3_test";
process.env.JWT_SECRET = "test-secret-for-healthos-phase3-32-chars-min";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLIENT_ROOT = resolve(__dirname, "..");

const { getDb, getCollections, closeDb } = await import("../src/server/db.js");
const { ensureIndexes } = await import("../scripts/ensure-indexes.mjs");

let childProc;
let baseUrl;
let db;
const serverLogs = [];

function getFreePort() {
  return new Promise((resolvePort, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolvePort(port));
    });
  });
}

async function waitForHealth(url, timeoutMs = 45_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/api/health`);
      if (res.ok) return;
    } catch {
      /* booting */
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  throw new Error(
    `Next.js test server did not become ready.\nLogs:\n${serverLogs.slice(-30).join("")}`
  );
}

async function api(path, { method = "GET", body, token } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, json, headers: res.headers };
}

async function createVerifiedUser({ email, name }) {
  const reg = await api("/api/auth/register", {
    method: "POST",
    body: { email, password: "Password123!", name },
  });
  assert.equal(reg.status, 201);
  const ver = await api("/api/auth/verify-otp", {
    method: "POST",
    body: { email, code: reg.json.devCode },
  });
  assert.equal(ver.status, 200);
  return { token: ver.json.token, user: ver.json.user };
}

function futureDateKey(daysAhead = 3) {
  const d = new Date(Date.now() + daysAhead * 86_400_000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return { dateKey: `${y}-${m}-${day}`, dayOfWeek: d.getUTCDay() };
}

before(async () => {
  db = await getDb();
  await db.dropDatabase();
  await ensureIndexes(db);

  const port = await getFreePort();
  baseUrl = `http://127.0.0.1:${port}`;

  const nextBin = resolve(CLIENT_ROOT, "node_modules/next/dist/bin/next");
  childProc = spawn(process.execPath, [nextBin, "dev", "-H", "127.0.0.1", "-p", String(port)], {
    cwd: CLIENT_ROOT,
    env: {
      ...process.env,
      NODE_ENV: "development",
      APP_ENV: "test",
      NEXT_DIST_DIR: ".next-test-phase3",
      MONGODB_DB: "healthos_phase3_test",
      JWT_SECRET: "test-secret-for-healthos-phase3-32-chars-min",
      GOOGLE_PLACES_API_KEY: "",
      GEOAPIFY_API_KEY: "",
      PLACES_PROVIDER: "auto",
      BREVO_API_KEY: "",
      SMTP_USER: "",
      SMTP_PASS: "",
      OPENROUTER_API_KEY: "",
      UPSTASH_REDIS_REST_URL: "",
      QSTASH_TOKEN: "",
      PUSHER_APP_ID: "",
      NEXT_TELEMETRY_DISABLED: "1",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  childProc.stdout.on("data", (d) => serverLogs.push(d.toString()));
  childProc.stderr.on("data", (d) => serverLogs.push(d.toString()));

  await waitForHealth(baseUrl);
});

after(async () => {
  if (childProc && !childProc.killed) {
    childProc.kill("SIGTERM");
    await new Promise((r) => setTimeout(r, 500));
    if (!childProc.killed) childProc.kill("SIGKILL");
  }
  if (db) {
    await db.dropDatabase().catch(() => {});
  }
  await closeDb();
});

test("Phase3.1: Per-member isolation across vitals, doseLogs, medicalDocuments, and 24h summaries", async () => {
  const { token, user } = await createVerifiedUser({
    email: "family-isolation@example.com",
    name: "Household Head",
  });

  // Insert legacy vital without memberId directly into Mongo to verify backward compatibility with "self"
  const { vitals } = await getCollections();
  await vitals.insertOne({
    userId: user.id,
    type: "hr",
    value: 72,
    unit: "bpm",
    context: "resting",
    risk: "normal",
    riskReason: "",
    recordedAt: new Date(),
    createdAt: new Date(),
  });

  // Log a vital for family member "fam-mom"
  const momVital = await api("/api/vitals", {
    method: "POST",
    token,
    body: { memberId: "fam-mom", type: "bp", systolic: 142, diastolic: 92 },
  });
  assert.equal(momVital.status, 201);
  assert.equal(momVital.json.vital.memberId, "fam-mom");

  // Querying self returns legacy HR vital, NOT fam-mom BP
  const selfVitals = await api("/api/vitals?memberId=self", { token });
  assert.equal(selfVitals.status, 200);
  assert.equal(selfVitals.json.vitals.length, 1);
  assert.equal(selfVitals.json.vitals[0].type, "hr");

  // Querying fam-mom returns only fam-mom BP
  const momVitals = await api("/api/vitals?memberId=fam-mom", { token });
  assert.equal(momVitals.status, 200);
  assert.equal(momVitals.json.vitals.length, 1);
  assert.equal(momVitals.json.vitals[0].type, "bp");

  // Dose logs isolated per member
  await api("/api/vitals/doses", {
    method: "POST",
    token,
    body: {
      memberId: "self",
      dateKey: "2026-12-20",
      medicineKey: "rx1:med1",
      medicineName: "Vitamin D",
      taken: true,
    },
  });
  await api("/api/vitals/doses", {
    method: "POST",
    token,
    body: {
      memberId: "fam-mom",
      dateKey: "2026-12-20",
      medicineKey: "rx2:med2",
      medicineName: "Losartan",
      taken: true,
    },
  });
  const selfDoses = await api("/api/vitals/doses?date=2026-12-20&memberId=self", { token });
  const momDoses = await api("/api/vitals/doses?date=2026-12-20&memberId=fam-mom", { token });
  assert.equal(selfDoses.json.doses.length, 1);
  assert.equal(selfDoses.json.doses[0].medicineName, "Vitamin D");
  assert.equal(momDoses.json.doses.length, 1);
  assert.equal(momDoses.json.doses[0].medicineName, "Losartan");

  // Medical documents isolated per member
  await api("/api/medical-documents", {
    method: "POST",
    token,
    body: { memberId: "fam-mom", title: "Mom Echo Report", category: "Imaging" },
  });
  const selfDocs = await api("/api/medical-documents?memberId=self", { token });
  const momDocs = await api("/api/medical-documents?memberId=fam-mom", { token });
  assert.equal(selfDocs.json.documents.length, 0);
  assert.equal(momDocs.json.documents.length, 1);
  assert.equal(momDocs.json.documents[0].title, "Mom Echo Report");

  // 24h Doctor Summary scoped to memberId vitals
  const momSummary = await api("/api/summaries", {
    method: "POST",
    token,
    body: {
      memberId: "fam-mom",
      memberName: "Mom",
      profile: { name: "Mom", bloodGroup: "A+", allergies: ["Sulfa"] },
      prescriptions: [],
      includeVitals: true,
    },
  });
  assert.equal(momSummary.status, 201);
  assert.equal(momSummary.json.summary.vitals.length, 1);
  assert.equal(momSummary.json.summary.vitals[0].type, "bp");
});

test("Phase3.2: Doctor Registration, Directory Search, Slot Booking, 409 Double-Book Guard & Status Transitions", async () => {
  const { token: docToken } = await createVerifiedUser({
    email: "doctor-user@example.com",
    name: "Dr. Ayesha Karim",
  });
  const { token: patToken } = await createVerifiedUser({
    email: "patient-user@example.com",
    name: "Patient Tariq",
  });

  const { dateKey, dayOfWeek } = futureDateKey(3);

  // Register as doctor
  const reg = await api("/api/doctors", {
    method: "POST",
    token: docToken,
    body: {
      fullName: "Dr. Ayesha Karim",
      specialty: "Cardiologist",
      qualifications: "MBBS, MD (Cardiology)",
      licenseNumber: "BMDC-5512",
      experienceYears: 9,
      consultationModes: ["in_person", "online"],
      feeBdt: 1000,
      chamberName: "Heart Care Clinic",
      area: "Dhanmondi",
      lat: 23.7465,
      lng: 90.376,
      slotDurationMin: 30,
      weeklySchedule: [
        { dayOfWeek, startTime: "10:00", endTime: "11:30", mode: "both" },
      ],
    },
  });
  assert.equal(reg.status, 201);
  const doctorId = reg.json.doctor.id;
  assert.equal(reg.json.doctor.verificationStatus, "registered");

  // Duplicate registration rejected (409)
  const dupReg = await api("/api/doctors", {
    method: "POST",
    token: docToken,
    body: {
      fullName: "Dr. Ayesha Karim",
      specialty: "Cardiologist",
      area: "Dhanmondi",
      consultationModes: ["in_person"],
    },
  });
  assert.equal(dupReg.status, 409);

  // Directory search finds the registered doctor
  const dir = await api("/api/doctors?specialty=Cardiologist&area=Dhanmondi");
  assert.equal(dir.status, 200);
  assert.ok(dir.json.doctors.some((d) => d.id === doctorId));

  // Fetch slots for target future date
  const slotRes = await api(`/api/doctors/${doctorId}?date=${dateKey}`);
  assert.equal(slotRes.status, 200);
  assert.equal(slotRes.json.slots.length, 3);
  assert.equal(slotRes.json.slots[0].startTime, "10:00");

  // Patient books 10:00 slot for family member "fam-dad"
  const book = await api("/api/appointments", {
    method: "POST",
    token: patToken,
    body: {
      doctorId,
      dateKey,
      startTime: "10:00",
      mode: "online",
      memberId: "fam-dad",
      patientName: "Dad",
      patientRelation: "Parent",
      reason: "Routine BP review",
    },
  });
  assert.equal(book.status, 201);
  const apptId = book.json.appointment.id;
  assert.equal(book.json.appointment.status, "pending");

  // Double-booking exact same slot fails with 409 Conflict
  const doubleBook = await api("/api/appointments", {
    method: "POST",
    token: patToken,
    body: {
      doctorId,
      dateKey,
      startTime: "10:00",
      mode: "in_person",
      memberId: "self",
      patientName: "Patient Tariq",
    },
  });
  assert.equal(doubleBook.status, 409);

  // Patient cannot confirm own appointment (403)
  const patConfirm = await api(`/api/appointments/${apptId}`, {
    method: "PATCH",
    token: patToken,
    body: { status: "confirmed" },
  });
  assert.equal(patConfirm.status, 403);

  // Doctor confirms appointment & adds telehealth link
  const docConfirm = await api(`/api/appointments/${apptId}`, {
    method: "PATCH",
    token: docToken,
    body: {
      status: "confirmed",
      meetingLink: "https://meet.example.com/room-123",
      doctorNotes: "Keep morning BP readings ready",
    },
  });
  assert.equal(docConfirm.status, 200);
  assert.equal(docConfirm.json.appointment.status, "confirmed");
  assert.equal(docConfirm.json.appointment.meetingLink, "https://meet.example.com/room-123");

  // Doctor completes appointment
  const docComplete = await api(`/api/appointments/${apptId}`, {
    method: "PATCH",
    token: docToken,
    body: { status: "completed" },
  });
  assert.equal(docComplete.status, 200);
  assert.equal(docComplete.json.appointment.status, "completed");

  // Notifications delivered to both doctor (booking request) and patient (confirmed/completed)
  await new Promise((r) => setTimeout(r, 150));
  const docNotifs = await api("/api/notifications", { token: docToken });
  const patNotifs = await api("/api/notifications", { token: patToken });
  assert.ok(docNotifs.json.notifications.some((n) => n.category === "appointment"));
  assert.ok(patNotifs.json.notifications.some((n) => n.category === "appointment"));
});

test("Phase3.3: Keyless Places status & new workspace routes respond cleanly", async () => {
  const status = await api("/api/places/status");
  assert.equal(status.status, 200);
  assert.equal(status.json.configured, true);
  assert.equal(status.json.provider, "osm");
  assert.equal(status.json.googleConfigured, false);
  assert.equal(status.json.geoapifyConfigured, false);

  for (const route of ["/first-aid", "/appointments", "/family/self"]) {
    const res = await fetch(`${baseUrl}${route}`);
    assert.equal(res.status, 200, `${route} should render 200`);
  }
});
