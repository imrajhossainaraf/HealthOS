import "server-only";
import { randomBytes } from "node:crypto";
import { MongoClient, ObjectId } from "mongodb";
import { getConfig } from "./config.js";

const globalState =
  globalThis.__healthosMongo ||
  (globalThis.__healthosMongo = { clientPromise: null, uri: null });

export const DEFAULT_CARD_PRIVACY = {
  enabled: true,
  showName: true,
  showPhoto: true,
  showPersonalInfo: true,
  showBloodGroup: true,
  showAllergies: true,
  showWarnings: true,
  showConditions: true,
  showMedications: true,
  showPrescriptions: true,
  showVitals: true,
  showMedHistory: true,
  showDocuments: true,
  showContacts: true,
  showGuardianPhone: true,
  notifyOnScan: true,
};

export function newRandomToken() {
  return randomBytes(24).toString("base64url");
}

/** Serverless-safe cached MongoClient connection pool. */
export async function getMongoClient() {
  const { mongoUri } = getConfig();
  if (!globalState.clientPromise || globalState.uri !== mongoUri) {
    const client = new MongoClient(mongoUri, {
      maxPoolSize: 10,
      minPoolSize: 0,
      maxIdleTimeMS: 30_000,
      serverSelectionTimeoutMS: 8_000,
    });
    globalState.uri = mongoUri;
    globalState.clientPromise = client.connect().catch((err) => {
      globalState.clientPromise = null;
      throw err;
    });
  }
  return globalState.clientPromise;
}

export async function getDb() {
  const client = await getMongoClient();
  const { dbName } = getConfig();
  return client.db(dbName);
}

export async function closeDb() {
  if (!globalState.clientPromise) return;
  try {
    const client = await globalState.clientPromise;
    await client.close();
  } finally {
    globalState.clientPromise = null;
    globalState.uri = null;
  }
}

export async function getCollections() {
  const db = await getDb();
  return {
    users: db.collection("users"),
    documents: db.collection("documents"),
    donors: db.collection("donors"),
    alerts: db.collection("alerts"),
    otps: db.collection("otps"),
    oauthCodes: db.collection("oauthCodes"),
    pushSubs: db.collection("pushSubscriptions"),
    auditLogs: db.collection("auditLogs"),
    partnerWaitlist: db.collection("partnerWaitlist"),
    vitals: db.collection("vitals"),
    doseLogs: db.collection("doseLogs"),
    careInvites: db.collection("careInvites"),
    careMemberships: db.collection("careMemberships"),
    doctorSummaries: db.collection("doctorSummaries"),
    bloodRequests: db.collection("bloodRequests"),
    organizations: db.collection("organizations"),
    volunteerPresence: db.collection("volunteerPresence"),
    medicalDocuments: db.collection("medicalDocuments"),
    notifications: db.collection("notifications"),
    medicineReminders: db.collection("medicineReminders"),
    doctors: db.collection("doctors"),
    appointments: db.collection("appointments"),
    hospitalBedReports: db.collection("hospitalBedReports"),
  };
}

/** Ensure legacy accounts have publicCardToken, panicToken, and cardPrivacy. */
export async function ensureUserTokens(userDoc) {
  if (!userDoc?._id) return userDoc;
  const patch = {};
  if (!userDoc.publicCardToken) patch.publicCardToken = newRandomToken();
  if (!userDoc.panicToken) patch.panicToken = newRandomToken();
  if (!userDoc.cardPrivacy) patch.cardPrivacy = { ...DEFAULT_CARD_PRIVACY };
  if (typeof userDoc.tokenVersion !== "number") patch.tokenVersion = 0;

  if (Object.keys(patch).length > 0) {
    const { users } = await getCollections();
    await users.updateOne({ _id: userDoc._id }, { $set: patch });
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
