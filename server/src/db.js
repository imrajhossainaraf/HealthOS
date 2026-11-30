// MongoDB persistence layer.
import { randomBytes } from "node:crypto";
import { MongoClient, ObjectId } from "mongodb";
import { config } from "./config.js";

const client = new MongoClient(config.mongoUri, {
  serverSelectionTimeoutMS: 8000,
});

let database = null;

export const DEFAULT_CARD_PRIVACY = {
  enabled: true,
  showName: true,
  showBloodGroup: true,
  showAllergies: true,
  showConditions: false,
  showMedications: false,
  showContacts: true,
  showGuardianPhone: true,
  notifyOnScan: true,
};

export function newRandomToken() {
  return randomBytes(24).toString("base64url");
}

/** Connect once and ensure indexes. Call before the server starts listening. */
export async function connectDb() {
  if (database) return database;
  await client.connect();
  database = client.db(config.dbName);

  await Promise.all([
    database.collection("users").createIndex({ email: 1 }, { unique: true }),
    database.collection("users").createIndex({ phone: 1 }, { unique: true, sparse: true }),
    database.collection("users").createIndex({ publicCardToken: 1 }, { unique: true, sparse: true }),
    database.collection("users").createIndex({ panicToken: 1 }, { unique: true, sparse: true }),
    database.collection("users").createIndex({ lastLocation: "2dsphere" }, { sparse: true }),
    database.collection("documents").createIndex({ userId: 1, key: 1 }, { unique: true }),
    database.collection("donors").createIndex({ blood_group: 1 }),
    database.collection("donors").createIndex({ createdAt: -1 }),
    database.collection("donors").createIndex({ userId: 1 }),
    database.collection("alerts").createIndex({ createdAt: 1 }, { expireAfterSeconds: 86400 }),
    database.collection("alerts").createIndex({ userId: 1, status: 1 }),
    database.collection("otps").createIndex({ createdAt: 1 }, { expireAfterSeconds: 900 }),
    database.collection("otps").createIndex({ email: 1, purpose: 1 }),
    database.collection("oauthCodes").createIndex({ createdAt: 1 }, { expireAfterSeconds: 60 }),
    database.collection("oauthCodes").createIndex({ codeHash: 1 }, { unique: true }),
    database.collection("pushSubscriptions").createIndex({ endpoint: 1 }, { unique: true }),
    database.collection("pushSubscriptions").createIndex({ userId: 1 }),
    database.collection("auditLogs").createIndex({ userId: 1, createdAt: -1 }),
    database.collection("auditLogs").createIndex({ createdAt: -1 }),
    database.collection("partnerWaitlist").createIndex({ email: 1 }, { unique: true }),
    database.collection("vitals").createIndex({ userId: 1, recordedAt: -1 }),
    database.collection("doseLogs").createIndex({ userId: 1, dateKey: 1 }),
    database.collection("careInvites").createIndex({ token: 1 }, { unique: true }),
    database.collection("careInvites").createIndex({ ownerUserId: 1, createdAt: -1 }),
    database.collection("careMemberships").createIndex({ ownerUserId: 1, memberUserId: 1 }, { unique: true }),
    database.collection("careMemberships").createIndex({ memberUserId: 1 }),
    database.collection("doctorSummaries").createIndex({ token: 1 }, { unique: true }),
    database.collection("doctorSummaries").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    database.collection("bloodRequests").createIndex({ status: 1, createdAt: -1 }),
    database.collection("bloodRequests").createIndex({ userId: 1, createdAt: -1 }),
    database.collection("organizations").createIndex({ slug: 1 }, { unique: true }),
  ]);

  // Self-heal: drop empty phone strings so sparse unique index ignores them.
  await database.collection("users").updateMany(
    { phone: "" },
    { $unset: { phone: "" } }
  );

  return database;
}

export async function closeDb() {
  await client.close();
  database = null;
}

/** Lazy collection accessors (valid only after connectDb). */
export const collections = {
  users: () => database.collection("users"),
  documents: () => database.collection("documents"),
  donors: () => database.collection("donors"),
  alerts: () => database.collection("alerts"),
  otps: () => database.collection("otps"),
  oauthCodes: () => database.collection("oauthCodes"),
  pushSubs: () => database.collection("pushSubscriptions"),
  auditLogs: () => database.collection("auditLogs"),
  partnerWaitlist: () => database.collection("partnerWaitlist"),
  vitals: () => database.collection("vitals"),
  doseLogs: () => database.collection("doseLogs"),
  careInvites: () => database.collection("careInvites"),
  careMemberships: () => database.collection("careMemberships"),
  doctorSummaries: () => database.collection("doctorSummaries"),
  bloodRequests: () => database.collection("bloodRequests"),
  organizations: () => database.collection("organizations"),
};

/** Ensure legacy accounts have publicCardToken, panicToken, and cardPrivacy. */
export async function ensureUserTokens(userDoc) {
  if (!userDoc?._id) return userDoc;
  const patch = {};
  if (!userDoc.publicCardToken) patch.publicCardToken = newRandomToken();
  if (!userDoc.panicToken) patch.panicToken = newRandomToken();
  if (!userDoc.cardPrivacy) patch.cardPrivacy = { ...DEFAULT_CARD_PRIVACY };
  if (typeof userDoc.tokenVersion !== "number") patch.tokenVersion = 0;

  if (Object.keys(patch).length > 0) {
    await collections.users().updateOne({ _id: userDoc._id }, { $set: patch });
    return { ...userDoc, ...patch };
  }
  return userDoc;
}

/** Shape a user document for API responses (never leak passwordHash or internal tokens). */
export function publicUser(doc) {
  if (!doc) return null;
  return {
    id: doc._id.toString(),
    email: doc.email,
    name: doc.name || "",
    phone: doc.phone || "",
    verified: Boolean(doc.verified),
    authProvider: doc.authProvider || "password",
    hasPassword: Boolean(doc.passwordHash),
    created_at: doc.created_at,
  };
}

/** Safely build an ObjectId from a string id; returns null if malformed. */
export function toObjectId(id) {
  try {
    return new ObjectId(id);
  } catch {
    return null;
  }
}
