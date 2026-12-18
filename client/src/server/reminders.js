import "server-only";
// Timezone-aware scheduled medicine reminder push engine.
// - Production: schedules exact-minute delayed Upstash QStash callbacks that self-chain daily
//   (~1 message per scheduled dose, zero polling waste, works even when PWA/browser is closed).
// - Local dev / test: falls back to tracked local setTimeout timers + checkDueRemindersForUser safety net.
import { Client as QStashClient } from "@upstash/qstash";
import { mongoMemberFilter, normalizeMemberId } from "../lib/memberScope.js";
import { getConfig } from "./config.js";
import { getCollections, toObjectId } from "./db.js";
import { createNotification } from "./notifications.js";
import { sendPushToUser } from "./push.js";
import { emitToUser } from "./realtime.js";

const HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DEFAULT_TZ = "Asia/Dhaka";

const globalRem =
  globalThis.__healthosReminders ||
  (globalThis.__healthosReminders = { localTimers: new Map(), qstash: null, qstashToken: "" });

function getQStash() {
  const { qstash } = getConfig();
  if (!qstash.enabled) return null;
  const sig = `${qstash.url}|${qstash.token}`;
  if (!globalRem.qstash || globalRem.qstashToken !== sig) {
    globalRem.qstash = new QStashClient({
      token: qstash.token,
      ...(qstash.url ? { baseUrl: qstash.url } : {}),
    });
    globalRem.qstashToken = sig;
  }
  return globalRem.qstash;
}

function isPublicCallbackUrl(url) {
  try {
    const u = new URL(url);
    return (
      (u.protocol === "https:" || u.protocol === "http:") &&
      u.hostname !== "localhost" &&
      u.hostname !== "127.0.0.1" &&
      u.hostname !== "::1"
    );
  } catch {
    return false;
  }
}

export function sanitizeTimezone(tz) {
  const clean = String(tz || "").trim();
  if (!clean) return DEFAULT_TZ;
  try {
    Intl.DateTimeFormat("en-US", { timeZone: clean }).format(new Date());
    return clean;
  } catch {
    return DEFAULT_TZ;
  }
}

/** Extract local YYYY-MM-DD, HH, MM, SS in the target IANA timezone. */
export function getZonedParts(date, timeZone = DEFAULT_TZ) {
  const tz = sanitizeTimezone(timeZone);
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const map = {};
  for (const p of fmt.formatToParts(date)) {
    if (p.type !== "literal") map[p.type] = p.value;
  }
  const hour = map.hour === "24" ? "00" : map.hour;
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(hour),
    minute: Number(map.minute),
    second: Number(map.second),
    dateKey: `${map.year}-${map.month}-${map.day}`,
    hhmm: `${hour}:${map.minute}`,
  };
}

/** Convert a wall-clock local date + HH:MM in `timeZone` to an exact UTC Date (handles DST). */
function zonedWallClockToUtc(year, month, day, hour, minute, timeZone) {
  const tz = sanitizeTimezone(timeZone);
  let guess = Date.UTC(year, month - 1, day, hour, minute, 0);
  // Two-pass offset convergence handles all half-hour/DST timezone offsets accurately.
  for (let i = 0; i < 2; i += 1) {
    const parts = getZonedParts(new Date(guess), tz);
    const asUtc = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second
    );
    const target = Date.UTC(year, month - 1, day, hour, minute, 0);
    guess += target - asUtc;
  }
  return new Date(guess);
}

/**
 * Compute the next UTC timestamp when `timeHHMM` occurs in `timeZone` strictly after `afterDate`.
 * Returns `{ fireAt: Date, dateKey: "YYYY-MM-DD", slot: "HH:MM" }`.
 */
export function computeNextFireDate(timeHHMM, timeZone = DEFAULT_TZ, afterDate = new Date()) {
  const m = String(timeHHMM || "").trim().match(HHMM_RE);
  if (!m) return null;
  const targetH = Number(m[1]);
  const targetM = Number(m[2]);
  const tz = sanitizeTimezone(timeZone);
  const nowParts = getZonedParts(afterDate, tz);

  let candidate = zonedWallClockToUtc(
    nowParts.year,
    nowParts.month,
    nowParts.day,
    targetH,
    targetM,
    tz
  );
  // If that wall-clock slot is already in the past (or <= 10s away), advance to tomorrow.
  if (candidate.getTime() <= afterDate.getTime() + 10_000) {
    const tomorrowBase = new Date(
      Date.UTC(nowParts.year, nowParts.month - 1, nowParts.day + 1, 12, 0, 0)
    );
    const tParts = getZonedParts(tomorrowBase, tz);
    candidate = zonedWallClockToUtc(tParts.year, tParts.month, tParts.day, targetH, targetM, tz);
  }
  const fireParts = getZonedParts(candidate, tz);
  return {
    fireAt: candidate,
    dateKey: fireParts.dateKey,
    slot: `${m[1]}:${m[2]}`,
  };
}

/** Normalize reminder times from a medicine entry (`times[]` and/or `time`). */
export function extractMedicineTimes(med) {
  const set = new Set();
  if (Array.isArray(med?.times)) {
    for (const t of med.times) {
      const clean = String(t || "").trim();
      if (HHMM_RE.test(clean)) set.add(clean);
    }
  }
  if (typeof med?.time === "string") {
    const clean = med.time.trim();
    if (HHMM_RE.test(clean)) set.add(clean);
  }
  return [...set].sort();
}

function clearLocalReminderTimers(reminderId) {
  const key = String(reminderId || "");
  const timers = globalRem.localTimers.get(key);
  if (timers) {
    for (const t of timers) clearTimeout(t);
    globalRem.localTimers.delete(key);
  }
}

async function cancelScheduledCallbacks(reminderDoc) {
  const id = reminderDoc?._id?.toString?.() || String(reminderDoc || "");
  clearLocalReminderTimers(id);
  const qstash = getQStash();
  const idSet = new Set(
    Array.isArray(reminderDoc?.qstashMessageIds) ? reminderDoc.qstashMessageIds : []
  );
  if (reminderDoc?.qstashBySlot && typeof reminderDoc.qstashBySlot === "object") {
    for (const mid of Object.values(reminderDoc.qstashBySlot)) {
      if (mid) idSet.add(mid);
    }
  }
  const msgIds = [...idSet].filter(Boolean);
  if (qstash && msgIds.length > 0) {
    await Promise.all(msgIds.map((mid) => qstash.messages.delete(mid).catch(() => {})));
  }
}

/** Cancel and delete every scheduled medicine reminder for a user (e.g. on account deletion). */
export async function cancelAllUserReminders(userId) {
  const uid = String(userId || "");
  if (!uid) return;
  const { medicineReminders } = await getCollections();
  const rows = await medicineReminders.find({ userId: uid }).toArray();
  await Promise.all(rows.map((row) => cancelScheduledCallbacks(row).catch(() => {})));
  await medicineReminders.deleteMany({ userId: uid });
}

async function scheduleSingleSlot(reminderDoc, slot, { origin } = {}) {
  const cfg = getConfig();
  const next = computeNextFireDate(slot, reminderDoc.timezone, new Date());
  if (!next) return { messageId: null, fireAt: null };

  const reminderId = reminderDoc._id.toString();
  const delayMs = Math.max(1000, next.fireAt.getTime() - Date.now());
  const delaySec = Math.max(1, Math.ceil(delayMs / 1000));
  const baseUrl = (origin || cfg.siteUrl).replace(/\/+$/, "");
  const targetUrl = `${baseUrl}/api/internal/reminders/fire`;
  const qstash = getQStash();

  if (qstash && isPublicCallbackUrl(targetUrl)) {
    try {
      const res = await qstash.publishJSON({
        url: targetUrl,
        body: {
          reminderId,
          slot: next.slot,
          expectedDateKey: next.dateKey,
        },
        delay: delaySec,
        retries: 2,
      });
      return { messageId: res?.messageId || null, fireAt: next.fireAt };
    } catch (err) {
      console.error("[reminders] QStash schedule failed:", err?.message || err);
    }
  }

  // Local dev fallback: schedule in-process timer if firing within 24h.
  if (delayMs <= 24 * 3600_000) {
    const t = setTimeout(() => {
      fireMedicineReminder(reminderId, {
        slot: next.slot,
        expectedDateKey: next.dateKey,
        origin,
      }).catch((err) => console.error("[reminders] local fire failed:", err?.message || err));
    }, delayMs);
    t.unref?.();
    const existing = globalRem.localTimers.get(reminderId) || [];
    existing.push(t);
    globalRem.localTimers.set(reminderId, existing);
  }

  return { messageId: null, fireAt: next.fireAt };
}

/**
 * Synchronize all scheduled medicine reminders for a user from their saved prescriptions array.
 * Cancels removed/changed QStash jobs and schedules exact-minute callbacks for every active slot.
 */
export async function syncMedicineReminders(
  userId,
  prescriptions,
  { origin, timezone } = {}
) {
  const uid = String(userId || "");
  if (!uid) return { synced: 0 };

  const { users, medicineReminders } = await getCollections();
  let tz = timezone;
  if (!tz) {
    const oid = toObjectId(uid);
    const u = oid
      ? await users.findOne({ _id: oid }, { projection: { timezone: 1 } })
      : null;
    tz = u?.timezone || DEFAULT_TZ;
  }
  tz = sanitizeTimezone(tz);

  const desired = new Map();
  const rxList = Array.isArray(prescriptions) ? prescriptions : [];
  for (const rx of rxList) {
    const memberId = normalizeMemberId(rx?.memberId);
    const memberName = String(rx?.memberName || "").trim();
    const meds = Array.isArray(rx?.medicines) ? rx.medicines : [];
    for (const m of meds) {
      if (!m?.name) continue;
      if (m.reminderEnabled === false) continue;
      const times = extractMedicineTimes(m);
      if (times.length === 0) continue;
      const baseKey = `${rx.id || rx.title || "rx"}:${m.id || m.name}:${m.when || ""}`;
      const medicineKey = memberId === "self" ? baseKey : `${memberId}:${baseKey}`;
      desired.set(medicineKey, {
        userId: uid,
        memberId,
        memberName,
        medicineKey,
        prescriptionId: rx.id || "",
        rxTitle: rx.title || "Prescription",
        medicineName: String(m.name).trim(),
        dose: String(m.dose || "").trim(),
        when: String(m.when || "").trim(),
        meal: String(m.meal || "").trim(),
        times,
        timezone: tz,
        enabled: true,
      });
    }
  }

  const existingRows = await medicineReminders.find({ userId: uid }).toArray();
  const existingByKey = new Map(existingRows.map((r) => [r.medicineKey, r]));

  // Remove stale reminders & cancel their scheduled QStash messages / timers
  for (const row of existingRows) {
    if (!desired.has(row.medicineKey)) {
      await cancelScheduledCallbacks(row);
      await medicineReminders.deleteOne({ _id: row._id });
    }
  }

  let synced = 0;
  for (const [key, item] of desired) {
    const prev = existingByKey.get(key);
    const sameSchedule =
      prev &&
      prev.enabled &&
      prev.timezone === item.timezone &&
      prev.medicineName === item.medicineName &&
      prev.dose === item.dose &&
      JSON.stringify(prev.times || []) === JSON.stringify(item.times);

    if (sameSchedule && prev.nextFireAt && new Date(prev.nextFireAt).getTime() > Date.now()) {
      synced += 1;
      continue;
    }

    if (prev) await cancelScheduledCallbacks(prev);

    const now = new Date();
    const upsertRes = await medicineReminders.findOneAndUpdate(
      { userId: uid, medicineKey: key },
      {
        $set: {
          ...item,
          updatedAt: now,
        },
        $setOnInsert: {
          createdAt: now,
          lastSentKey: "",
          qstashMessageIds: [],
          qstashBySlot: {},
          nextFireBySlot: {},
        },
      },
      { upsert: true, returnDocument: "after" }
    );
    const doc = upsertRes?.value ?? upsertRes;
    if (!doc?._id) continue;

    const qstashBySlot = {};
    const nextFireBySlot = {};
    const fireDates = [];
    for (const slot of item.times) {
      const sched = await scheduleSingleSlot(doc, slot, { origin });
      if (sched.messageId) qstashBySlot[slot] = sched.messageId;
      if (sched.fireAt) {
        nextFireBySlot[slot] = sched.fireAt.toISOString();
        fireDates.push(sched.fireAt);
      }
    }

    const msgIds = Object.values(qstashBySlot).filter(Boolean);
    const earliest = fireDates.length
      ? new Date(Math.min(...fireDates.map((d) => d.getTime())))
      : null;

    await medicineReminders.updateOne(
      { _id: doc._id },
      {
        $set: {
          qstashBySlot,
          nextFireBySlot,
          qstashMessageIds: msgIds,
          nextFireAt: earliest,
          updatedAt: new Date(),
        },
      }
    );
    synced += 1;
  }

  return { synced };
}

/**
 * Execute a scheduled medicine reminder:
 * - Skips if already taken today in `doseLogs`,
 * - Deduplicates atomically per `dateKey@slot`,
 * - Creates a Navbar Bell Notification + sends Web Push + emits Pusher event,
 * - Chains tomorrow's exact-minute QStash schedule automatically.
 */
export async function fireMedicineReminder(
  reminderId,
  { slot, expectedDateKey, origin } = {}
) {
  const oid = toObjectId(reminderId);
  if (!oid) return { fired: false, reason: "invalid_id" };

  const { medicineReminders, doseLogs } = await getCollections();
  const doc = await medicineReminders.findOne({ _id: oid, enabled: true });
  if (!doc) return { fired: false, reason: "not_found_or_disabled" };

  const tz = sanitizeTimezone(doc.timezone);
  const nowParts = getZonedParts(new Date(), tz);
  const dateKey = expectedDateKey || nowParts.dateKey;
  const activeSlot = slot || doc.times?.[0] || nowParts.hhmm;
  const dedupeKey = `${dateKey}@${activeSlot}`;

  // Always schedule the next day's occurrence for this slot so reminders keep repeating daily
  // without leaking old QStash IDs or overwriting an earlier sibling slot's nextFireAt.
  const chainNext = async () => {
    const sched = await scheduleSingleSlot(doc, activeSlot, { origin });
    const qstashBySlot = { ...(doc.qstashBySlot || {}) };
    if (sched.messageId) {
      qstashBySlot[activeSlot] = sched.messageId;
    } else {
      delete qstashBySlot[activeSlot];
    }

    const nextFireBySlot = { ...(doc.nextFireBySlot || {}) };
    if (sched.fireAt) {
      nextFireBySlot[activeSlot] = sched.fireAt.toISOString();
    }

    const nowMs = Date.now();
    const futureTimes = Object.values(nextFireBySlot)
      .map((iso) => new Date(iso).getTime())
      .filter((ms) => Number.isFinite(ms) && ms > nowMs);
    const earliest = futureTimes.length
      ? new Date(Math.min(...futureTimes))
      : sched.fireAt || null;

    await medicineReminders
      .updateOne(
        { _id: doc._id },
        {
          $set: {
            qstashBySlot,
            nextFireBySlot,
            qstashMessageIds: Object.values(qstashBySlot).filter(Boolean),
            ...(earliest ? { nextFireAt: earliest } : {}),
            updatedAt: new Date(),
          },
        }
      )
      .catch(() => {});
  };

  // Skip if user already logged this dose as taken today.
  const docMemberId = normalizeMemberId(doc.memberId);
  const alreadyTaken = await doseLogs.findOne({
    userId: doc.userId,
    dateKey,
    medicineKey: doc.medicineKey,
    ...(docMemberId === "self" ? mongoMemberFilter("self") : { memberId: docMemberId }),
    taken: true,
  });
  if (alreadyTaken) {
    await chainNext();
    return { fired: false, reason: "already_taken" };
  }

  // Atomic dedupe guard so retries never double-alert the user.
  const claim = await medicineReminders.updateOne(
    { _id: doc._id, lastSentKey: { $ne: dedupeKey } },
    { $set: { lastSentKey: dedupeKey, lastSentAt: new Date() } }
  );
  if (claim.modifiedCount === 0) {
    return { fired: false, reason: "already_sent" };
  }

  const memberPrefix =
    docMemberId !== "self" && doc.memberName ? `${doc.memberName} · ` : "";
  const title = `💊 ${memberPrefix}Medicine Reminder: ${doc.medicineName}`;
  const detailParts = [doc.dose, doc.meal, `Scheduled ${activeSlot}`].filter(Boolean);
  const body = detailParts.join(" · ");
  const url =
    docMemberId !== "self"
      ? `/family/${encodeURIComponent(docMemberId)}?tab=medications&take=${encodeURIComponent(doc.medicineKey)}`
      : `/dashboard?take=${encodeURIComponent(doc.medicineKey)}`;

  await Promise.all([
    createNotification(doc.userId, {
      category: "medicine",
      title,
      body,
      url,
      urgent: false,
      meta: {
        memberId: docMemberId,
        medicineKey: doc.medicineKey,
        medicineName: doc.medicineName,
        dose: doc.dose || "",
        dateKey,
        slot: activeSlot,
      },
    }),
    emitToUser(doc.userId, "medicine:reminder", {
      medicineKey: doc.medicineKey,
      medicineName: doc.medicineName,
      dose: doc.dose || "",
      meal: doc.meal || "",
      slot: activeSlot,
      dateKey,
    }),
    sendPushToUser(doc.userId, {
      title,
      body,
      url,
      tag: `med-${doc._id.toString()}-${dateKey}-${activeSlot}`,
      urgent: false,
    }).catch(() => {}),
  ]);

  await chainNext();
  return { fired: true, dateKey, slot: activeSlot };
}

/**
 * Safety net for localhost / cold-start timers: checks if any enabled reminder for `userId`
 * is due now (within the current 10-minute window) and fires it immediately if unsent & untaken.
 */
export async function checkDueRemindersForUser(userId, { origin } = {}) {
  const uid = String(userId || "");
  if (!uid) return { checked: 0, fired: 0 };

  const { medicineReminders } = await getCollections();
  const rows = await medicineReminders.find({ userId: uid, enabled: true }).toArray();
  const now = new Date();
  let fired = 0;

  for (const row of rows) {
    const tz = sanitizeTimezone(row.timezone);
    const parts = getZonedParts(now, tz);
    const nowMin = parts.hour * 60 + parts.minute;
    for (const slot of row.times || []) {
      const m = String(slot).match(HHMM_RE);
      if (!m) continue;
      const slotMin = Number(m[1]) * 60 + Number(m[2]);
      const diff = nowMin - slotMin;
      if (diff >= 0 && diff <= 10) {
        const dedupeKey = `${parts.dateKey}@${slot}`;
        if (row.lastSentKey === dedupeKey) continue;
        const res = await fireMedicineReminder(row._id.toString(), {
          slot,
          expectedDateKey: parts.dateKey,
          origin,
        });
        if (res.fired) fired += 1;
      }
    }
  }

  return { checked: rows.length, fired };
}
