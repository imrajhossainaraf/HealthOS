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
  executeEscalationStage,
  verifyEscalationRequest,
  clearAllLocalTimers,
} = await import("../src/server/sos.js");

before(async () => {
  const db = await getDb();
  await db.collection("volunteerPresence").deleteMany({});
  await db.collection("alerts").deleteMany({});
  clearTestEvents();
});

after(async () => {
  clearAllLocalTimers();
  const db = await getDb();
  await db.collection("volunteerPresence").deleteMany({}).catch(() => {});
  await db.collection("alerts").deleteMany({}).catch(() => {});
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
