import test, { before, after } from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.MONGODB_DB = "healthos_test";
process.env.JWT_SECRET = "test-secret-for-healthos-phase2-32-chars-min";
process.env.INTERNAL_CRON_SECRET = "test-internal-secret-value";
process.env.SOS_STAGE2_MS = "100";
process.env.SOS_STAGE3_MS = "220";
process.env.UPSTASH_REDIS_REST_URL = "";
process.env.QSTASH_TOKEN = "";
process.env.PUSHER_APP_ID = "";

const { getDb, getCollections, closeDb } = await import("../src/server/db.js");
const {
  authorizeChannel,
  setVolunteerPresence,
  removeVolunteerPresence,
  listActiveVolunteers,
  clearTestEvents,
  getTestEvents,
} = await import("../src/server/realtime.js");
const {
  buildSosMedicalSnapshot,
  canViewSosAlert,
  cancelSosAlert,
  executeEscalationStage,
  runStage1,
  updateSosLocation,
  verifyEscalationRequest,
  clearAllLocalTimers,
} = await import("../src/server/sos.js");
const { syncMedicineReminders, fireMedicineReminder } = await import("../src/server/reminders.js");

before(async () => {
  const db = await getDb();
  await db.collection("volunteerPresence").deleteMany({});
  await db.collection("alerts").deleteMany({});
  await db.collection("careMemberships").deleteMany({});
  await db.collection("notifications").deleteMany({});
  await db.collection("medicineReminders").deleteMany({});
  await db.collection("doseLogs").deleteMany({});
  await db.collection("documents").deleteMany({ userId: /^phase2-/ });
  clearTestEvents();
});

after(async () => {
  clearAllLocalTimers();
  const db = await getDb();
  await db.collection("volunteerPresence").deleteMany({}).catch(() => {});
  await db.collection("alerts").deleteMany({}).catch(() => {});
  await db.collection("careMemberships").deleteMany({}).catch(() => {});
  await db.collection("notifications").deleteMany({}).catch(() => {});
  await db.collection("medicineReminders").deleteMany({}).catch(() => {});
  await db.collection("doseLogs").deleteMany({}).catch(() => {});
  await db.collection("documents").deleteMany({ userId: /^phase2-/ }).catch(() => {});
  await closeDb();
});

test("phase2: authorizeChannel enforces strict user isolation", () => {
  const user = { id: "userA", name: "Alice" };
  assert.ok(authorizeChannel("123.456", "private-authed", user));
  assert.ok(authorizeChannel("123.456", "private-user-userA", user));
  assert.equal(authorizeChannel("123.456", "private-user-userB", user), null);
  assert.equal(authorizeChannel("123.456", "presence-other", user), null);
  assert.equal(authorizeChannel("123.456", "private-authed", null), null);
});

test("phase2: volunteer presence rounds coordinates and never exposes email", async () => {
  await setVolunteerPresence({
    userId: "vol-1",
    name: "Responder One",
    email: "secret-responder@example.com",
    lat: 23.8123456,
    lng: 90.4123456,
  });

  const active = await listActiveVolunteers();
  const found = active.find((v) => v.userId === "vol-1");
  assert.ok(found);
  assert.equal(found.lat, 23.812);
  assert.equal(found.lng, 90.412);
  assert.equal(found.email, undefined);

  await removeVolunteerPresence("vol-1");
  const afterRemove = await listActiveVolunteers();
  assert.equal(afterRemove.some((v) => v.userId === "vol-1"), false);
});

test("phase2: executeEscalationStage advances 1->2->3 idempotently and skips cancelled alerts", async () => {
  const { alerts } = await getCollections();
  const ins = await alerts.insertOne({
    userId: "victim-1",
    victim: "Victim One",
    reason: "Test SOS",
    area: "Dhaka",
    lat: 23.81,
    lng: 90.41,
    stage: 1,
    status: "active",
    responders: [],
    createdAt: new Date(),
  });
  const alertId = ins.insertedId.toString();

  clearTestEvents();
  const s2 = await executeEscalationStage(alertId, 2, { radiusKm: 5 });
  assert.equal(s2.skipped, false);
  assert.equal(s2.stage, 2);

  // Replaying Stage 2 must be idempotent (skipped)
  const s2Replay = await executeEscalationStage(alertId, 2, { radiusKm: 5 });
  assert.equal(s2Replay.skipped, true);

  // Stage 3 advances and broadcasts sos:alert on private-authed
  const s3 = await executeEscalationStage(alertId, 3, { radiusKm: 5 });
  assert.equal(s3.skipped, false);
  assert.equal(s3.stage, 3);
  const events = getTestEvents();
  assert.ok(events.some((e) => e.channel === "private-authed" && e.event === "sos:alert"));

  // Deleted / cancelled alert is never escalated
  const ins2 = await alerts.insertOne({
    userId: "victim-2",
    victim: "Victim Two",
    reason: "Cancelled SOS",
    stage: 1,
    status: "cancelled",
    createdAt: new Date(),
  });
  const skipped = await executeEscalationStage(ins2.insertedId.toString(), 2);
  assert.equal(skipped.skipped, true);
});

test("phase2: verifyEscalationRequest rejects unsigned callbacks and accepts valid internal secret", async () => {
  const unsignedReq = new Request("http://localhost:3000/api/internal/sos/escalate", {
    method: "POST",
    body: JSON.stringify({ alertId: "x", stage: 2 }),
  });
  assert.equal(await verifyEscalationRequest(unsignedReq, "{}"), false);

  const signedReq = new Request("http://localhost:3000/api/internal/sos/escalate", {
    method: "POST",
    headers: { "x-internal-secret": "test-internal-secret-value" },
    body: JSON.stringify({ alertId: "x", stage: 2 }),
  });
  assert.equal(await verifyEscalationRequest(signedReq, "{}"), true);
});

test("phase2: runStage1 notifies linked Family Care Circle accounts even without profile/dependent emails", async () => {
  const { careMemberships } = await getCollections();
  await careMemberships.insertOne({
    ownerUserId: "circle-owner-1",
    memberUserId: "circle-peer-2",
    relation: "parent",
    role: "caregiver",
    createdAt: new Date(),
  });

  clearTestEvents();
  const reached = await runStage1("circle-owner-1", {
    id: "sos-test-1",
    victim: "Owner One",
    reason: "Medical emergency",
    area: "Dhaka",
  });

  assert.equal(reached, 1);
  const events = getTestEvents();
  assert.ok(
    events.some(
      (e) => e.channel === "private-user-circle-peer-2" && e.event === "alert:incoming"
    )
  );
});

test("phase2: cancelSosAlert marks status=cancelled, notifies alerted peers, and live location updates emit sos:location", async () => {
  const { alerts, notifications } = await getCollections();
  const ins = await alerts.insertOne({
    userId: "phase2-owner",
    victim: "Phase2 Owner",
    reason: "Chest Pain",
    area: "Gulshan",
    lat: 23.79,
    lng: 90.41,
    stage: 1,
    status: "active",
    notifiedUserIds: ["phase2-family-1"],
    responders: [{ userId: "phase2-resp-1", name: "Helper", at: new Date() }],
    createdAt: new Date(),
  });
  const alertId = ins.insertedId.toString();

  // Active SOS must be viewable by any signed-in user so it appears on every /emergency map
  const activeDoc = await alerts.findOne({ _id: ins.insertedId });
  assert.equal(await canViewSosAlert(activeDoc, "any-other-signed-in-user"), true);

  // Live location update broadcasts immediately to all signed-in users + family
  clearTestEvents();
  const locRes = await updateSosLocation(alertId, "phase2-owner", {
    lat: 23.795,
    lng: 90.415,
    accuracy: 10,
  });
  assert.equal(locRes.ok, true);
  await locRes.broadcastWork();
  const locEvents = getTestEvents();
  assert.ok(
    locEvents.some((e) => e.channel === "private-authed" && e.event === "sos:location")
  );
  assert.ok(
    locEvents.some(
      (e) => e.channel === "private-user-phase2-family-1" && e.event === "sos:location"
    )
  );

  // Cancel preserves status="cancelled" and notifies both family and responder
  clearTestEvents();
  const cancelRes = await cancelSosAlert(alertId, "phase2-owner");
  assert.equal(cancelRes.ok, true);
  await cancelRes.notifyWork();

  const updated = await alerts.findOne({ _id: ins.insertedId });
  assert.equal(updated.status, "cancelled");
  assert.ok(updated.cancelledAt);

  const cancelEvents = getTestEvents();
  assert.ok(cancelEvents.some((e) => e.channel === "private-authed" && e.event === "sos:cancel"));
  assert.ok(
    cancelEvents.some(
      (e) => e.channel === "private-user-phase2-family-1" && e.event === "sos:cancelled"
    )
  );
  assert.ok(
    cancelEvents.some(
      (e) => e.channel === "private-user-phase2-resp-1" && e.event === "sos:cancelled"
    )
  );

  const famNotif = await notifications.findOne({
    userId: "phase2-family-1",
    category: "emergency",
    "meta.cancelled": true,
  });
  assert.ok(famNotif);
});

test("phase2: buildSosMedicalSnapshot includes essential clinical info and redacts NID & street address", async () => {
  const { documents } = await getCollections();
  await documents.updateOne(
    { userId: "phase2-med-user", key: "healthos:profile" },
    {
      $set: {
        value: {
          name: "Amina Rahman",
          dob: "1995-05-10",
          bloodGroup: "O-",
          allergies: ["Penicillin"],
          conditions: ["Asthma"],
          criticalWarnings: ["Carries EpiPen"],
          nid: "SECRET_NID_12345",
          address: "SECRET_STREET_99",
          guardianName: "Kamal",
          guardianPhone: "+8801711111111",
        },
      },
    },
    { upsert: true }
  );

  const snap = await buildSosMedicalSnapshot("phase2-med-user");
  assert.equal(snap.identity.name, "Amina Rahman");
  assert.ok(typeof snap.identity.age === "number" && snap.identity.age >= 25);
  assert.equal(snap.medical.bloodGroup, "O-");
  assert.deepEqual(snap.medical.allergies, ["Penicillin"]);
  assert.deepEqual(snap.safety.criticalWarnings, ["Carries EpiPen"]);
  assert.equal(JSON.stringify(snap).includes("SECRET_NID_12345"), false);
  assert.equal(JSON.stringify(snap).includes("SECRET_STREET_99"), false);
});

test("phase2: medicine reminders sync, fire notification once, and skip already-taken doses", async () => {
  const { medicineReminders, notifications, doseLogs } = await getCollections();
  const userId = "phase2-med-rem-user";

  const rx = [
    {
      id: "rx1",
      title: "Morning Meds",
      medicines: [
        { id: "m1", name: "Metformin", dose: "500mg", when: "Morning", meal: "After meal", times: ["08:00"] },
        { id: "m2", name: "Atorva", dose: "10mg", when: "Night", meal: "After meal", times: ["21:00"] },
      ],
    },
  ];
  const synced = await syncMedicineReminders(userId, rx, { timezone: "Asia/Dhaka" });
  assert.equal(synced.synced, 2);

  const rem1 = await medicineReminders.findOne({ userId, medicineName: "Metformin" });
  assert.ok(rem1);

  // Fire reminder #1 -> creates Navbar Notification and deduplicates replay
  const first = await fireMedicineReminder(rem1._id.toString(), {
    slot: "08:00",
    expectedDateKey: "2026-12-05",
  });
  assert.equal(first.fired, true);

  const replay = await fireMedicineReminder(rem1._id.toString(), {
    slot: "08:00",
    expectedDateKey: "2026-12-05",
  });
  assert.equal(replay.fired, false);
  assert.equal(replay.reason, "already_sent");

  const medNotif = await notifications.findOne({ userId, category: "medicine" });
  assert.ok(medNotif);
  assert.match(medNotif.title, /Metformin/);

  // Mark reminder #2 taken first -> firing skips without spamming
  const rem2 = await medicineReminders.findOne({ userId, medicineName: "Atorva" });
  await doseLogs.insertOne({
    userId,
    dateKey: "2026-12-05",
    medicineKey: rem2.medicineKey,
    medicineName: "Atorva",
    taken: true,
    updatedAt: new Date(),
  });
  const skippedTaken = await fireMedicineReminder(rem2._id.toString(), {
    slot: "21:00",
    expectedDateKey: "2026-12-05",
  });
  assert.equal(skippedTaken.fired, false);
  assert.equal(skippedTaken.reason, "already_taken");
});
