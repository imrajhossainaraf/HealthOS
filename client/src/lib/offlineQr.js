import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";

export const OFFLINE_QR_VERSION = 1;
export const DEFAULT_MAX_ENCODED_CHARS = 580;

export const VITAL_LABELS = {
  bp: "Blood Pressure",
  sugar: "Blood Sugar",
  spo2: "Oxygen (SpO2)",
  temp: "Temperature",
  hr: "Heart Rate",
  weight: "Weight",
};

const VITAL_PRIORITY = ["bp", "sugar", "spo2", "hr", "temp", "weight"];

function bytesToBase64Url(bytes) {
  let b64 = "";
  if (typeof btoa === "function") {
    let bin = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    b64 = btoa(bin);
  } else if (typeof Buffer !== "undefined") {
    b64 = Buffer.from(bytes).toString("base64");
  }
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(str) {
  const normalized = String(str || "")
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + "=".repeat(padLen);

  if (typeof atob === "function") {
    const bin = atob(padded);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  }
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(padded, "base64"));
  }
  throw new Error("Base64 decoder unavailable");
}

function cleanStr(val, maxLen = 60) {
  if (val == null) return "";
  const s = String(val).replace(/\s+/g, " ").trim();
  if (!s) return "";
  return s.length > maxLen ? `${s.slice(0, maxLen - 1)}…` : s;
}

function cleanList(val, maxItems = 8, maxItemLen = 40) {
  const raw = Array.isArray(val)
    ? val
    : typeof val === "string"
    ? val.split(",")
    : [];
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    const s = cleanStr(item, maxItemLen);
    if (!s || seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase());
    out.push(s);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function calcAgeYears(dob) {
  if (!dob) return null;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  const years = Math.floor((Date.now() - d.getTime()) / (365.25 * 24 * 3600 * 1000));
  return years >= 0 && years <= 130 ? years : null;
}

function formatVitalValue(v) {
  if (!v || typeof v !== "object") return "";
  if (v.type === "bp") {
    if (v.systolic == null || v.diastolic == null) return "";
    return `${v.systolic}/${v.diastolic} ${cleanStr(v.unit || "mmHg", 10)}`.trim();
  }
  if (v.value == null || v.value === "") return "";
  return `${v.value} ${cleanStr(v.unit || "", 12)}`.trim();
}

export function compactLatestVitals(vitalsList) {
  const byType = new Map();

  const items = Array.isArray(vitalsList)
    ? vitalsList
    : vitalsList && typeof vitalsList === "object"
    ? Object.values(vitalsList)
    : [];

  for (const v of items) {
    if (!v || typeof v !== "object" || !v.type) continue;
    const type = cleanStr(v.type, 12);
    const val = formatVitalValue(v);
    if (!type || !val) continue;
    const ts = v.recordedAt ? new Date(v.recordedAt).getTime() : 0;
    const prev = byType.get(type);
    if (!prev || ts >= prev.ts) {
      byType.set(type, {
        type,
        val: cleanStr(val, 24),
        risk: cleanStr(v.risk || "normal", 12),
        ts: Number.isNaN(ts) ? 0 : ts,
      });
    }
  }

  const ordered = [];
  for (const t of VITAL_PRIORITY) {
    const entry = byType.get(t);
    if (entry) {
      ordered.push([entry.type, entry.val, entry.risk]);
      byType.delete(t);
    }
    if (ordered.length >= 4) break;
  }
  if (ordered.length < 4) {
    for (const entry of byType.values()) {
      ordered.push([entry.type, entry.val, entry.risk]);
      if (ordered.length >= 4) break;
    }
  }
  return ordered;
}

function stripEmptyKeys(obj) {
  const next = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null || v === "") continue;
    if (Array.isArray(v) && v.length === 0) continue;
    if (typeof v === "object" && !Array.isArray(v) && Object.keys(v).length === 0) continue;
    next[k] = v;
  }
  return next;
}

/**
 * Build a compact, privacy-filtered clinical & emergency snapshot.
 * Strictly excludes vault-locked PII: nid, guardianNid, address, dob, photoDataUrl, email.
 */
export function buildOfflineSnapshot({
  profile = {},
  contacts = [],
  cardPrivacy = null,
  latestVitals = [],
  memberRelation = "",
  emergencyNotes = "",
} = {}) {
  const p = profile && typeof profile === "object" ? profile : {};
  const hasPrivacy = Boolean(cardPrivacy && typeof cardPrivacy === "object");
  const ts = new Date().toISOString().slice(0, 10);

  if (hasPrivacy && cardPrivacy.enabled === false) {
    return { v: OFFLINE_QR_VERSION, disabled: 1, ts };
  }

  const allow = (key) => (!hasPrivacy ? true : cardPrivacy[key] !== false);

  const safeContacts = allow("showContacts")
    ? (Array.isArray(contacts) ? contacts : [])
        .map((c) => {
          if (!c || typeof c !== "object") return null;
          const n = cleanStr(c.name, 28);
          const r = cleanStr(c.relation, 16);
          const ph = cleanStr(c.phone, 24);
          if (!n && !ph) return null;
          return stripEmptyKeys({ n, r, p: ph });
        })
        .filter(Boolean)
        .slice(0, 3)
    : [];

  const guardian =
    allow("showGuardianPhone") && (p.guardianName || p.guardianPhone)
      ? stripEmptyKeys({
          n: cleanStr(p.guardianName, 30),
          p: cleanStr(p.guardianPhone, 24),
        })
      : null;

  const age = allow("showPersonalInfo") ? calcAgeYears(p.dob) : null;

  const snapshot = stripEmptyKeys({
    v: OFFLINE_QR_VERSION,
    n: allow("showName") ? cleanStr(p.name, 60) : "HealthORE Member",
    a: age != null ? age : undefined,
    g: allow("showPersonalInfo") ? cleanStr(p.gender, 16) : "",
    ph: allow("showPersonalInfo") ? cleanStr(p.phone, 24) : "",
    ar: cleanStr(p.area || p.city, 40),
    rel: cleanStr(memberRelation, 24),
    b: allow("showBloodGroup") ? cleanStr(p.bloodGroup, 8) : "",
    w: allow("showWarnings") ? cleanList(p.criticalWarnings, 6, 48) : [],
    al: allow("showAllergies") ? cleanList(p.allergies, 8, 40) : [],
    c: allow("showConditions") ? cleanList(p.conditions, 8, 40) : [],
    m: allow("showMedications") ? cleanList(p.medications, 8, 44) : [],
    vt: allow("showVitals") ? compactLatestVitals(latestVitals) : [],
    nt: cleanStr(emergencyNotes || p.emergencyNotes, 120),
    gd: guardian && Object.keys(guardian).length > 0 ? guardian : undefined,
    ic: safeContacts,
    ts,
  });

  return snapshot;
}

function encodeOnce(obj) {
  const json = JSON.stringify(obj);
  const rawBytes = strToU8(json);
  const rawCandidate = `0.${bytesToBase64Url(rawBytes)}`;
  try {
    const deflated = deflateSync(rawBytes, { level: 9 });
    const deflatedCandidate = `1.${bytesToBase64Url(deflated)}`;
    return deflatedCandidate.length < rawCandidate.length
      ? deflatedCandidate
      : rawCandidate;
  } catch {
    return rawCandidate;
  }
}

function cloneSnapshot(s) {
  return JSON.parse(JSON.stringify(s || { v: OFFLINE_QR_VERSION }));
}

/**
 * Encode an offline snapshot, applying triage-priority trimming if needed so
 * the final QR string stays fast and reliable to scan on standard phone cameras.
 */
export function encodeOfflinePayload(
  snapshot,
  { maxEncodedChars = DEFAULT_MAX_ENCODED_CHARS } = {}
) {
  const working = cloneSnapshot(snapshot);
  let encoded = encodeOnce(working);

  if (encoded.length <= maxEncodedChars) {
    return {
      encoded,
      truncated: Boolean(working.tr),
      byteLength: encoded.length,
      snapshot: working,
    };
  }

  const trimSteps = [
    (s) => {
      if (s.nt && s.nt.length > 50) s.nt = cleanStr(s.nt, 50);
      else delete s.nt;
    },
    (s) => {
      delete s.nt;
    },
    (s) => {
      if (Array.isArray(s.vt) && s.vt.length > 2) s.vt = s.vt.slice(0, 2);
      else delete s.vt;
    },
    (s) => {
      delete s.vt;
    },
    (s) => {
      if (Array.isArray(s.c) && s.c.length > 4) s.c = s.c.slice(0, 4);
      else if (Array.isArray(s.c) && s.c.length > 2) s.c = s.c.slice(0, 2);
      else delete s.c;
    },
    (s) => {
      if (Array.isArray(s.m) && s.m.length > 4) s.m = s.m.slice(0, 4);
      else if (Array.isArray(s.m) && s.m.length > 2) s.m = s.m.slice(0, 2);
      else delete s.m;
    },
    (s) => {
      if (Array.isArray(s.ic) && s.ic.length > 2) s.ic = s.ic.slice(0, 2);
      else if (Array.isArray(s.ic) && s.ic.length > 1) s.ic = s.ic.slice(0, 1);
    },
    (s) => {
      if (Array.isArray(s.c) && s.c.length > 2) s.c = s.c.slice(0, 2);
      if (Array.isArray(s.m) && s.m.length > 2) s.m = s.m.slice(0, 2);
      if (Array.isArray(s.al) && s.al.length > 4) s.al = s.al.slice(0, 4);
      if (Array.isArray(s.w) && s.w.length > 3) s.w = s.w.slice(0, 3);
    },
    (s) => {
      delete s.c;
      delete s.ar;
      if (Array.isArray(s.ic) && s.ic.length > 1) s.ic = s.ic.slice(0, 1);
      if (Array.isArray(s.m) && s.m.length > 1) s.m = s.m.slice(0, 1);
    },
  ];

  for (const step of trimSteps) {
    working.tr = 1;
    step(working);
    encoded = encodeOnce(working);
    if (encoded.length <= maxEncodedChars) break;
  }

  return {
    encoded,
    truncated: Boolean(working.tr),
    byteLength: encoded.length,
    snapshot: working,
  };
}

function normalizeDecodedSnapshot(obj) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
  if (obj.v !== OFFLINE_QR_VERSION) return null;

  if (obj.disabled) {
    return {
      v: OFFLINE_QR_VERSION,
      disabled: 1,
      ts: cleanStr(obj.ts, 16) || undefined,
    };
  }

  return stripEmptyKeys({
    v: OFFLINE_QR_VERSION,
    n: cleanStr(obj.n, 60) || "HealthORE Member",
    a: typeof obj.a === "number" && obj.a >= 0 && obj.a <= 130 ? obj.a : undefined,
    g: cleanStr(obj.g, 16),
    ph: cleanStr(obj.ph, 24),
    ar: cleanStr(obj.ar, 40),
    rel: cleanStr(obj.rel, 24),
    b: cleanStr(obj.b, 8),
    w: Array.isArray(obj.w) ? cleanList(obj.w, 6, 48) : [],
    al: Array.isArray(obj.al) ? cleanList(obj.al, 8, 40) : [],
    c: Array.isArray(obj.c) ? cleanList(obj.c, 8, 40) : [],
    m: Array.isArray(obj.m) ? cleanList(obj.m, 8, 44) : [],
    vt: Array.isArray(obj.vt)
      ? obj.vt
          .filter((row) => Array.isArray(row) && row.length >= 2)
          .slice(0, 4)
          .map((row) => [
            cleanStr(row[0], 12),
            cleanStr(row[1], 24),
            cleanStr(row[2] || "normal", 12),
          ])
      : [],
    nt: cleanStr(obj.nt, 120),
    gd:
      obj.gd && typeof obj.gd === "object" && (obj.gd.n || obj.gd.p)
        ? stripEmptyKeys({
            n: cleanStr(obj.gd.n, 30),
            p: cleanStr(obj.gd.p, 24),
          })
        : undefined,
    ic: Array.isArray(obj.ic)
      ? obj.ic
          .filter((c) => c && typeof c === "object" && (c.n || c.p))
          .slice(0, 3)
          .map((c) =>
            stripEmptyKeys({
              n: cleanStr(c.n, 28),
              r: cleanStr(c.r, 16),
              p: cleanStr(c.p, 24),
            })
          )
      : [],
    ts: cleanStr(obj.ts, 16),
    tr: obj.tr ? 1 : undefined,
  });
}

export function decodeOfflinePayload(encoded) {
  try {
    const raw = String(encoded || "").trim();
    const dotIdx = raw.indexOf(".");
    if (dotIdx !== 1) return null;
    const prefix = raw[0];
    const body = raw.slice(2);
    if (!body || !/^[A-Za-z0-9_-]+$/.test(body)) return null;

    const bytes = base64UrlToBytes(body);
    let jsonText = "";
    if (prefix === "1") {
      jsonText = strFromU8(inflateSync(bytes));
    } else if (prefix === "0") {
      jsonText = strFromU8(bytes);
    } else {
      return null;
    }

    const parsed = JSON.parse(jsonText);
    return normalizeDecodedSnapshot(parsed);
  } catch {
    return null;
  }
}

export function formatPlainTextEmergencyQr(snapshot, { maxChars = 520 } = {}) {
  const s = snapshot || {};
  if (s.disabled) {
    return "HEALTHORE EMERGENCY ID\nStatus: Public QR Card Disabled";
  }

  const metaParts = [
    s.n || "HealthORE Member",
    s.a != null ? `${s.a}y` : null,
    s.g || null,
    s.rel || null,
  ].filter(Boolean);

  const lines = ["HEALTHORE EMERGENCY ID"];
  lines.push(`Name: ${metaParts.join(" · ")}`);
  if (s.b) lines.push(`Blood: ${s.b}`);
  if (s.w?.length) lines.push(`WARNINGS: ${s.w.join("; ")}`);
  if (s.al?.length) lines.push(`Allergies: ${s.al.join(", ")}`);
  if (s.m?.length) lines.push(`Meds: ${s.m.join(", ")}`);
  if (s.c?.length) lines.push(`Conditions: ${s.c.join(", ")}`);
  if (s.vt?.length) {
    lines.push(
      `Vitals: ${s.vt.map(([t, val]) => `${t.toUpperCase()} ${val}`).join("; ")}`
    );
  }
  if (s.gd && (s.gd.n || s.gd.p)) {
    lines.push(`Guardian: ${[s.gd.n, s.gd.p].filter(Boolean).join(" ")}`);
  }
  if (s.ic?.length) {
    lines.push(
      `ICE: ${s.ic
        .map((c) => [c.n, c.r ? `(${c.r})` : null, c.p].filter(Boolean).join(" "))
        .join("; ")}`
    );
  }
  if (s.nt) lines.push(`Notes: ${s.nt}`);
  if (s.ph) lines.push(`Phone: ${s.ph}`);
  if (s.ar) lines.push(`Area: ${s.ar}`);
  if (s.ts) lines.push(`Updated: ${s.ts}`);

  let text = lines.join("\n");
  if (text.length <= maxChars) return text;

  // Drop lower-priority lines cleanly to stay under maxChars
  const optionalPrefixes = ["Area:", "Phone:", "Notes:", "Vitals:", "Conditions:", "Updated:"];
  let pruned = [...lines];
  for (const pref of optionalPrefixes) {
    if (text.length <= maxChars) break;
    pruned = pruned.filter((l) => !l.startsWith(pref));
    text = pruned.join("\n");
  }
  return text.length > maxChars ? text.slice(0, maxChars) : text;
}

export function buildSmartQrPayload({
  origin = "",
  publicCardToken = null,
  snapshot,
  mode = "hybrid",
  maxEncodedChars = DEFAULT_MAX_ENCODED_CHARS,
} = {}) {
  const safeSnapshot = snapshot || { v: OFFLINE_QR_VERSION };

  if (mode === "plaintext") {
    const text = formatPlainTextEmergencyQr(safeSnapshot);
    return {
      text,
      mode: "plaintext",
      hasLiveToken: false,
      encoded: null,
      truncated: false,
      byteLength: text.length,
      snapshot: safeSnapshot,
    };
  }

  const baseOrigin = String(origin || "").replace(/\/+$/, "");
  const cleanToken = publicCardToken ? String(publicCardToken).trim() : "";
  const isEnabled = !safeSnapshot?.disabled;
  const hasLiveToken = Boolean(cleanToken && isEnabled);

  if (cleanToken && safeSnapshot?.disabled) {
    const urlPath = `/u/${encodeURIComponent(cleanToken)}`;
    const text = baseOrigin ? `${baseOrigin}${urlPath}` : urlPath;
    return {
      text,
      mode: "hybrid",
      hasLiveToken: false,
      encoded: null,
      truncated: false,
      byteLength: text.length,
      snapshot: safeSnapshot,
    };
  }

  const { encoded, truncated, snapshot: finalSnapshot } = encodeOfflinePayload(
    safeSnapshot,
    { maxEncodedChars }
  );

  const urlPath = hasLiveToken
    ? `/u/${encodeURIComponent(cleanToken)}`
    : "/u/offline";

  // During initial SSR frame before window.origin hydrates, fallback cleanly
  const text = baseOrigin
    ? `${baseOrigin}${urlPath}#h=${encoded}`
    : `${urlPath}#h=${encoded}`;

  return {
    text,
    mode: "hybrid",
    hasLiveToken,
    encoded,
    truncated,
    byteLength: text.length,
    snapshot: finalSnapshot,
  };
}

function parsePlainTextHealthQr(raw) {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return null;

  const header = lines[0].toUpperCase();
  const isNewHeader = header.startsWith("HEALTHORE EMERGENCY ID");
  const isLegacyHeader = header.startsWith("HEALTHORE EMERGENCY CARD");
  if (!isNewHeader && !isLegacyHeader) return null;

  const kv = new Map();
  for (const line of lines.slice(1)) {
    const idx = line.indexOf(":");
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = line.slice(idx + 1).trim();
    if (val) kv.set(key, val);
  }

  const rawName = kv.get("name") || "HealthORE Member";
  const nameSegments = rawName.split("·").map((s) => s.trim()).filter(Boolean);
  let name = nameSegments[0] || "HealthORE Member";
  let age;
  let gender = "";
  let rel = "";
  for (const seg of nameSegments.slice(1)) {
    const ageMatch = /^(\d{1,3})\s*y(?:rs?)?$/i.exec(seg);
    if (ageMatch) {
      age = Number(ageMatch[1]);
    } else if (/^(male|female|other)$/i.test(seg)) {
      gender = seg;
    } else if (!rel) {
      rel = seg;
    }
  }

  if (kv.get("status")?.toLowerCase().includes("disabled")) {
    return { v: OFFLINE_QR_VERSION, disabled: 1 };
  }

  const ic = [];
  const rawIce = kv.get("ice") || "";
  if (rawIce) {
    for (const part of rawIce.split(";").map((s) => s.trim()).filter(Boolean)) {
      const phoneMatch = /(\+?\d[\d\s-]{5,}\d)$/.exec(part);
      const p = phoneMatch ? phoneMatch[1].trim() : "";
      const head = (phoneMatch ? part.slice(0, phoneMatch.index) : part).trim();
      const relMatch = /\(([^)]+)\)\s*$/.exec(head);
      const r = relMatch ? relMatch[1].trim() : "";
      const n = (relMatch ? head.slice(0, relMatch.index) : head).trim();
      if (n || p) ic.push(stripEmptyKeys({ n, r, p }));
    }
  }

  let gd;
  const rawGuardian = kv.get("guardian") || "";
  if (rawGuardian) {
    const phoneMatch = /(\+?\d[\d\s-]{5,}\d)$/.exec(rawGuardian);
    const p = phoneMatch ? phoneMatch[1].trim() : "";
    const n = (phoneMatch ? rawGuardian.slice(0, phoneMatch.index) : rawGuardian).trim();
    if (n || p) gd = stripEmptyKeys({ n, p });
  }

  const vt = [];
  const rawVitals = kv.get("vitals") || "";
  if (rawVitals) {
    for (const item of rawVitals.split(";").map((s) => s.trim()).filter(Boolean)) {
      const spIdx = item.indexOf(" ");
      if (spIdx > 0) {
        vt.push([
          cleanStr(item.slice(0, spIdx).toLowerCase(), 12),
          cleanStr(item.slice(spIdx + 1).trim(), 24),
          "normal",
        ]);
      }
    }
  }

  return normalizeDecodedSnapshot({
    v: OFFLINE_QR_VERSION,
    n: name === "—" ? "HealthORE Member" : name,
    a: age,
    g: gender,
    rel,
    ph: kv.get("phone") || "",
    ar: kv.get("area") || "",
    b: kv.get("blood") === "—" ? "" : kv.get("blood") || "",
    w: kv.get("warnings") ? kv.get("warnings").split(";").map((s) => s.trim()) : [],
    al: kv.get("allergies") ? kv.get("allergies").split(",").map((s) => s.trim()) : [],
    c: kv.get("conditions") ? kv.get("conditions").split(",").map((s) => s.trim()) : [],
    m: kv.get("meds") ? kv.get("meds").split(",").map((s) => s.trim()) : [],
    vt,
    nt: kv.get("notes") || "",
    gd,
    ic,
    ts: kv.get("updated") || "",
  });
}

/**
 * Parse any HealthORE QR payload:
 * - Smart Hybrid URL (`https://.../u/<token>#h=...` or `/u/offline#h=...` or bare `#h=...`)
 * - Structured Plain-Text QR (`HEALTHORE EMERGENCY ID` or legacy `HealthORE Emergency Card`)
 * - Legacy online-only `/u/<token>` URL without `#h=`
 */
export function parseAnyQrPayload(rawInput) {
  const raw = String(rawInput || "").trim();
  if (!raw) {
    return { ok: false, kind: "empty", token: null, snapshot: null, raw };
  }

  // 1. Smart Hybrid hash (`#h=...` or `h=...`)
  let pathname = "";
  let encoded = "";

  if (/^(https?:\/\/|\/)/i.test(raw)) {
    try {
      const url = new URL(raw, "https://healthore.local");
      pathname = url.pathname || "";
      const hash = url.hash || "";
      const m = /^[#?&]*h=([01]\.[A-Za-z0-9_-]+)/.exec(hash);
      if (m) encoded = m[1];
    } catch {
      /* ignore URL parse errors */
    }
  }

  if (!encoded) {
    const hashMatch = /(?:^|[#&])h=([01]\.[A-Za-z0-9_-]+)/.exec(raw);
    if (hashMatch) encoded = hashMatch[1];
  }

  if (!pathname && raw.includes("/u/")) {
    const pathMatch = /(\/u\/[^?#\s]+)/.exec(raw);
    if (pathMatch) pathname = pathMatch[1];
  }

  let token = null;
  if (pathname) {
    const tokMatch = /^\/u\/([^/?#]+)/.exec(pathname);
    if (tokMatch && tokMatch[1] && tokMatch[1] !== "offline") {
      try {
        token = decodeURIComponent(tokMatch[1]);
      } catch {
        token = tokMatch[1];
      }
    }
  }

  if (encoded) {
    const snapshot = decodeOfflinePayload(encoded);
    if (snapshot) {
      return {
        ok: true,
        kind: "hybrid",
        token,
        snapshot,
        raw,
      };
    }
  }

  // 2. Online-only `/u/<token>` URL without embedded offline snapshot
  if (token) {
    return {
      ok: false,
      kind: "online_only_url",
      token,
      url: raw,
      snapshot: null,
      raw,
    };
  }

  // 3. Structured Plain-Text QR
  const plainSnapshot = parsePlainTextHealthQr(raw);
  if (plainSnapshot) {
    return {
      ok: true,
      kind: "plaintext",
      token: null,
      snapshot: plainSnapshot,
      raw,
    };
  }

  return { ok: false, kind: "unknown", token: null, snapshot: null, raw };
}
