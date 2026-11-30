import test, { before, after } from "node:test";
import assert from "node:assert/strict";

// Configure isolated test DB and fast SOS stage timings before importing config/app.
process.env.NODE_ENV = "test";
process.env.MONGODB_DB = "healthos_test";
process.env.JWT_SECRET = "test-secret-for-healthos-phase1-32-chars-min";
process.env.SOS_STAGE2_MS = "150";
process.env.SOS_STAGE3_MS = "300";
// Disable email transports during automated tests so devCode is returned.
process.env.BREVO_API_KEY = "";
process.env.SMTP_USER = "";
process.env.SMTP_PASS = "";

const { connectDb, closeDb, collections } = await import("../src/db.js");
const { createServer } = await import("../src/app.js");
const { clearAllEscalations } = await import("../src/realtime.js");
const { normalizePhone } = await import("../src/phone.js");
const { normalizeGooglePlacesResponse, mergeAndDedupePlaces } = await import("../src/places.js");
const { io: ioClient } = await import("socket.io-client");

let server;
let baseUrl;
let db;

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
  return { status: res.status, json };
}

async function createVerifiedUser({ email, password = "Password123!", name = "Test User", phone = "" }) {
  const reg = await api("/api/auth/register", {
    method: "POST",
    body: { email, password, name, phone },
  });
  assert.equal(reg.status, 201, `register ${email} failed: ${JSON.stringify(reg.json)}`);
  assert.ok(reg.json.devCode, "devCode should be returned when email transport is disabled");

  const ver = await api("/api/auth/verify-otp", {
    method: "POST",
    body: { email, code: reg.json.devCode },
  });
  assert.equal(ver.status, 200);
  return { token: ver.json.token, user: ver.json.user };
}

function connectSocket(token) {
  return new Promise((resolve, reject) => {
    const s = ioClient(baseUrl, {
      auth: token ? { token } : {},
      transports: ["websocket"],
      forceNew: true,
    });
    const timer = setTimeout(() => reject(new Error("Socket connect timeout")), 4000);
    s.on("connect", () => {
      clearTimeout(timer);
      resolve(s);
    });
    s.on("connect_error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function waitForEvent(socket, event, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), timeoutMs);
    socket.once(event, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

before(async () => {
  db = await connectDb();
  await db.dropDatabase();
  // Re-ensure indexes after dropping database.
  await closeDb();
  db = await connectDb();

  const built = createServer();
  server = built.server;
  await new Promise((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  clearAllEscalations();
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (db) {
    await db.dropDatabase().catch(() => {});
  }
  await closeDb();
});

test("1. International E.164 phone normalization", () => {
  assert.equal(normalizePhone("01730-324865"), "+8801730324865");
  assert.equal(normalizePhone("+880 1730 324865"), "+8801730324865");
  assert.equal(normalizePhone("8801730324865"), "+8801730324865");
  assert.equal(normalizePhone("+1 (415) 555-0199"), "+14155550199");
  assert.equal(normalizePhone("+44 7700 900077"), "+447700900077");
  assert.equal(normalizePhone("0044 7700 900077"), "+447700900077");
  assert.equal(normalizePhone(""), "");
});

test("2. OTP attempt lockout (5 wrong tries -> 429) -> resend -> verify -> login", async () => {
  const email = "otp-lock@example.com";
  const password = "StrongPass123!";
  const reg = await api("/api/auth/register", {
    method: "POST",
    body: { email, password, name: "OTP Tester", phone: "+1 415 555 0101" },
  });
  assert.equal(reg.status, 201);
  const wrongCode = reg.json.devCode === "000000" ? "111111" : "000000";

  for (let i = 1; i <= 4; i++) {
    const r = await api("/api/auth/verify-otp", {
      method: "POST",
      body: { email, code: wrongCode },
    });
    assert.equal(r.status, 400, `attempt ${i} should return 400`);
  }

  // 5th attempt triggers lockout 429
  const fifth = await api("/api/auth/verify-otp", {
    method: "POST",
    body: { email, code: wrongCode },
  });
  assert.equal(fifth.status, 429);

  // Resend new OTP and verify
  const resend = await api("/api/auth/resend-otp", {
    method: "POST",
    body: { email },
  });
  assert.equal(resend.status, 200);
  assert.ok(resend.json.devCode);

  const ver = await api("/api/auth/verify-otp", {
    method: "POST",
    body: { email, code: resend.json.devCode },
  });
  assert.equal(ver.status, 200);
  assert.ok(ver.json.token);

  const loginRes = await api("/api/auth/login", {
    method: "POST",
    body: { email, password },
  });
  assert.equal(loginRes.status, 200);
  assert.ok(loginRes.json.token);
});

test("3. Forgot password -> reset password -> old JWT revoked via tokenVersion", async () => {
  const email = "reset-user@example.com";
  const oldPassword = "OldPassword123!";
  const newPassword = "NewPassword456!";
  const { token: oldToken } = await createVerifiedUser({ email, password: oldPassword, name: "Reset Tester" });

  const meBefore = await api("/api/auth/me", { token: oldToken });
  assert.equal(meBefore.status, 200);

  const forgot = await api("/api/auth/forgot-password", {
    method: "POST",
    body: { email },
  });
  assert.equal(forgot.status, 200);
  assert.ok(forgot.json.devCode);

  const reset = await api("/api/auth/reset-password", {
    method: "POST",
    body: { email, code: forgot.json.devCode, newPassword },
  });
  assert.equal(reset.status, 200);

  // Old JWT must now be rejected because tokenVersion was incremented.
  const meAfter = await api("/api/auth/me", { token: oldToken });
  assert.equal(meAfter.status, 401);

  const oldLogin = await api("/api/auth/login", {
    method: "POST",
    body: { email, password: oldPassword },
  });
  assert.equal(oldLogin.status, 401);

  const newLogin = await api("/api/auth/login", {
    method: "POST",
    body: { email, password: newPassword },
  });
  assert.equal(newLogin.status, 200);
  assert.ok(newLogin.json.token);
});

test("4. Public QR card hides sensitive PII, enforces cardPrivacy, and rotates tokens", async () => {
  const { token } = await createVerifiedUser({
    email: "card-owner@example.com",
    name: "Card Owner",
    phone: "01711112222",
  });

  // Save rich profile & contacts containing sensitive PII (NID, DOB, Address, guardianEmail).
  const putProfile = await api("/api/store/healthos:profile", {
    method: "PUT",
    token,
    body: {
      value: {
        name: "Card Owner",
        bloodGroup: "O+",
        dob: "1990-01-15",
        nid: "1990123456789",
        address: "Secret House 42, Dhaka",
        area: "Dhanmondi",
        allergies: ["Penicillin"],
        conditions: ["Asthma"],
        medications: ["Salbutamol"],
        guardianName: "Parent Guardian",
        guardianPhone: "+8801700009999",
        guardianEmail: "secret-guardian@example.com",
        guardianNid: "1960123456789",
      },
    },
  });
  assert.equal(putProfile.status, 200);

  const meta = await api("/api/users/me/card-meta", { token });
  assert.equal(meta.status, 200);
  const { publicCardToken } = meta.json;
  assert.ok(publicCardToken);

  const card1 = await api(`/api/users/card/${publicCardToken}`);
  assert.equal(card1.status, 200);
  assert.equal(card1.json.card.name, "Card Owner");
  assert.equal(card1.json.card.bloodGroup, "O+");
  assert.deepEqual(card1.json.card.allergies, ["Penicillin"]);
  // Default privacy hides conditions and medications
  assert.deepEqual(card1.json.card.conditions, []);
  assert.deepEqual(card1.json.card.medications, []);
  // Sensitive PII must NEVER be present
  assert.equal(card1.json.card.nid, undefined);
  assert.equal(card1.json.card.address, undefined);
  assert.equal(card1.json.card.dob, undefined);
  assert.equal(card1.json.card.guardian?.nid, undefined);
  assert.equal(card1.json.card.guardian?.email, undefined);

  // Toggle showConditions on, showBloodGroup off
  const upd = await api("/api/users/me/card-privacy", {
    method: "PUT",
    token,
    body: { showConditions: true, showBloodGroup: false },
  });
  assert.equal(upd.status, 200);

  const card2 = await api(`/api/users/card/${publicCardToken}`);
  assert.equal(card2.status, 200);
  assert.deepEqual(card2.json.card.conditions, ["Asthma"]);
  assert.equal(card2.json.card.bloodGroup, "");

  // Rotate card token -> old token returns 404, new token returns 200
  const rot = await api("/api/users/me/rotate-tokens", {
    method: "POST",
    token,
    body: { target: "card" },
  });
  assert.equal(rot.status, 200);
  const newToken = rot.json.publicCardToken;
  assert.notEqual(newToken, publicCardToken);

  const oldScan = await api(`/api/users/card/${publicCardToken}`);
  assert.equal(oldScan.status, 404);
  const newScan = await api(`/api/users/card/${newToken}`);
  assert.equal(newScan.status, 200);
});

test("5. Removed routes return 404", async () => {
  for (const path of [
    "/api/users/by-phone/01700000000",
    "/api/herbs",
    "/api/outbreaks",
    "/api/reputation/leaderboard",
  ]) {
    const r = await api(path);
    assert.equal(r.status, 404, `${path} should return 404`);
  }
});

test("6. Confirmation-gated panic link + 5-min cooldown", async () => {
  const { token } = await createVerifiedUser({
    email: "panic-owner@example.com",
    name: "Panic Owner",
  });
  await api("/api/store/healthos:profile", {
    method: "PUT",
    token,
    body: {
      value: { name: "Panic Owner", guardianName: "Mom", guardianEmail: "mom@example.com" },
    },
  });

  const meta = await api("/api/users/me/card-meta", { token });
  const { panicToken } = meta.json;

  // Preview works without triggering
  const preview = await api(`/api/alert/p/${panicToken}`);
  assert.equal(preview.status, 200);
  assert.equal(preview.json.valid, true);

  // Confirm=false rejected
  const rejected = await api(`/api/alert/p/${panicToken}`, {
    method: "POST",
    body: { confirm: false },
  });
  assert.equal(rejected.status, 400);

  // Explicit confirm=true succeeds
  const fired = await api(`/api/alert/p/${panicToken}`, {
    method: "POST",
    body: { confirm: true },
  });
  assert.equal(fired.status, 200);
  assert.equal(fired.json.notified, 1);

  // Immediate repeat is blocked by 5-minute cooldown
  const repeat = await api(`/api/alert/p/${panicToken}`, {
    method: "POST",
    body: { confirm: true },
  });
  assert.equal(repeat.status, 429);
});

test("7 & 8. Socket auth, unauthed cancel guard, staged escalation (1->2->3), cancel stops escalation, responder hides email", async () => {
  const { token: victimToken, user: victim } = await createVerifiedUser({
    email: "victim@example.com",
    name: "Victim User",
  });
  const { token: responderToken } = await createVerifiedUser({
    email: "responder-secret@example.com",
    name: "Hero Responder",
  });

  const guestSocket = await connectSocket(null);
  const victimSocket = await connectSocket(victimToken);
  const responderSocket = await connectSocket(responderToken);

  try {
    // 7a. Unauthenticated socket receives sos:error on sos:activate
    const errPromise = waitForEvent(guestSocket, "sos:error");
    guestSocket.emit("sos:activate", { lat: 23.81, lng: 90.41, reason: "Test" });
    const sosErr = await errPromise;
    assert.ok(sosErr.error);

    // 8a. Authenticated SOS activates at Stage 1, and cancelling stops Stage 2 & 3
    const ack1Promise = waitForEvent(victimSocket, "sos:ack");
    victimSocket.emit("sos:activate", { lat: 23.81, lng: 90.41, reason: "False alarm test" });
    const ack1 = await ack1Promise;
    assert.equal(ack1.stage, 1);
    const alert1Id = ack1.alert.id;
    assert.ok(alert1Id);

    // 7b. Unauthenticated socket CANNOT cancel victim's active SOS
    guestSocket.emit("sos:cancel", { id: alert1Id });
    await new Promise((r) => setTimeout(r, 60));
    const stillThere = await collections.alerts().findOne({ userId: victim.id });
    assert.ok(stillThere, "guest socket must not delete authenticated alert");

    // Victim cancels at stage 1 -> stage 2/3 must NOT fire
    let escalatedAfterCancel = false;
    const stageListener = (s) => {
      if (s.id === alert1Id && s.stage > 1) escalatedAfterCancel = true;
    };
    victimSocket.on("sos:stage", stageListener);
    const cancelAck = waitForEvent(victimSocket, "sos:cancel");
    victimSocket.emit("sos:cancel", { id: alert1Id });
    await cancelAck;

    await new Promise((r) => setTimeout(r, 400));
    assert.equal(escalatedAfterCancel, false, "escalation timers must stop on cancel");
    victimSocket.off("sos:stage", stageListener);

    // 8b. Uncancelled SOS progresses Stage 1 -> 2 -> 3 and broadcasts to responder without leaking email
    const stagesSeen = [];
    let resolveStage3;
    const stage3Promise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Timed out waiting for stage 3")), 3000);
      resolveStage3 = () => {
        clearTimeout(timer);
        resolve();
      };
    });
    victimSocket.on("sos:stage", (s) => {
      stagesSeen.push(s.stage);
      if (s.stage === 3) resolveStage3();
    });
    const responderAlertPromise = waitForEvent(responderSocket, "sos:alert", 2000);
    const ack2Promise = waitForEvent(victimSocket, "sos:ack");
    victimSocket.emit("sos:activate", { lat: 23.81, lng: 90.41, reason: "Real emergency" });
    const ack2 = await ack2Promise;
    const alert2Id = ack2.alert.id;

    const [broadcastAlert] = await Promise.all([responderAlertPromise, stage3Promise]);
    assert.equal(broadcastAlert.id, alert2Id);
    assert.equal(broadcastAlert.stage, 3);
    assert.ok(stagesSeen.includes(1));
    assert.ok(stagesSeen.includes(2));
    assert.ok(stagesSeen.includes(3));

    // Responder responds -> victim & alerts API see name, NEVER responder email
    const incomingPromise = waitForEvent(victimSocket, "sos:responder-incoming");
    responderSocket.emit("sos:respond", { id: alert2Id });
    const incoming = await incomingPromise;
    assert.equal(incoming.responder.name, "Hero Responder");
    assert.equal(incoming.responder.email, undefined);

    const alertsRes = await api("/api/alerts", { token: responderToken });
    assert.equal(alertsRes.status, 200);
    const matched = alertsRes.json.alerts.find((a) => a.id === alert2Id);
    assert.ok(matched);
    assert.equal(matched.responders.length, 1);
    assert.equal(matched.responders[0].name, "Hero Responder");
    assert.equal(matched.responders[0].email, undefined);
  } finally {
    guestSocket.disconnect();
    victimSocket.disconnect();
    responderSocket.disconnect();
  }
});

test("9. Donors require auth, mask phones on list, and reveal+audit on POST /:id/contact", async () => {
  // Unauthenticated GET returns 401
  const unauth = await api("/api/donors");
  assert.equal(unauth.status, 401);

  const { token: donorUserToken } = await createVerifiedUser({
    email: "donor-user@example.com",
    name: "Donor One",
  });
  const { token: viewerToken, user: viewer } = await createVerifiedUser({
    email: "donor-viewer@example.com",
    name: "Viewer User",
  });

  const created = await api("/api/donors", {
    method: "POST",
    token: donorUserToken,
    body: {
      name: "Donor One",
      blood_group: "O-",
      area: "Dhaka",
      phone: "+8801712345678",
      lat: 23.81234,
      lng: 90.41234,
    },
  });
  assert.equal(created.status, 201);
  const donorId = created.json.donor.id;

  const list = await api("/api/donors?group=O-", { token: viewerToken });
  assert.equal(list.status, 200);
  const row = list.json.donors.find((d) => d.id === donorId);
  assert.ok(row);
  assert.notEqual(row.phone, "+8801712345678", "listed donor phone must be masked");
  assert.ok(row.phone.includes("••"));

  const revealed = await api(`/api/donors/${donorId}/contact`, {
    method: "POST",
    token: viewerToken,
  });
  assert.equal(revealed.status, 200);
  assert.equal(revealed.json.phone, "+8801712345678");

  const audit = await collections
    .auditLogs()
    .findOne({ type: "donor_contact_reveal", userId: viewer.id, donorId });
  assert.ok(audit, "contact reveal must create an audit log entry");
});

test("10. DELETE /api/auth/account deletes user + documents and invalidates token", async () => {
  const password = "DeleteMe123!";
  const { token, user } = await createVerifiedUser({
    email: "delete-me@example.com",
    password,
    name: "Delete Me",
  });

  await api("/api/store/healthos:profile", {
    method: "PUT",
    token,
    body: { value: { name: "Delete Me" } },
  });

  const del = await api("/api/auth/account", {
    method: "DELETE",
    token,
    body: { password, confirmText: "DELETE" },
  });
  assert.equal(del.status, 200);

  const meAfter = await api("/api/auth/me", { token });
  assert.equal(meAfter.status, 401);

  const docs = await collections.documents().find({ userId: user.id }).toArray();
  assert.equal(docs.length, 0);
});

test("11. Places API endpoints: status, validation, SSRF photo guard & Google Places normalizer", async () => {
  const st = await api("/api/places/status");
  assert.equal(st.status, 200);
  assert.equal(typeof st.json.googleConfigured, "boolean");

  // Missing or invalid coordinates -> 400
  assert.equal((await api("/api/places/nearby")).status, 400);
  assert.equal((await api("/api/places/nearby?lat=999&lng=90")).status, 400);
  assert.equal((await api("/api/places/nearby?lat=23.8&lng=90.4&type=invalid")).status, 400);

  // Geocode query too short -> 400
  assert.equal((await api("/api/places/geocode?q=a")).status, 400);

  // SSRF / path-traversal photo references -> 400
  for (const bad of [
    "../secret",
    "https://evil.com/x.jpg",
    "places/abc/photos/../../etc/passwd",
    "places/abc",
  ]) {
    const r = await api(`/api/places/photo?name=${encodeURIComponent(bad)}`);
    assert.equal(r.status, 400, `photo SSRF check failed for ${bad}`);
  }

  // Unit test pure Google Places normalizer & distance sort across hospital, clinic, pharmacy
  const rawPlaces = [
    {
      id: "far-pharm",
      displayName: { text: "City Medical Store" },
      primaryType: "pharmacy",
      types: ["pharmacy", "health"],
      location: { latitude: 23.83, longitude: 90.43 },
      formattedAddress: "Road 12, Dhaka",
      nationalPhoneNumber: "+880 1711-000001",
      rating: 4.5,
      userRatingCount: 120,
      currentOpeningHours: { openNow: true, weekdayDescriptions: ["Mon: Open 24 hours"] },
      googleMapsUri: "https://maps.google.com/?cid=1",
      photos: [{ name: "places/ChIJ123/photos/AUc789" }],
    },
    {
      id: "near-hosp",
      displayName: { text: "Central Hospital" },
      primaryType: "hospital",
      types: ["hospital"],
      location: { latitude: 23.811, longitude: 90.413 },
      formattedAddress: "Main Ave, Dhaka",
      internationalPhoneNumber: "+880 2-8836000",
      rating: 4.2,
      userRatingCount: 540,
      currentOpeningHours: { openNow: false },
      googleMapsUri: "https://maps.google.com/?cid=2",
    },
    {
      id: "mid-clinic",
      displayName: { text: "Prime Diagnostic Clinic" },
      primaryType: "doctor",
      types: ["doctor", "medical_lab"],
      location: { latitude: 23.818, longitude: 90.418 },
      formattedAddress: "Park St, Dhaka",
      currentOpeningHours: { openNow: true },
    },
  ];

  const sorted = normalizeGooglePlacesResponse(rawPlaces, 23.81, 90.4125);
  assert.equal(sorted.length, 3);
  assert.equal(sorted[0].id, "near-hosp");
  assert.equal(sorted[0].category, "hospital");
  assert.equal(sorted[0].openNow, false);
  assert.equal(sorted[1].id, "mid-clinic");
  assert.equal(sorted[1].category, "clinic");
  assert.equal(sorted[2].id, "far-pharm");
  assert.equal(sorted[2].category, "pharmacy");
  assert.equal(sorted[2].photoName, "places/ChIJ123/photos/AUc789");
  assert.equal(sorted[2].mapsUrl, "https://maps.google.com/?cid=1");

  const openOnly = normalizeGooglePlacesResponse(rawPlaces, 23.81, 90.4125, { openNow: true });
  assert.equal(openOnly.length, 2);
  assert.ok(openOnly.every((p) => p.openNow === true));

  // Verify balanced merging & deduplication across hospital + pharmacy + clinic lists
  const merged = mergeAndDedupePlaces([
    [sorted[0]],
    [sorted[2], sorted[0]], // duplicate near-hosp id
    [sorted[1]],
  ]);
  assert.equal(merged.length, 3);
  assert.deepEqual(
    merged.map((p) => p.category),
    ["hospital", "clinic", "pharmacy"]
  );
  assert.ok(merged[0].distanceKm <= merged[1].distanceKm && merged[1].distanceKm <= merged[2].distanceKm);

  const mergedOpen = mergeAndDedupePlaces([[sorted[0]], [sorted[2]], [sorted[1]]], { openNow: true });
  assert.equal(mergedOpen.length, 2);
  assert.ok(mergedOpen.every((p) => p.openNow === true));
});

test("12. Donor owner PATCH availability and DELETE listing (non-owner rejected)", async () => {
  const { token: ownerToken } = await createVerifiedUser({
    email: "donor-owner2@example.com",
    name: "Owner Two",
  });
  const { token: otherToken } = await createVerifiedUser({
    email: "donor-other2@example.com",
    name: "Other Two",
  });

  const created = await api("/api/donors", {
    method: "POST",
    token: ownerToken,
    body: { name: "Owner Two", blood_group: "A+", area: "Sylhet", phone: "+8801711002233" },
  });
  assert.equal(created.status, 201);
  assert.equal(created.json.donor.available, true);
  const id = created.json.donor.id;

  // Non-owner cannot toggle or delete
  const badPatch = await api(`/api/donors/${id}`, {
    method: "PATCH",
    token: otherToken,
    body: { available: false },
  });
  assert.equal(badPatch.status, 404);

  const badDel = await api(`/api/donors/${id}`, {
    method: "DELETE",
    token: otherToken,
  });
  assert.equal(badDel.status, 404);

  // Owner toggles availability -> false
  const okPatch = await api(`/api/donors/${id}`, {
    method: "PATCH",
    token: ownerToken,
    body: { available: false },
  });
  assert.equal(okPatch.status, 200);
  assert.equal(okPatch.json.donor.available, false);

  // availableOnly=true filters it out
  const availList = await api("/api/donors?availableOnly=true", { token: otherToken });
  assert.equal(availList.status, 200);
  assert.equal(availList.json.donors.some((d) => d.id === id), false);

  // Owner deletes listing
  const okDel = await api(`/api/donors/${id}`, {
    method: "DELETE",
    token: ownerToken,
  });
  assert.equal(okDel.status, 200);
});

test("13. POST /api/waitlist validates email, inserts entry, and upserts idempotently", async () => {
  const bad = await api("/api/waitlist", {
    method: "POST",
    body: { email: "not-an-email", organization: "City Clinic", orgType: "clinic" },
  });
  assert.equal(bad.status, 400);

  const first = await api("/api/waitlist", {
    method: "POST",
    body: { email: "Pilot@Clinic.org", organization: "City Clinic", orgType: "clinic" },
  });
  assert.equal(first.status, 201);
  assert.equal(first.json.ok, true);

  const second = await api("/api/waitlist", {
    method: "POST",
    body: { email: "pilot@clinic.org", organization: "City Medical Group", orgType: "hospital" },
  });
  assert.equal(second.status, 201);

  const rows = await collections.partnerWaitlist().find({ email: "pilot@clinic.org" }).toArray();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].organization, "City Medical Group");
  assert.equal(rows[0].orgType, "hospital");
});

test("14. Vitals logging, high-risk BP guardian notification, and medication dose checklist", async () => {
  const { token: patientToken } = await createVerifiedUser({ email: "vitals-patient@example.com", name: "Patient V" });
  const { token: guardToken } = await createVerifiedUser({ email: "vitals-guard@example.com", name: "Guard V" });

  // Link patient and guardian in Care Circle
  const inv = await api("/api/care-circle/invite", {
    method: "POST",
    token: patientToken,
    body: { relation: "parent", role: "caregiver" },
  });
  assert.equal(inv.status, 201);
  const acc = await api(`/api/care-circle/invite/${inv.json.invite.token}/accept`, {
    method: "POST",
    token: guardToken,
  });
  assert.equal(acc.status, 200);

  // High BP logs risk="high" and alerts 1 linked guardian
  const highBp = await api("/api/vitals", {
    method: "POST",
    token: patientToken,
    body: { type: "bp", systolic: 175, diastolic: 105, context: "resting" },
  });
  assert.equal(highBp.status, 201);
  assert.equal(highBp.json.vital.risk, "high");
  assert.equal(highBp.json.guardiansAlerted, 1);

  const list = await api("/api/vitals", { token: patientToken });
  assert.equal(list.status, 200);
  assert.equal(list.json.vitals.length, 1);
  assert.equal(list.json.latestByType.bp.systolic, 175);

  // Medication dose checklist upsert
  const todayKey = new Date().toISOString().slice(0, 10);
  const doseSave = await api("/api/vitals/doses", {
    method: "POST",
    token: patientToken,
    body: { dateKey: todayKey, medicineKey: "rx1:napa", medicineName: "Napa", dose: "500mg", taken: true },
  });
  assert.equal(doseSave.status, 200);
  assert.equal(doseSave.json.dose.taken, true);

  const doses = await api(`/api/vitals/doses?date=${todayKey}`, { token: patientToken });
  assert.equal(doses.status, 200);
  assert.equal(doses.json.doses.length, 1);
});

test("15. Medication safety checker detects allergy/interaction conflicts & Rx parser works", async () => {
  const { token } = await createVerifiedUser({ email: "safety-user@example.com", name: "Safety User" });

  const safety = await api("/api/ai/check-safety", {
    method: "POST",
    token,
    body: {
      medicines: ["Napa 500mg", "Ace 500mg", "Amoxicillin 500mg", "Ibuprofen 400mg", "Warfarin 5mg"],
      allergies: ["Penicillin"],
      conditions: ["Asthma"],
    },
  });
  assert.equal(safety.status, 200);
  const titles = safety.json.warnings.map((w) => w.title).join(" | ");
  assert.match(titles, /Penicillin allergy conflict/i);
  assert.match(titles, /Duplicate Paracetamol/i);
  assert.match(titles, /Elevated bleeding risk/i);

  const scan = await api("/api/ai/scan-prescription", {
    method: "POST",
    token,
    body: { rawText: "Tab. Napa 500mg 1+0+1 after meal\nCap. Sergel 20mg 1+0+0 before meal" },
  });
  assert.equal(scan.status, 200);
  assert.ok(scan.json.prescription.medicines.length >= 2);
});

test("16. 24h Doctor Visit Summary snapshot is public read-only and hides sensitive PII", async () => {
  const { token } = await createVerifiedUser({ email: "summary-user@example.com", name: "Summary Patient" });

  await api("/api/vitals", {
    method: "POST",
    token,
    body: { type: "sugar", value: 6.8, context: "fasting" },
  });

  const created = await api("/api/summaries", {
    method: "POST",
    token,
    body: {
      profile: {
        name: "Summary Patient",
        bloodGroup: "B+",
        allergies: "Sulfa",
        nid: "19901234567890",
        address: "Secret Street 42",
      },
      prescriptions: [{ title: "Clinic Visit", date: "2026-11-25", medicines: [{ name: "Sergel", dose: "20mg" }] }],
      includeVitals: true,
    },
  });
  assert.equal(created.status, 201);
  const sumToken = created.json.token;

  const pub = await api(`/api/summaries/${sumToken}`);
  assert.equal(pub.status, 200);
  assert.equal(pub.json.summary.profile.bloodGroup, "B+");
  assert.equal(pub.json.summary.profile.nid, undefined);
  assert.equal(pub.json.summary.profile.address, undefined);
  assert.equal(pub.json.summary.vitals.length, 1);
});

test("17. Care Circle rejects self-accept and supports peer check-ins & removal", async () => {
  const { token: ownerToken } = await createVerifiedUser({ email: "circle-owner@example.com", name: "Owner C" });
  const { token: peerToken } = await createVerifiedUser({ email: "circle-peer@example.com", name: "Peer C" });

  const inv = await api("/api/care-circle/invite", {
    method: "POST",
    token: ownerToken,
    body: { relation: "spouse", role: "caregiver", label: "Partner" },
  });
  assert.equal(inv.status, 201);
  const invToken = inv.json.invite.token;

  const preview = await api(`/api/care-circle/invite/${invToken}`);
  assert.equal(preview.status, 200);
  assert.equal(preview.json.invite.relation, "spouse");

  // Reject self-accept
  const selfAccept = await api(`/api/care-circle/invite/${invToken}/accept`, {
    method: "POST",
    token: ownerToken,
  });
  assert.equal(selfAccept.status, 400);

  const accept = await api(`/api/care-circle/invite/${invToken}/accept`, {
    method: "POST",
    token: peerToken,
  });
  assert.equal(accept.status, 200);
  const membershipId = accept.json.membership.id;

  const checkIn = await api("/api/care-circle/checkin", {
    method: "POST",
    token: ownerToken,
    body: { status: "ok", note: "Morning walk complete" },
  });
  assert.equal(checkIn.status, 200);
  assert.equal(checkIn.json.notifiedCount, 1);

  const removed = await api(`/api/care-circle/members/${membershipId}`, {
    method: "DELETE",
    token: ownerToken,
  });
  assert.equal(removed.status, 200);
});

test("18. Urgent Blood Requests match compatible donors, honor 90d cooldown, pledge, and fulfill", async () => {
  await collections.donors().deleteMany({});
  const { token: reqToken } = await createVerifiedUser({ email: "blood-req@example.com", name: "Requester" });
  const { token: eligDonorToken } = await createVerifiedUser({ email: "blood-elig@example.com", name: "Eligible O-" });
  const { token: coolDonorToken } = await createVerifiedUser({ email: "blood-cool@example.com", name: "Cooldown O+" });

  // Register two compatible donors for B- recipient (O- and B-)
  const d1 = await api("/api/donors", {
    method: "POST",
    token: eligDonorToken,
    body: { name: "Eligible B-", blood_group: "B-", area: "Dhaka", phone: "+8801711111111" },
  });
  assert.equal(d1.status, 201);

  const d2 = await api("/api/donors", {
    method: "POST",
    token: coolDonorToken,
    body: { name: "Cooldown O-", blood_group: "O-", area: "Dhaka", phone: "+8801722222222" },
  });
  assert.equal(d2.status, 201);

  // Put d2 in 90-day recovery cooldown
  const cooldown = await api(`/api/donors/${d2.json.donor.id}/log-donation`, {
    method: "POST",
    token: coolDonorToken,
  });
  assert.equal(cooldown.status, 200);
  assert.equal(cooldown.json.donor.eligible, false);
  assert.equal(cooldown.json.donor.available, false);

  // Requester needs B- -> notifies only d1 (1 eligible compatible donor; d2 is in cooldown)
  const br = await api("/api/blood-requests", {
    method: "POST",
    token: reqToken,
    body: {
      patientName: "Karim",
      bloodGroup: "B-",
      unitsNeeded: 2,
      hospitalName: "Dhaka Medical",
      area: "Dhaka",
      contactPhone: "+8801812345678",
      urgency: "critical",
    },
  });
  assert.equal(br.status, 201);
  assert.equal(br.json.notifiedDonorsCount, 1);
  const reqId = br.json.request.id;

  // Public shareable card works unauthenticated
  const pubCard = await api(`/api/blood-requests/${reqId}`);
  assert.equal(pubCard.status, 200);
  assert.equal(pubCard.json.request.bloodGroup, "B-");

  // Donor pledges & owner fulfills
  const pledged = await api(`/api/blood-requests/${reqId}/pledge`, {
    method: "POST",
    token: eligDonorToken,
    body: { note: "On my way" },
  });
  assert.equal(pledged.status, 200);
  assert.equal(pledged.json.request.pledgesCount, 1);

  const fulfilled = await api(`/api/blood-requests/${reqId}/status`, {
    method: "PATCH",
    token: reqToken,
    body: { status: "fulfilled" },
  });
  assert.equal(fulfilled.status, 200);
  assert.equal(fulfilled.json.request.status, "fulfilled");
});

test("19. Card scan audit endpoint returns logged QR views", async () => {
  const { token } = await createVerifiedUser({ email: "scan-owner@example.com", name: "Scan Owner" });
  const meta = await api("/api/users/me/card-meta", { token });
  assert.equal(meta.status, 200);
  const cardToken = meta.json.publicCardToken;

  const view = await api(`/api/users/card/${cardToken}`);
  assert.equal(view.status, 200);

  // Brief settle for best-effort async audit insert
  await new Promise((r) => setTimeout(r, 80));
  const scans = await api("/api/users/me/card-scans", { token });
  assert.equal(scans.status, 200);
  assert.ok(scans.json.scans.some((s) => s.type === "card_scan"));
});

test("20. GET /api/users/me/entitlements returns plan limits and live usage counts", async () => {
  const unauth = await api("/api/users/me/entitlements");
  assert.equal(unauth.status, 401);

  const { token } = await createVerifiedUser({ email: "ent-user@example.com", name: "Plan User" });
  const vitalRes = await api("/api/vitals", {
    method: "POST",
    token,
    body: { type: "hr", value: 72, context: "resting" },
  });
  assert.equal(vitalRes.status, 201);

  const entRes = await api("/api/users/me/entitlements", { token });
  assert.equal(entRes.status, 200);
  assert.equal(entRes.json.entitlements.plan, "free");
  assert.equal(entRes.json.entitlements.careCircleMaxMembers, 6);
  assert.equal(entRes.json.usage.careCircleMembers, 0);
  assert.equal(entRes.json.usage.vitalsCount, 1);
  assert.equal(entRes.json.usage.activeBloodRequests, 0);
});
