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
  alertToClient,
  buildSosMedicalSnapshot,
  canViewSosAlert,
  cancelSosAlert,
  executeEscalationStage,
  runStage1,
  updateResponderLocation,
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

test("phase2: updateResponderLocation broadcasts live coords/status, notifies on arrival, and enforces auth", async () => {
  const { alerts, notifications } = await getCollections();
  const ownerId = "phase2-resp-owner";
  const responderId = "phase2-resp-vol";
  const outsiderId = "phase2-resp-outsider";

  const ins = await alerts.insertOne({
    userId: ownerId,
    victim: "Tracking Victim",
    reason: "Road Accident",
    area: "Sonaimuri",
    lat: 22.9765,
    lng: 91.0972,
    stage: 3,
    status: "active",
    notifiedUserIds: [responderId],
    responders: [
      {
        userId: responderId,
        name: "Dr. Rafiq",
        email: "hidden@example.com",
        at: new Date(),
        status: "en_route",
        lat: 22.98,
        lng: 91.09,
      },
    ],
    createdAt: new Date(),
  });
  const alertId = ins.insertedId.toString();

  // Outsider who has not accepted the alert is rejected with 403
  const denied = await updateResponderLocation(alertId, outsiderId, {
    lat: 22.977,
    lng: 91.096,
  });
  assert.equal(denied.ok, false);
  assert.equal(denied.status, 403);

  // Accepted responder streams live GPS & transitions to arrived
  clearTestEvents();
  const upd = await updateResponderLocation(alertId, responderId, {
    lat: 22.9766,
    lng: 91.0973,
    accuracy: 8,
    heading: 120,
    speed: 4.5,
    status: "arrived",
  });
  assert.equal(upd.ok, true);
  assert.equal(upd.responder.status, "arrived");
  assert.equal(upd.responder.lat, 22.9766);
  assert.equal(upd.responder.email, undefined);

  await upd.broadcastWork();
  const events = getTestEvents();
  assert.ok(events.some((e) => e.channel === "private-authed" && e.event === "sos:responder-location"));
  assert.ok(events.some((e) => e.channel === `private-user-${ownerId}` && e.event === "sos:responder-location"));

  const arrivalNotif = await notifications.findOne({
    userId: ownerId,
    title: "Responder Arrived",
  });
  assert.ok(arrivalNotif);

  // alertToClient exposes tracking telemetry and strips private email
  const saved = await alerts.findOne({ _id: ins.insertedId });
  const clientView = alertToClient(saved);
  assert.equal(clientView.responders[0].status, "arrived");
  assert.equal(clientView.responders[0].lat, 22.9766);
  assert.equal(clientView.responders[0].email, undefined);

  // Once cancelled, responder tracking updates are rejected with 409
  await cancelSosAlert(alertId, ownerId);
  const blockedAfterCancel = await updateResponderLocation(alertId, responderId, {
    lat: 22.9767,
    lng: 91.0974,
  });
  assert.equal(blockedAfterCancel.ok, false);
  assert.equal(blockedAfterCancel.status, 409);
});
