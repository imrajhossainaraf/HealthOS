// Standalone idempotent MongoDB index creation & self-heal migration script.
// Run once per environment (or in pre-deploy hook) so serverless cold starts
// never pay ~30 createIndex() roundtrips:
//   npm run db:indexes
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { MongoClient } from "mongodb";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

// Load .env.local then .env without overriding real environment variables.
for (const file of [".env.local", ".env"]) {
  try {
    const raw = readFileSync(resolve(ROOT, file), "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^\s*([\w.-]+)\s*=\s*(.*)\s*$/);
      if (m && !(m[1] in process.env)) {
        process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
      }
    }
  } catch {
    /* file optional */
  }
}

export async function ensureIndexes(db) {
  await Promise.all([
    db.collection("users").createIndex({ email: 1 }, { unique: true }),
    db.collection("users").createIndex({ phone: 1 }, { unique: true, sparse: true }),
    db.collection("users").createIndex({ publicCardToken: 1 }, { unique: true, sparse: true }),
    db.collection("users").createIndex({ panicToken: 1 }, { unique: true, sparse: true }),
    db.collection("users").createIndex({ lastLocation: "2dsphere" }, { sparse: true }),
    db.collection("documents").createIndex({ userId: 1, key: 1 }, { unique: true }),
    db.collection("donors").createIndex({ blood_group: 1 }),
    db.collection("donors").createIndex({ createdAt: -1 }),
    db.collection("donors").createIndex({ userId: 1 }),
    db.collection("alerts").createIndex({ createdAt: 1 }, { expireAfterSeconds: 86400 }),
    db.collection("alerts").createIndex({ userId: 1, status: 1 }),
    db.collection("alerts").createIndex({ status: 1, stage: 1, createdAt: -1 }),
    db.collection("otps").createIndex({ createdAt: 1 }, { expireAfterSeconds: 900 }),
    db.collection("otps").createIndex({ email: 1, purpose: 1 }),
    db.collection("oauthCodes").createIndex({ createdAt: 1 }, { expireAfterSeconds: 60 }),
    db.collection("oauthCodes").createIndex({ codeHash: 1 }, { unique: true }),
    db.collection("pushSubscriptions").createIndex({ endpoint: 1 }, { unique: true }),
    db.collection("pushSubscriptions").createIndex({ userId: 1 }),
    db.collection("auditLogs").createIndex({ userId: 1, createdAt: -1 }),
    db.collection("auditLogs").createIndex({ createdAt: -1 }),
    db.collection("partnerWaitlist").createIndex({ email: 1 }, { unique: true }),
    db.collection("vitals").createIndex({ userId: 1, recordedAt: -1 }),
    db.collection("vitals").createIndex({ userId: 1, memberId: 1, recordedAt: -1 }),
    db.collection("doseLogs").createIndex({ userId: 1, dateKey: 1 }),
    db.collection("doseLogs").createIndex({ userId: 1, memberId: 1, dateKey: 1 }),
    db.collection("careInvites").createIndex({ token: 1 }, { unique: true }),
    db.collection("careInvites").createIndex({ ownerUserId: 1, createdAt: -1 }),
    db.collection("careMemberships").createIndex({ ownerUserId: 1, memberUserId: 1 }, { unique: true }),
    db.collection("careMemberships").createIndex({ memberUserId: 1 }),
    db.collection("doctorSummaries").createIndex({ token: 1 }, { unique: true }),
    db.collection("doctorSummaries").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection("bloodRequests").createIndex({ status: 1, createdAt: -1 }),
    db.collection("bloodRequests").createIndex({ userId: 1, createdAt: -1 }),
    db.collection("organizations").createIndex({ slug: 1 }, { unique: true }),
    db.collection("volunteerPresence").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection("volunteerPresence").createIndex({ location: "2dsphere" }),
    db.collection("medicalDocuments").createIndex({ userId: 1, createdAt: -1 }),
    db.collection("medicalDocuments").createIndex({ userId: 1, memberId: 1, createdAt: -1 }),
    db.collection("notifications").createIndex({ userId: 1, createdAt: -1 }),
    db.collection("notifications").createIndex({ userId: 1, readAt: 1 }),
    db.collection("notifications").createIndex({ createdAt: 1 }, { expireAfterSeconds: 30 * 86400 }),
    db.collection("medicineReminders").createIndex({ userId: 1, medicineKey: 1 }, { unique: true }),
    db.collection("medicineReminders").createIndex({ enabled: 1, nextFireAt: 1 }),
    db.collection("doctors").createIndex({ userId: 1 }, { unique: true }),
    db.collection("doctors").createIndex({ active: 1, specialty: 1 }),
    db.collection("doctors").createIndex({ area: 1 }),
    db.collection("doctors").createIndex({ location: "2dsphere" }, { sparse: true }),
    db.collection("appointments").createIndex(
      { doctorId: 1, dateKey: 1, startTime: 1 },
      {
        unique: true,
        partialFilterExpression: { status: { $in: ["pending", "confirmed"] } },
      }
    ),
    db.collection("appointments").createIndex({ patientUserId: 1, dateKey: -1 }),
    db.collection("appointments").createIndex({ patientUserId: 1, memberId: 1, dateKey: -1 }),
    db.collection("appointments").createIndex({ doctorUserId: 1, status: 1, dateKey: 1 }),
    db.collection("hospitalBedReports").createIndex({ hospitalId: 1, updatedAt: -1 }),
  ]);

  // Self-heal: drop empty phone strings so sparse unique index ignores them.
  await db.collection("users").updateMany({ phone: "" }, { $unset: { phone: "" } });
}

const isCli = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCli) {
  const mongoUri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017";
  const dbName = process.env.MONGODB_DB || "healthos";
  const client = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 8000 });
  try {
    await client.connect();
    const db = client.db(dbName);
    await ensureIndexes(db);
    console.log(`[db:indexes] Verified all indexes on MongoDB database "${dbName}".`);
  } catch (err) {
    console.error("[db:indexes] Failed:", err?.message || err);
    process.exitCode = 1;
  } finally {
    await client.close().catch(() => {});
  }
}
