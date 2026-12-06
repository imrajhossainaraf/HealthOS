import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import { spawn } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

process.env.NODE_ENV = "test";
process.env.APP_ENV = "test";
process.env.MONGODB_DB = "healthos_test";
process.env.JWT_SECRET = "test-secret-for-healthos-parity-32-chars-min";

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
      /* still booting */
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  throw new Error(
    `Next.js test server did not become ready within ${timeoutMs}ms.\nLogs:\n${serverLogs.slice(-30).join("")}`
  );
}

async function api(path, { method = "GET", body, token, cookie, headers: extraHeaders = {} } = {}) {
  const headers = { "Content-Type": "application/json", ...extraHeaders };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  return { status: res.status, json, headers: res.headers, setCookie };
}

async function createVerifiedUser({
  email,
  password = "Password123!",
  name = "Test User",
  phone = "",
}) {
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
  assert.equal(ver.status, 200, `verify-otp failed: ${JSON.stringify(ver.json)}`);
  const sessionCookie = ver.setCookie
    .find((c) => c.startsWith("healthos_session="))
    ?.split(";")[0];
  return { token: ver.json.token, user: ver.json.user, sessionCookie };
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
      NEXT_DIST_DIR: ".next-test",
      MONGODB_DB: "healthos_test",
      JWT_SECRET: "test-secret-for-healthos-parity-32-chars-min",
      SOS_STAGE2_MS: "150",
      SOS_STAGE3_MS: "350",
      INTERNAL_CRON_SECRET: "parity-internal-secret",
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

test("1. Health check + security headers + x-request-id", async () => {
  const res = await api("/api/health?deep=1");
  assert.equal(res.status, 200);
  assert.equal(res.json.status, "ok");
  assert.ok(res.headers.get("x-request-id"));
  assert.equal(res.headers.get("x-powered-by"), null);
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
});

test("2. OTP attempt lockout (5 wrong tries -> 429) -> resend -> verify -> login + HttpOnly cookie", async () => {
  const email = "otp-lock@example.com";
  const password = "StrongPass123!";
  const reg = await api("/api/auth/register", {
    method: "POST",
    body: { email, password, name: "OTP Tester", phone: "+1 415 555 0101" },
  });
  assert.equal(reg.status, 201);
  const wrongCode = reg.json.devCode === "000000" ? "111111" : "000000";

  for (let i = 1; i <= 4; i += 1) {
    const r = await api("/api/auth/verify-otp", {
      method: "POST",
      body: { email, code: wrongCode },
    });
    assert.equal(r.status, 400, `attempt ${i} should return 400`);
  }

  const fifth = await api("/api/auth/verify-otp", {
    method: "POST",
    body: { email, code: wrongCode },
  });
  assert.equal(fifth.status, 429);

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

  // Verify HttpOnly session cookie authenticates /api/auth/me without Bearer header
  const rawCookie = loginRes.setCookie.find((c) => c.startsWith("healthos_session="));
  assert.ok(rawCookie && rawCookie.toLowerCase().includes("httponly"));
  const cookiePair = rawCookie.split(";")[0];

  const meCookie = await api("/api/auth/me", { cookie: cookiePair });
  assert.equal(meCookie.status, 200);
  assert.equal(meCookie.json.user.email, email);

  // Logout clears cookie
  const out = await api("/api/auth/logout", { method: "POST", cookie: cookiePair });
  assert.equal(out.status, 200);
  const cleared = out.setCookie.find((c) => c.startsWith("healthos_session="));
  assert.ok(cleared && cleared.includes("Max-Age=0"));
});

test("3. Forgot password -> reset password -> old JWT revoked via tokenVersion", async () => {
  const email = "reset-user@example.com";
  const oldPassword = "OldPassword123!";
  const newPassword = "NewPassword456!";
  const { token: oldToken } = await createVerifiedUser({
    email,
    password: oldPassword,
    name: "Reset Tester",
  });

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

test("4. Public QR card hides sensitive PII, enforces cardPrivacy, rotates tokens & audits scans", async () => {
  const { token } = await createVerifiedUser({
    email: "card-owner@example.com",
    name: "Card Owner",
    phone: "01711112222",
  });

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

  const getStore = await api("/api/store", { token });
  assert.equal(getStore.status, 200);
  assert.equal(getStore.json.documents["healthos:profile"].bloodGroup, "O+");

  const meta = await api("/api/users/me/card-meta", { token });
  assert.equal(meta.status, 200);
  const { publicCardToken } = meta.json;
  assert.ok(publicCardToken);

  const card1 = await api(`/api/users/card/${publicCardToken}`);
  assert.equal(card1.status, 200);
  assert.equal(card1.json.card.name, "Card Owner");
  assert.equal(card1.json.card.bloodGroup, "O+");
  assert.deepEqual(card1.json.card.allergies, ["Penicillin"]);
  assert.deepEqual(card1.json.card.conditions, ["Asthma"]);
  assert.deepEqual(card1.json.card.medications, ["Salbutamol"]);
  assert.equal(card1.json.card.nid, undefined);
  assert.equal(card1.json.card.address, undefined);
  assert.equal(card1.json.card.dob, undefined);
  assert.equal(card1.json.card.guardian?.nid, undefined);
  assert.equal(card1.json.card.guardian?.email, undefined);

  // Brief settle for after() audit insert
  await new Promise((r) => setTimeout(r, 150));
  const scans = await api("/api/users/me/card-scans", { token });
  assert.equal(scans.status, 200);
  assert.ok(scans.json.scans.some((s) => s.type === "card_scan"));

  const upd = await api("/api/users/me/card-privacy", {
    method: "PUT",
    token,
    body: { showConditions: false, showBloodGroup: false },
  });
  assert.equal(upd.status, 200);

  const card2 = await api(`/api/users/card/${publicCardToken}`);
  assert.equal(card2.status, 200);
  assert.deepEqual(card2.json.card.conditions, []);
  assert.equal(card2.json.card.bloodGroup, "");

  const rot = await api("/api/users/me/rotate-tokens", {
    method: "POST",
    token,
    body: { target: "card" },
  });
  assert.equal(rot.status, 200);
  const newToken = rot.json.publicCardToken;
  assert.notEqual(newToken, publicCardToken);

  assert.equal((await api(`/api/users/card/${publicCardToken}`)).status, 404);
  assert.equal((await api(`/api/users/card/${newToken}`)).status, 200);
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

  const preview = await api(`/api/alert/p/${panicToken}`);
  assert.equal(preview.status, 200);
  assert.equal(preview.json.valid, true);

  const rejected = await api(`/api/alert/p/${panicToken}`, {
    method: "POST",
    body: { confirm: false },
  });
  assert.equal(rejected.status, 400);

  const fired = await api(`/api/alert/p/${panicToken}`, {
    method: "POST",
    body: { confirm: true },
  });
  assert.equal(fired.status, 200);
  assert.equal(fired.json.notified, 1);

  const repeat = await api(`/api/alert/p/${panicToken}`, {
    method: "POST",
    body: { confirm: true },
  });
  assert.equal(repeat.status, 429);
});

test("7 & 8. Serverless SOS lifecycle: auth, cancel stops escalation, Stage 1->2->3, responder hides email, QStash & Pusher auth guards", async () => {
  const { token: victimToken, user: victim } = await createVerifiedUser({
    email: "victim@example.com",
    name: "Victim User",
  });
  const { token: responderToken, user: responder } = await createVerifiedUser({
    email: "responder-secret@example.com",
    name: "Hero Responder",
  });

  // Unauthenticated SOS rejected
  const unauthSos = await api("/api/alerts/sos", {
    method: "POST",
    body: { lat: 23.81, lng: 90.41, reason: "Test" },
  });
  assert.equal(unauthSos.status, 401);

  // Pusher channel auth forbids cross-user channel
  const okChannel = await api("/api/realtime/auth", {
    method: "POST",
    token: victimToken,
    body: { socket_id: "123.456", channel_name: `private-user-${victim.id}` },
  });
  assert.equal(okChannel.status, 200);

  const badChannel = await api("/api/realtime/auth", {
    method: "POST",
    token: victimToken,
    body: { socket_id: "123.456", channel_name: `private-user-${responder.id}` },
  });
  assert.equal(badChannel.status, 403);

  // Volunteer goes online & appears rounded with no email
  const volOn = await api("/api/realtime/volunteer", {
    method: "POST",
    token: responderToken,
    body: { online: true, lat: 23.812345, lng: 90.412345 },
  });
  assert.equal(volOn.status, 200);

  const vols = await api("/api/realtime/volunteers", { token: victimToken });
  assert.equal(vols.status, 200);
  const vEntry = vols.json.volunteers.find((v) => v.userId === responder.id);
  assert.ok(vEntry);
  assert.equal(vEntry.lat, 23.812);
  assert.equal(vEntry.email, undefined);

  // Activate SOS #1 and cancel immediately -> non-owner cannot cancel; owner cancel stops Stage 2/3
  const sos1 = await api("/api/alerts/sos", {
    method: "POST",
    token: victimToken,
    body: { lat: 23.81, lng: 90.41, reason: "False alarm test" },
  });
  assert.equal(sos1.status, 201);
  assert.equal(sos1.json.stage, 1);
  const alert1Id = sos1.json.alert.id;

  const nonOwnerCancel = await api(`/api/alerts/sos/${alert1Id}`, {
    method: "DELETE",
    token: responderToken,
  });
  assert.equal(nonOwnerCancel.status, 404);

  // Creator cannot respond to their own SOS (403)
  const selfRespond = await api(`/api/alerts/sos/${alert1Id}/respond`, {
    method: "POST",
    token: victimToken,
  });
  assert.equal(selfRespond.status, 403);

  const ownerCancel = await api(`/api/alerts/sos/${alert1Id}`, {
    method: "DELETE",
    token: victimToken,
  });
  assert.equal(ownerCancel.status, 200);
  assert.equal(ownerCancel.json.status, "cancelled");

  // Cancelled alert rejects responses (409) and remains status="cancelled"
  const cancelledRespond = await api(`/api/alerts/sos/${alert1Id}/respond`, {
    method: "POST",
    token: responderToken,
  });
  assert.equal(cancelledRespond.status, 409);

  // Wait past Stage 3 delay to confirm cancelled alert does not escalate
  await new Promise((r) => setTimeout(r, 450));
  const { alerts } = await getCollections();
  const alert1Doc = await alerts.findOne({ userId: victim.id });
  assert.equal(alert1Doc?.status, "cancelled");

  // Activate SOS #2 and let local escalation advance 1 -> 2 -> 3
  const sos2 = await api("/api/alerts/sos", {
    method: "POST",
    token: victimToken,
    body: { lat: 23.81, lng: 90.41, reason: "Real emergency" },
  });
  assert.equal(sos2.status, 201);
  const alert2Id = sos2.json.alert.id;

  await new Promise((r) => setTimeout(r, 550));

  // Responder responds -> alerts API shows stage 3 & responder name without email
  const resp = await api(`/api/alerts/sos/${alert2Id}/respond`, {
    method: "POST",
    token: responderToken,
  });
  assert.equal(resp.status, 200);
  assert.equal(resp.json.responder.name, "Hero Responder");
  assert.equal(resp.json.responder.email, undefined);

  const alertsRes = await api("/api/alerts", { token: responderToken });
  assert.equal(alertsRes.status, 200);
  const matched = alertsRes.json.alerts.find((a) => a.id === alert2Id);
  assert.ok(matched);
  assert.equal(matched.stage, 3);
  assert.equal(matched.responders.length, 1);
  assert.equal(matched.responders[0].name, "Hero Responder");
  assert.equal(matched.responders[0].email, undefined);

  // Unsigned escalation callback rejected (401); signed replay is idempotent (skipped: true)
  const unsignedEsc = await api("/api/internal/sos/escalate", {
    method: "POST",
    body: { alertId: alert2Id, stage: 3 },
  });
  assert.equal(unsignedEsc.status, 401);

  const signedReplay = await api("/api/internal/sos/escalate", {
    method: "POST",
    headers: { "x-internal-secret": "parity-internal-secret" },
    body: { alertId: alert2Id, stage: 3 },
  });
  assert.equal(signedReplay.status, 200);
  assert.equal(signedReplay.json.skipped, true);
});

test("9 & 12. Donors auth, masked phones, reveal+audit, owner PATCH/DELETE", async () => {
  assert.equal((await api("/api/donors")).status, 401);

  const { token: donorToken } = await createVerifiedUser({
    email: "donor-user@example.com",
    name: "Donor One",
  });
  const { token: viewerToken, user: viewer } = await createVerifiedUser({
    email: "donor-viewer@example.com",
    name: "Viewer User",
  });

  const created = await api("/api/donors", {
    method: "POST",
    token: donorToken,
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
  assert.notEqual(row.phone, "+8801712345678");
  assert.ok(row.phone.includes("••"));

  const revealed = await api(`/api/donors/${donorId}/contact`, {
    method: "POST",
    token: viewerToken,
  });
  assert.equal(revealed.status, 200);
  assert.equal(revealed.json.phone, "+8801712345678");

  await new Promise((r) => setTimeout(r, 150));
  const { auditLogs } = await getCollections();
  const audit = await auditLogs.findOne({
    type: "donor_contact_reveal",
    userId: viewer.id,
    donorId,
  });
  assert.ok(audit, "contact reveal must create an audit log entry");

  // Non-owner cannot patch/delete
  assert.equal(
    (await api(`/api/donors/${donorId}`, { method: "PATCH", token: viewerToken, body: { available: false } })).status,
    404
  );
  assert.equal(
    (await api(`/api/donors/${donorId}`, { method: "DELETE", token: viewerToken })).status,
    404
  );

  // Owner toggles availability & deletes
  const patched = await api(`/api/donors/${donorId}`, {
    method: "PATCH",
    token: donorToken,
    body: { available: false },
  });
  assert.equal(patched.status, 200);
  assert.equal(patched.json.donor.available, false);

  const availList = await api("/api/donors?availableOnly=true", { token: viewerToken });
  assert.equal(availList.json.donors.some((d) => d.id === donorId), false);

  assert.equal(
    (await api(`/api/donors/${donorId}`, { method: "DELETE", token: donorToken })).status,
    200
  );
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

  assert.equal((await api("/api/auth/me", { token })).status, 401);
  const { documents } = await getCollections();
  assert.equal((await documents.find({ userId: user.id }).toArray()).length, 0);
});

test("11. Places endpoints: status, validation, SSRF photo guard", async () => {
  const st = await api("/api/places/status");
  assert.equal(st.status, 200);
  assert.equal(typeof st.json.googleConfigured, "boolean");

  assert.equal((await api("/api/places/nearby")).status, 400);
  assert.equal((await api("/api/places/nearby?lat=999&lng=90")).status, 400);
  assert.equal((await api("/api/places/nearby?lat=23.8&lng=90.4&type=invalid")).status, 400);
  assert.equal((await api("/api/places/geocode?q=a")).status, 400);

  for (const bad of [
    "../secret",
    "https://evil.com/x.jpg",
    "places/abc/photos/../../etc/passwd",
    "places/abc",
  ]) {
    const r = await api(`/api/places/photo?name=${encodeURIComponent(bad)}`);
    assert.equal(r.status, 400, `photo SSRF check failed for ${bad}`);
  }
});

test("13. Waitlist validation + idempotent upsert", async () => {
  assert.equal(
    (await api("/api/waitlist", { method: "POST", body: { email: "bad", organization: "City Clinic" } })).status,
    400
  );
  assert.equal(
    (await api("/api/waitlist", { method: "POST", body: { email: "Pilot@Clinic.org", organization: "City Clinic", orgType: "clinic" } })).status,
    201
  );
  assert.equal(
    (await api("/api/waitlist", { method: "POST", body: { email: "pilot@clinic.org", organization: "City Medical Group", orgType: "hospital" } })).status,
    201
  );
  const { partnerWaitlist } = await getCollections();
  const rows = await partnerWaitlist.find({ email: "pilot@clinic.org" }).toArray();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].organization, "City Medical Group");
});

test("14 & 17. Care Circle, high-risk vitals guardian alert, dose logs & entitlements", async () => {
  const { token: patientToken } = await createVerifiedUser({
    email: "vitals-patient@example.com",
    name: "Patient V",
  });
  const { token: guardToken } = await createVerifiedUser({
    email: "vitals-guard@example.com",
    name: "Guard V",
  });

  const inv = await api("/api/care-circle/invite", {
    method: "POST",
    token: patientToken,
    body: { relation: "parent", role: "caregiver", label: "Mom" },
  });
  assert.equal(inv.status, 201);
  const invToken = inv.json.invite.token;

  const preview = await api(`/api/care-circle/invite/${invToken}`);
  assert.equal(preview.status, 200);
  assert.equal(preview.json.invite.relation, "parent");

  // Reject self-accept
  assert.equal(
    (await api(`/api/care-circle/invite/${invToken}/accept`, { method: "POST", token: patientToken })).status,
    400
  );

  const acc = await api(`/api/care-circle/invite/${invToken}/accept`, {
    method: "POST",
    token: guardToken,
  });
  assert.equal(acc.status, 200);
  const membershipId = acc.json.membership.id;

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
  assert.equal(list.json.latestByType.bp.systolic, 175);

  const todayKey = new Date().toISOString().slice(0, 10);
  const doseSave = await api("/api/vitals/doses", {
    method: "POST",
    token: patientToken,
    body: { dateKey: todayKey, medicineKey: "rx1:napa", medicineName: "Napa", dose: "500mg", taken: true },
  });
  assert.equal(doseSave.status, 200);

  const doses = await api(`/api/vitals/doses?date=${todayKey}`, { token: patientToken });
  assert.equal(doses.status, 200);
  assert.equal(doses.json.doses.length, 1);

  const checkIn = await api("/api/care-circle/checkin", {
    method: "POST",
    token: patientToken,
    body: { status: "ok", note: "Morning walk complete" },
  });
  assert.equal(checkIn.status, 200);
  assert.equal(checkIn.json.notifiedCount, 1);

  const ent = await api("/api/users/me/entitlements", { token: patientToken });
  assert.equal(ent.status, 200);
  assert.equal(ent.json.entitlements.plan, "free");
  assert.equal(ent.json.usage.vitalsCount, 1);
  assert.equal(ent.json.usage.careCircleMembers, 1);

  const removed = await api(`/api/care-circle/members/${membershipId}`, {
    method: "DELETE",
    token: patientToken,
  });
  assert.equal(removed.status, 200);
});

test("15. AI safety check & offline Rx scanner endpoints", async () => {
  const { token } = await createVerifiedUser({
    email: "safety-user@example.com",
    name: "Safety User",
  });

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

test("16. 24h Doctor Visit Summary snapshot strips sensitive PII", async () => {
  const { token } = await createVerifiedUser({
    email: "summary-user@example.com",
    name: "Summary Patient",
  });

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
      prescriptions: [
        { title: "Clinic Visit", date: "2026-11-25", medicines: [{ name: "Sergel", dose: "20mg" }] },
      ],
      includeVitals: true,
    },
  });
  assert.equal(created.status, 201);

  const pub = await api(`/api/summaries/${created.json.token}`);
  assert.equal(pub.status, 200);
  assert.equal(pub.json.summary.profile.bloodGroup, "B+");
  assert.equal(pub.json.summary.profile.nid, undefined);
  assert.equal(pub.json.summary.profile.address, undefined);
  assert.equal(pub.json.summary.vitals.length, 1);
});

test("18. Urgent Blood Requests match compatible donors, honor 90d cooldown, pledge, fulfill", async () => {
  const { donors } = await getCollections();
  await donors.deleteMany({});

  const { token: reqToken } = await createVerifiedUser({
    email: "blood-req@example.com",
    name: "Requester",
  });
  const { token: eligToken } = await createVerifiedUser({
    email: "blood-elig@example.com",
    name: "Eligible B-",
  });
  const { token: coolToken } = await createVerifiedUser({
    email: "blood-cool@example.com",
    name: "Cooldown O-",
  });

  const d1 = await api("/api/donors", {
    method: "POST",
    token: eligToken,
    body: { name: "Eligible B-", blood_group: "B-", area: "Dhaka", phone: "+8801711111111" },
  });
  assert.equal(d1.status, 201);

  const d2 = await api("/api/donors", {
    method: "POST",
    token: coolToken,
    body: { name: "Cooldown O-", blood_group: "O-", area: "Dhaka", phone: "+8801722222222" },
  });
  assert.equal(d2.status, 201);

  const cooldown = await api(`/api/donors/${d2.json.donor.id}/log-donation`, {
    method: "POST",
    token: coolToken,
  });
  assert.equal(cooldown.status, 200);
  assert.equal(cooldown.json.donor.eligible, false);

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

  const pubCard = await api(`/api/blood-requests/${reqId}`);
  assert.equal(pubCard.status, 200);
  assert.equal(pubCard.json.request.bloodGroup, "B-");

  const pledged = await api(`/api/blood-requests/${reqId}/pledge`, {
    method: "POST",
    token: eligToken,
    body: { note: "On my way" },
  });
  assert.equal(pledged.status, 200);
  assert.equal(pledged.json.request.pledgesCount, 1);

  // Duplicate pledge rejected (409)
  const dupPledge = await api(`/api/blood-requests/${reqId}/pledge`, {
    method: "POST",
    token: eligToken,
    body: { note: "Again" },
  });
  assert.equal(dupPledge.status, 409);

  const fulfilled = await api(`/api/blood-requests/${reqId}/status`, {
    method: "PATCH",
    token: reqToken,
    body: { status: "fulfilled" },
  });
  assert.equal(fulfilled.status, 200);
  assert.equal(fulfilled.json.request.status, "fulfilled");
});

test("21. Oversized JSON payload returns 413 Payload Too Large", async () => {
  const { token } = await createVerifiedUser({
    email: "limit-user@example.com",
    name: "Limit Tester",
  });
  const bigBody = JSON.stringify({ value: "x".repeat(600 * 1024) });
  const res = await api("/api/store/healthos:profile", {
    method: "PUT",
    token,
    body: bigBody,
  });
  assert.equal(res.status, 413);
});

test("26. Public SSR pages (/u, /summary, /blood, /invite, /p) render complete server HTML without client JS fetch", async () => {
  const { token } = await createVerifiedUser({
    email: "ssr-owner@example.com",
    name: "SSR Patient",
  });

  await api("/api/store/healthos:profile", {
    method: "PUT",
    token,
    body: {
      value: {
        name: "SSR Patient",
        bloodGroup: "AB+",
        allergies: ["Aspirin"],
        nid: "SECRET_NID_999999",
        address: "SECRET_HOUSE_777",
        area: "Banani",
      },
    },
  });

  const meta = await api("/api/users/me/card-meta", { token });
  const { publicCardToken, panicToken } = meta.json;

  // 1. /u/[publicCardToken]
  const uRes = await fetch(`${baseUrl}/u/${publicCardToken}`);
  assert.equal(uRes.status, 200);
  const uHtml = await uRes.text();
  assert.match(uHtml, /SSR Patient/);
  assert.match(uHtml, /AB\+/);
  assert.match(uHtml, /Aspirin/);
  assert.equal(uHtml.includes("SECRET_NID_999999"), false);
  assert.equal(uHtml.includes("SECRET_HOUSE_777"), false);

  // 2. /summary/[token]
  const sum = await api("/api/summaries", {
    method: "POST",
    token,
    body: {
      profile: { name: "SSR Patient", bloodGroup: "AB+", nid: "SECRET_NID_999999" },
      prescriptions: [{ title: "Cardiology Rx", medicines: [{ name: "Atorva", dose: "10mg" }] }],
      includeVitals: false,
    },
  });
  const sumRes = await fetch(`${baseUrl}/summary/${sum.json.token}`);
  assert.equal(sumRes.status, 200);
  const sumHtml = await sumRes.text();
  assert.match(sumHtml, /Cardiology Rx/);
  assert.match(sumHtml, /Atorva/);
  assert.equal(sumHtml.includes("SECRET_NID_999999"), false);

  // 3. /blood/[id] (includes dynamic OG metadata)
  const br = await api("/api/blood-requests", {
    method: "POST",
    token,
    body: {
      patientName: "SSR Case",
      bloodGroup: "O-",
      unitsNeeded: 3,
      hospitalName: "Square Hospital",
      area: "Panthapath",
      contactPhone: "+8801700001122",
      urgency: "critical",
    },
  });
  const bRes = await fetch(`${baseUrl}/blood/${br.json.request.id}`);
  assert.equal(bRes.status, 200);
  const bHtml = await bRes.text();
  assert.match(bHtml, /Square Hospital/);
  assert.match(bHtml, /Urgent O- Blood Needed/);

  // 4. /invite/[token]
  const inv = await api("/api/care-circle/invite", {
    method: "POST",
    token,
    body: { relation: "sibling", role: "caregiver", label: "Brother" },
  });
  const invRes = await fetch(`${baseUrl}/invite/${inv.json.invite.token}`);
  assert.equal(invRes.status, 200);
  const invHtml = await invRes.text();
  assert.match(invHtml, /SSR Patient/);
  assert.match(invHtml, /Brother/);

  // 5. /p/[panicToken] (renders preview without firing alert)
  const pRes = await fetch(`${baseUrl}/p/${panicToken}`);
  assert.equal(pRes.status, 200);
  const pHtml = await pRes.text();
  assert.match(pHtml, /SSR Patient/);
  assert.match(pHtml, /Confirm &amp; Notify Emergency Contacts/);
});

test("27. PWA manifest, SW headers, and Web Push subscribe/test validation", async () => {
  const manifestRes = await fetch(`${baseUrl}/manifest.json`);
  assert.equal(manifestRes.status, 200);
  const manifest = await manifestRes.json();
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.start_url, "/dashboard");
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2);

  const swRes = await fetch(`${baseUrl}/sw.js`);
  assert.equal(swRes.status, 200);
  assert.match(swRes.headers.get("cache-control") || "", /no-cache/i);
  const swText = await swRes.text();
  assert.match(swText, /showNotification/);

  const { token } = await createVerifiedUser({
    email: "pwa-push@example.com",
    name: "PWA Tester",
  });

  // Reject subscription missing encryption keys
  const badSub = await api("/api/push/subscribe", {
    method: "POST",
    token,
    body: { subscription: { endpoint: "https://fcm.googleapis.com/fcm/send/missing-keys" } },
  });
  assert.equal(badSub.status, 400);

  // Accept valid push subscription
  const goodSub = await api("/api/push/subscribe", {
    method: "POST",
    token,
    body: {
      subscription: {
        endpoint: "https://fcm.googleapis.com/fcm/send/test-device-1",
        keys: { p256dh: "BTestP256dhKeyValue", auth: "TestAuthSecretValue" },
      },
    },
  });
  assert.equal(goodSub.status, 200);
  assert.equal(goodSub.json.ok, true);
  assert.equal(goodSub.json.isNew, true);

  // Unsubscribe removes device cleanly
  const unsub = await api("/api/push/unsubscribe", {
    method: "POST",
    token,
    body: { endpoint: "https://fcm.googleapis.com/fcm/send/test-device-1" },
  });
  assert.equal(unsub.status, 200);
});

test("28. Doctor Direct Connection Portal (accountless auth, append-only Rx, forbid edit/delete) & Notification Center", async () => {
  const { token: patientToken } = await createVerifiedUser({
    email: "doctor-portal-patient@example.com",
    name: "Portal Patient",
  });

  const meta = await api("/api/users/me/card-meta", { token: patientToken });
  const cardToken = meta.json.publicCardToken;

  // Patient configures Doctor Access Password
  const setPw = await api("/api/users/me/doctor-access", {
    method: "PUT",
    token: patientToken,
    body: { password: "ExactDocPass2026", enabled: true },
  });
  assert.equal(setPw.status, 200);
  assert.equal(setPw.json.enabled, true);

  // Wrong doctor password rejected (401)
  const badAuth = await api(`/api/doctor/${cardToken}/auth`, {
    method: "POST",
    body: { password: "WrongPassword", doctorName: "Dr. Wrong" },
  });
  assert.equal(badAuth.status, 401);

  // Exact password grants scoped HttpOnly doctor session cookie
  const goodAuth = await api(`/api/doctor/${cardToken}/auth`, {
    method: "POST",
    body: {
      password: "ExactDocPass2026",
      doctorName: "Dr. Farhana Rahman",
      doctorRegNo: "BMDC-9981",
      doctorClinic: "Dhaka Care Clinic",
    },
  });
  assert.equal(goodAuth.status, 200);
  const docCookie = goodAuth.setCookie
    .find((c) => c.startsWith("healthos_doctor_session="))
    ?.split(";")[0];
  assert.ok(docCookie);

  // Doctor reads full patient clinical records
  const recs = await api(`/api/doctor/${cardToken}/records`, { cookie: docCookie });
  assert.equal(recs.status, 200);
  assert.equal(recs.json.permissions.writeNewPrescriptions, true);
  assert.equal(recs.json.permissions.modifyExistingPrescriptions, false);
  assert.equal(recs.json.permissions.deletePatientRecords, false);

  // Doctor writes new prescription (saved directly to patient's record & visible on QR card)
  const rxRes = await api(`/api/doctor/${cardToken}/prescriptions`, {
    method: "POST",
    cookie: docCookie,
    body: {
      title: "Viral Fever Rx",
      diagnosis: "Acute viral fever",
      medicines: [{ name: "Napa", dose: "500mg", when: "1+0+1", meal: "After meal", time: "08:00" }],
      notes: "Hydrate well",
    },
  });
  assert.equal(rxRes.status, 201);
  assert.equal(rxRes.json.prescription.source, "doctor_portal");

  // Modify & delete forbidden (403)
  assert.equal(
    (await api(`/api/doctor/${cardToken}/prescriptions`, { method: "PUT", cookie: docCookie })).status,
    403
  );
  assert.equal(
    (await api(`/api/doctor/${cardToken}/prescriptions`, { method: "DELETE", cookie: docCookie })).status,
    403
  );

  // Immediately visible on public QR card
  const qrCard = await api(`/api/users/card/${cardToken}`);
  assert.equal(qrCard.status, 200);
  assert.ok(qrCard.json.card.prescriptions.some((p) => p.title === "Viral Fever Rx"));

  // Patient Navbar Notifications received doctor access + new prescription entries
  await new Promise((r) => setTimeout(r, 150));
  const notifs = await api("/api/notifications", { token: patientToken });
  assert.equal(notifs.status, 200);
  assert.ok(notifs.json.unreadCount >= 1);
  const markAll = await api("/api/notifications", {
    method: "PATCH",
    token: patientToken,
    body: { markAllRead: true },
  });
  assert.equal(markAll.status, 200);
  assert.equal(markAll.json.unreadCount, 0);

  // Revoking doctor sessions immediately invalidates the old doctor cookie
  await api("/api/users/me/doctor-access", {
    method: "PUT",
    token: patientToken,
    body: { revokeSessions: true },
  });
  const revoked = await api(`/api/doctor/${cardToken}/records`, { cookie: docCookie });
  assert.equal(revoked.status, 401);
});
