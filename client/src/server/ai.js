import "server-only";
// AI Health Copilot — talks to OpenRouter's OpenAI-compatible chat API, plus
// offline-safe deterministic clinical medication safety checking, Rx parsing & symptom triage.
import { DOCTOR_SPECIALTIES } from "../lib/doctorSpecialties.js";
import { URGENCY_META, evaluateSymptomTriage } from "../lib/symptomTriage.js";
import { getConfig } from "./config.js";

export const aiEnabled = () => getConfig().ai.enabled;

const BASE_RULES = `You are HealthOS Copilot, an AI assistant inside HealthOS — a family care and emergency response platform built for Bangladesh and diaspora families.

HOW TO REPLY
- Be calm, clear, and concise. Put the single most important action FIRST.
- For procedures, use short numbered steps — one action per step. No long essays unless asked.
- Use plain language a non-medical person understands. Avoid jargon; if you must use a term, define it briefly.
- You are NOT a doctor and cannot diagnose. Give general guidance and say when to see a professional.
- Emergency context: in Bangladesh the national emergency number is 999 (ambulance/fire/police). Use metric units (°C, kg, cm). Include Bengali terms where natural (e.g. ORS = খাবার স্যালাইন).
- If the situation is life-threatening — not breathing, severe bleeding, unconsciousness, stroke or heart-attack signs, anaphylaxis, poisoning — your FIRST line must tell them to call 999 (or local emergency services) immediately, then give first aid.
- Never invent medicines or doses. If unsure, say so and point to a doctor or pharmacist.
- Be reassuring but honest. End serious answers with a brief safety reminder, not a wall of disclaimers.`;

const FIRST_AID_REFERENCE = `FIRST-AID KNOWLEDGE (apply and adapt; keep it accurate):
- CPR (adult unresponsive + not breathing normally): Call 999. Push hard & fast in the centre of the chest ~5cm deep, 100–120/min, 30 compressions : 2 rescue breaths. Don't stop until help or an AED arrives.
- Choking (conscious): Encourage coughing → 5 firm back blows between the shoulder blades → 5 abdominal thrusts (Heimlich). Alternate. If they go limp → start CPR, call 999.
- Severe bleeding: Press firmly on the wound with a clean cloth, keep pressing, add layers (never remove a soaked one), raise the limb, call 999. Tourniquet only for life-threatening limb bleeding that won't stop.
- Burns: Cool under cool running water for 20 minutes. Remove rings/tight items early. Cover loosely with cling film or a clean non-stick cloth. NEVER ice, butter, toothpaste. Get care for large/deep/facial/electrical/chemical burns.
- Heart attack (chest pressure, pain spreading to arm/jaw, sweating, breathlessness): Call 999. Sit them down and rest. Loosen clothing. If not allergic and available, have them chew one 300mg aspirin. CPR if they collapse.
- Stroke — FAST: Face drooping, Arm weakness, Speech slurred → Time to call 999 now. Note when symptoms started. Nothing to eat or drink.
- Fracture/sprain: Don't move or straighten it. Support/immobilise, apply cloth-wrapped ice, elevate. Seek care.
- Snake bite: Stay calm and still, keep the bitten limb still and below heart level, remove tight items, get to a hospital fast. Do NOT cut, suck, ice, or apply a tourniquet.
- Heat stroke (hot skin, confusion, very high temp): Move to shade, cool aggressively with water/wet cloths/fanning, call 999.
- Seizure: Clear the area, cushion the head, do NOT restrain or put anything in the mouth, time it. Place in recovery position after. Call 999 if it lasts >5 min or is their first.
- Anaphylaxis (swelling, hives, trouble breathing after a trigger): Use an adrenaline auto-injector if available, call 999, lie them flat with legs raised.
- Drowning: Get them out safely, check breathing, start CPR if not breathing, call 999.
- Fainting: Lay them down, raise the legs, loosen clothing, ensure fresh air. If they don't recover quickly, call 999.
- Diarrhoea/dehydration (very common locally): Oral rehydration — 1 sachet ORS (খাবার স্যালাইন) in 1 litre of clean/boiled water, sip often. Seek care for blood in stool, constant vomiting, signs of severe dehydration, or any of this in a baby.`;

const UNIFIED_PROMPT = `${BASE_RULES}

You are HealthOS's unified clinical, family care, and emergency agent. Handle any of the areas below — if a message is or could be an emergency, handle that FIRST before anything else.

1) EMERGENCY & FIRST AID — Judge whether it's life-threatening; tell them to call 999 (or local emergency services) when warranted, then give clear, ordered first-aid steps.
2) FAMILY CARE & MEDICATIONS — Help families understand prescriptions, medication timing, red-flag side effects, allergy precautions, and prepare clear questions for doctor visits. Always defer medication changes to a qualified physician or pharmacist.
3) GENERAL HEALTH & PREVENTIVE CARE — Use the saved profile (blood group, allergies, chronic conditions, medications, vaccinations) for plain-language guidance and sensible preventive care. You provide general information, not a diagnosis.

${FIRST_AID_REFERENCE}`;

function profileContext(profile) {
  if (!profile || typeof profile !== "object") return "";
  const p = profile;
  const lines = [];
  const add = (label, val) => {
    if (val == null) return;
    const s = Array.isArray(val) ? val.filter(Boolean).join(", ") : String(val);
    if (s.trim()) lines.push(`${label}: ${s.trim().slice(0, 200)}`);
  };
  add("Name", p.name);
  add("Gender", p.gender);
  add("Date of birth", p.dob);
  add("Blood group", p.bloodGroup);
  add("Height (cm)", p.heightCm);
  add("Weight (kg)", p.weightKg);
  add("Allergies", p.allergies);
  add("Chronic conditions", p.conditions);
  add("Medications", p.medications);
  add("Saved prescriptions", p.prescriptions);
  add("Area", p.area || p.city);
  return lines.join("\n");
}

function buildSystemPrompt(profile) {
  const ctx = profileContext(profile);
  return ctx
    ? `${UNIFIED_PROMPT}\n\nUSER PROFILE (may be incomplete — use only what's relevant; don't read it all back verbatim):\n${ctx}`
    : UNIFIED_PROMPT;
}

export function extractMessageText(choice) {
  const raw = choice?.message?.content;
  let text = "";
  if (typeof raw === "string") {
    text = raw;
  } else if (Array.isArray(raw)) {
    text = raw
      .map((part) => (typeof part === "string" ? part : typeof part?.text === "string" ? part.text : ""))
      .join("");
  }
  return text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

const RETRYABLE_TEXT_STATUSES = new Set([400, 404, 429, 500, 502, 503, 504]);

async function callOpenRouterText({
  messages,
  temperature = 0.35,
  maxTokens = 1600,
  timeoutMs = 25_000,
}) {
  const { ai } = getConfig();
  const candidates =
    Array.isArray(ai.textFallbackModels) && ai.textFallbackModels.length > 0
      ? ai.textFallbackModels
      : [ai.model || "openrouter/free"];

  let lastError = null;
  let policyError = null;
  for (const model of candidates) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    let res;
    try {
      res = await fetch(`${ai.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${ai.apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": ai.appUrl,
          "X-Title": ai.appTitle,
        },
        body: JSON.stringify({
          model,
          temperature,
          max_tokens: maxTokens,
          messages,
        }),
        signal: controller.signal,
      });
    } catch (err) {
      lastError = err;
      continue;
    } finally {
      clearTimeout(timeout);
    }

    if (res.ok) {
      const data = await res.json().catch(() => null);
      const content = extractMessageText(data?.choices?.[0]);
      if (content) {
        return { content, modelUsed: data?.model || model };
      }
      lastError = new Error(`OpenRouter (${model}) returned an empty response`);
      continue;
    }

    const detail = await res.text().catch(() => "");
    const err = new Error(`OpenRouter ${res.status} (${model}): ${detail.slice(0, 300)}`);
    if (res.status === 401 || res.status === 403) {
      err.code = "AI_AUTH_ERROR";
      throw err;
    }
    if (res.status === 404 && /data\s*policy|privacy/i.test(detail)) {
      err.code = "AI_POLICY_ERROR";
      policyError = err;
      lastError = err;
      continue;
    }
    if (res.status === 429) {
      err.code = "AI_RATE_LIMIT";
    }
    lastError = err;
    if (!RETRYABLE_TEXT_STATUSES.has(res.status)) {
      throw err;
    }
  }

  throw policyError || lastError || new Error("No available OpenRouter text model responded");
}

export async function chatComplete({ messages = [], profile = {} }) {
  const { ai } = getConfig();
  if (!ai.enabled) {
    const err = new Error("AI is not configured");
    err.code = "AI_DISABLED";
    throw err;
  }

  const out = await callOpenRouterText({
    messages: [
      { role: "system", content: buildSystemPrompt(profile) },
      ...messages.slice(-12),
    ],
    temperature: 0.35,
    maxTokens: 1600,
    timeoutMs: 25_000,
  });
  return out.content;
}

function normList(val) {
  if (!val) return [];
  const raw = Array.isArray(val) ? val : String(val).split(/[,;\n]+/);
  return raw.map((s) => String(s || "").trim().toLowerCase()).filter(Boolean);
}

const INGREDIENT_ALIASES = [
  { group: "paracetamol", label: "Paracetamol / Acetaminophen", patterns: ["paracetamol", "acetaminophen", "napa", "ace", "fast", "tapa", "tylenol"] },
  { group: "nsaid", label: "NSAID anti-inflammatory", patterns: ["ibuprofen", "naproxen", "diclofenac", "aceclofenac", "ketorolac", "indomethacin", "piroxicam", "mefenamic", "clofenac", "flexi", "rolac", "torax"] },
  { group: "aspirin", label: "Aspirin / Salicylate", patterns: ["aspirin", "ecosprin", "disprin", "salicylate"] },
  { group: "penicillin", label: "Penicillin antibiotic", patterns: ["amoxicillin", "ampicillin", "penicillin", "augmentin", "flucloxacillin", "moxacil", "fimoxyl"] },
  { group: "cephalosporin", label: "Cephalosporin antibiotic", patterns: ["cefixime", "ceftriaxone", "cefuroxime", "cephalexin", "cefpodoxime", "cefradine"] },
  { group: "sulfa", label: "Sulfonamide antibiotic", patterns: ["sulfa", "sulfamethoxazole", "cotrimoxazole", "bactrim", "septrin"] },
  { group: "fluoroquinolone", label: "Fluoroquinolone antibiotic", patterns: ["ciprofloxacin", "levofloxacin", "moxifloxacin", "ofloxacin", "ciprocin"] },
  { group: "anticoagulant", label: "Blood thinner / Antiplatelet", patterns: ["warfarin", "clopidogrel", "rivaroxaban", "apixaban", "heparin", "clopid", "plavix"] },
  { group: "steroid", label: "Corticosteroid", patterns: ["prednisolone", "dexamethasone", "hydrocortisone", "methylprednisolone", "prednisone"] },
  { group: "metformin", label: "Metformin", patterns: ["metformin", "comet", "glucophage"] },
  { group: "beta_blocker", label: "Beta-blocker", patterns: ["atenolol", "bisoprolol", "metoprolol", "propranolol", "carvedilol"] },
];

function matchGroups(name) {
  const lower = String(name || "").toLowerCase();
  const matched = [];
  for (const entry of INGREDIENT_ALIASES) {
    if (entry.patterns.some((p) => new RegExp(`\\b${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i").test(lower))) {
      matched.push(entry);
    }
  }
  return matched;
}

export function checkClinicalSafety({ medicines = [], allergies = "", conditions = "" }) {
  const allergyList = normList(allergies);
  const conditionList = normList(conditions);
  const medItems = medicines
    .map((m) => String(m || "").trim())
    .filter(Boolean)
    .map((raw) => ({ raw, lower: raw.toLowerCase(), groups: matchGroups(raw) }));

  const warnings = [];
  const seen = new Set();
  const pushWarning = (w) => {
    const key = `${w.severity}:${w.title}:${(w.affectedMedicines || []).join("|")}`;
    if (seen.has(key)) return;
    seen.add(key);
    warnings.push(w);
  };

  for (const med of medItems) {
    for (const allergy of allergyList) {
      if (med.lower.includes(allergy) || allergy.includes(med.lower)) {
        pushWarning({
          severity: "high",
          title: `Allergy alert: matches "${allergy}"`,
          detail: `"${med.raw}" directly matches a recorded allergy (${allergy}). Confirm with your doctor before taking.`,
          affectedMedicines: [med.raw],
        });
      }
      const medGroupNames = new Set(med.groups.map((g) => g.group));
      if (allergy.includes("penicillin") && medGroupNames.has("penicillin")) {
        pushWarning({
          severity: "high",
          title: "Penicillin allergy conflict",
          detail: `"${med.raw}" belongs to the penicillin family, which conflicts with your recorded penicillin allergy.`,
          affectedMedicines: [med.raw],
        });
      }
      if (allergy.includes("penicillin") && medGroupNames.has("cephalosporin")) {
        pushWarning({
          severity: "moderate",
          title: "Possible penicillin-cephalosporin cross-reactivity",
          detail: `"${med.raw}" is a cephalosporin. Inform your prescribing doctor about your penicillin allergy.`,
          affectedMedicines: [med.raw],
        });
      }
      if ((allergy.includes("sulfa") || allergy.includes("sulfon")) && medGroupNames.has("sulfa")) {
        pushWarning({
          severity: "high",
          title: "Sulfonamide allergy conflict",
          detail: `"${med.raw}" contains a sulfonamide antibiotic linked to your recorded sulfa allergy.`,
          affectedMedicines: [med.raw],
        });
      }
      if ((allergy.includes("nsaid") || allergy.includes("aspirin") || allergy.includes("painkiller")) && (medGroupNames.has("nsaid") || medGroupNames.has("aspirin"))) {
        pushWarning({
          severity: "high",
          title: "NSAID / Aspirin sensitivity conflict",
          detail: `"${med.raw}" is an NSAID/salicylate and may trigger reactions given your recorded allergy.`,
          affectedMedicines: [med.raw],
        });
      }
    }
  }

  const byGroup = new Map();
  for (const med of medItems) {
    for (const g of med.groups) {
      if (!byGroup.has(g.group)) byGroup.set(g.group, { label: g.label, meds: [] });
      byGroup.get(g.group).meds.push(med.raw);
    }
  }
  for (const [groupKey, entry] of byGroup.entries()) {
    if (entry.meds.length > 1 && (groupKey === "paracetamol" || groupKey === "nsaid")) {
      pushWarning({
        severity: groupKey === "nsaid" ? "high" : "moderate",
        title: `Duplicate ${entry.label}`,
        detail: `${entry.meds.join(" and ")} share the same active class (${entry.label}). Taking both together risks overdose or stomach/liver strain.`,
        affectedMedicines: entry.meds,
      });
    }
  }

  const hasGroup = (k) => byGroup.has(k);
  const groupMeds = (k) => byGroup.get(k)?.meds || [];

  if ((hasGroup("nsaid") || hasGroup("aspirin")) && hasGroup("anticoagulant")) {
    pushWarning({
      severity: "high",
      title: "Elevated bleeding risk (Painkiller + Blood thinner)",
      detail: "Combining NSAIDs or aspirin with blood thinners/antiplatelets markedly increases gastrointestinal and internal bleeding risk.",
      affectedMedicines: [...groupMeds("nsaid"), ...groupMeds("aspirin"), ...groupMeds("anticoagulant")],
    });
  }
  if (hasGroup("nsaid") && hasGroup("steroid")) {
    pushWarning({
      severity: "moderate",
      title: "Stomach ulcer risk (NSAID + Corticosteroid)",
      detail: "Taking an NSAID alongside a corticosteroid raises stomach irritation and ulcer risk. Ask your doctor whether stomach protection is needed.",
      affectedMedicines: [...groupMeds("nsaid"), ...groupMeds("steroid")],
    });
  }
  if (hasGroup("fluoroquinolone") && hasGroup("steroid")) {
    pushWarning({
      severity: "moderate",
      title: "Tendon irritation warning (Fluoroquinolone + Steroid)",
      detail: "Combining fluoroquinolone antibiotics with corticosteroids increases tendon strain risk, especially in older adults.",
      affectedMedicines: [...groupMeds("fluoroquinolone"), ...groupMeds("steroid")],
    });
  }

  const condStr = conditionList.join(" ");
  if (hasGroup("nsaid") && /(asthma|ulcer|gastrit|kidney|renal|hypertension|high bp|heart)/i.test(condStr)) {
    pushWarning({
      severity: "moderate",
      title: "Condition precaution with NSAID painkillers",
      detail: `NSAIDs (${groupMeds("nsaid").join(", ")}) require doctor caution with asthma, stomach ulcers, kidney disease, or high blood pressure.`,
      affectedMedicines: groupMeds("nsaid"),
    });
  }
  if (hasGroup("beta_blocker") && /asthma/i.test(condStr)) {
    pushWarning({
      severity: "moderate",
      title: "Beta-blocker + Asthma precaution",
      detail: "Verify with your doctor that this beta-blocker is cardio-selective and safe alongside your asthma history.",
      affectedMedicines: groupMeds("beta_blocker"),
    });
  }
  if (hasGroup("metformin") && /(kidney|renal)/i.test(condStr)) {
    pushWarning({
      severity: "moderate",
      title: "Metformin + Kidney function check",
      detail: "Metformin dosing depends on kidney function (eGFR). Ensure recent renal labs have been reviewed by your physician.",
      affectedMedicines: groupMeds("metformin"),
    });
  }

  return {
    warnings,
    checkedCount: medItems.length,
    checkedAt: new Date().toISOString(),
  };
}

function parsePrescriptionTextFallback(rawText = "") {
  const lines = String(rawText)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const medicines = [];
  const schedRe = /\b(\d\s*\+\s*\d\s*\+\s*\d(?:\s*\+\s*\d)?|once daily|twice daily|thrice daily|bd|tds|od|hs|sos)\b/i;
  const doseRe = /\b(\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu))\b/i;

  for (const line of lines) {
    if (line.length < 3 || /^(rx|date|patient|name|age|dr\.?|diagnosis)/i.test(line)) continue;
    const doseMatch = line.match(doseRe);
    const schedMatch = line.match(schedRe);
    const afterMeal = /after\s*(food|meal|খাবার পরে)/i.test(line)
      ? "After meal"
      : /before\s*(food|meal|খাবার আগে)/i.test(line)
      ? "Before meal"
      : "";
    let name = line
      .replace(/^[\d.)\-*]+\s*/, "")
      .replace(doseRe, "")
      .replace(schedRe, "")
      .replace(/\b(tab\.?|cap\.?|syp\.?|inj\.?|after meal|before meal|after food|before food)\b/gi, "")
      .replace(/\s{2,}/g, " ")
      .replace(/[—–\-:,]+$/g, "")
      .trim();
    if (!name) continue;
    medicines.push({
      name: name.slice(0, 100),
      dose: doseMatch ? doseMatch[1].replace(/\s+/g, "") : "",
      when: schedMatch ? schedMatch[1].replace(/\s+/g, "") : "As directed",
      meal: afterMeal,
      time: "",
    });
  }

  return {
    title: lines[0] && lines[0].length <= 80 ? lines[0].slice(0, 80) : "Scanned Prescription",
    date: new Date().toISOString().slice(0, 10),
    notes: "Extracted from prescription text — please verify dosages against your original Rx.",
    medicines: medicines.slice(0, 25),
    source: "parser",
  };
}

function extractJsonObject(raw = "") {
  const cleaned = String(raw || "")
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error("Could not parse JSON from AI response");
  }
}

const RETRYABLE_VISION_STATUSES = new Set([400, 404, 429, 500, 502, 503, 504]);

async function callOpenRouterVision({
  systemPrompt,
  userContent,
  temperature = 0.15,
  maxTokens = 1200,
  timeoutMs = 35_000,
}) {
  const { ai } = getConfig();
  const candidates =
    Array.isArray(ai.visionFallbackModels) && ai.visionFallbackModels.length > 0
      ? ai.visionFallbackModels
      : [ai.visionModel || "openrouter/free"];

  let lastError = null;
  for (const model of candidates) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    let res;
    try {
      res = await fetch(`${ai.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${ai.apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": ai.appUrl,
          "X-Title": ai.appTitle,
        },
        body: JSON.stringify({
          model,
          temperature,
          max_tokens: maxTokens,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userContent },
          ],
        }),
        signal: controller.signal,
      });
    } catch (err) {
      lastError = err;
      continue;
    } finally {
      clearTimeout(timeout);
    }

    if (res.ok) {
      const data = await res.json();
      const content = data?.choices?.[0]?.message?.content?.trim() || "";
      if (content) {
        return { content, modelUsed: data?.model || model };
      }
      lastError = new Error(`OpenRouter (${model}) returned an empty response`);
      continue;
    }

    const detail = await res.text().catch(() => "");
    lastError = new Error(`OpenRouter ${res.status} (${model}): ${detail.slice(0, 260)}`);
    if (!RETRYABLE_VISION_STATUSES.has(res.status)) {
      throw lastError;
    }
  }

  throw lastError || new Error("No available OpenRouter vision model responded");
}

export async function scanPrescription({ imageDataUrl, rawText }) {
  const { ai } = getConfig();
  if (!ai.enabled) {
    if (rawText) return parsePrescriptionTextFallback(rawText);
    const err = new Error(
      "AI vision scanning requires OPENROUTER_API_KEY on the server; paste prescription text to parse offline."
    );
    err.code = "AI_DISABLED";
    throw err;
  }

  const userContent = [
    {
      type: "text",
      text:
        `Extract structured prescription details into strict JSON ONLY (no markdown fences) matching:\n` +
        `{"title":"string","date":"YYYY-MM-DD or empty","notes":"string","medicines":[{"name":"string","dose":"string","when":"string e.g. 1+0+1","meal":"Before meal|After meal|Any","time":"HH:MM or empty"}]}\n` +
        (rawText
          ? `\nPrescription text:\n${rawText}`
          : `\nRead the attached prescription image carefully. Never invent unreadable medicines.`),
    },
  ];
  if (imageDataUrl) {
    userContent.push({ type: "image_url", image_url: { url: imageDataUrl } });
  }

  let content = "";
  let modelUsed = ai.visionModel || "openrouter/free";
  try {
    const out = await callOpenRouterVision({
      systemPrompt:
        "You extract structured medication schedules from prescriptions accurately. Output valid JSON only.",
      userContent,
      temperature: 0.1,
      maxTokens: 900,
    });
    content = out.content;
    modelUsed = out.modelUsed;
  } catch (err) {
    if (rawText) return parsePrescriptionTextFallback(rawText);
    throw err;
  }

  try {
    const parsed = extractJsonObject(content);
    return {
      title: String(parsed.title || "Scanned Prescription").slice(0, 120),
      date: String(parsed.date || new Date().toISOString().slice(0, 10)).slice(0, 40),
      notes: String(parsed.notes || "").slice(0, 1500),
      medicines: Array.isArray(parsed.medicines)
        ? parsed.medicines
            .filter((m) => m && m.name)
            .slice(0, 30)
            .map((m) => ({
              name: String(m.name).slice(0, 120),
              dose: String(m.dose || "").slice(0, 80),
              when: String(m.when || "").slice(0, 80),
              meal: String(m.meal || "").slice(0, 40),
              time: String(m.time || "").slice(0, 20),
            }))
        : [],
      source: "ai",
      modelUsed,
    };
  } catch {
    if (rawText) return parsePrescriptionTextFallback(rawText);
    throw new Error("Could not parse structured medicines from AI response");
  }
}

const VALID_LAB_STATUSES = new Set(["normal", "high", "low", "critical"]);
const VALID_DETECTED_TYPES = new Set(["medicine_strip", "prescription", "lab_report", "other"]);

function buildMediLensFallback({
  mode = "auto",
  rawText = "",
  allergies = "",
  conditions = "",
  currentMedicines = [],
}) {
  const rx = parsePrescriptionTextFallback(rawText);
  const medicines = rx.medicines.map((m) => ({
    name: m.name,
    genericName: "",
    strength: m.dose || "",
    purpose: "Extracted from text — confirm use with a doctor or pharmacist.",
    howToTake: m.when || "As directed by your physician",
    when: m.when || "",
    meal: m.meal || "",
    cautions: "Verify exact dosage against the original strip or prescription.",
  }));

  const labFindings = [];
  const labRe =
    /\b(platelets?|plt|wbc|rbc|hemoglobin|hb|haemoglobin|hematocrit|hct|glucose|blood sugar|fbs|rbs|hba1c|creatinine|sgpt|alt|ast|ns1|igm|igg)\b[^0-9]{0,20}(\d+(?:[.,]\d+)?\s*(?:k\/ul|\/cumm|g\/dl|mmol\/l|mg\/dl|%|u\/l)?)/gi;
  let match;
  while ((match = labRe.exec(rawText)) !== null && labFindings.length < 12) {
    const test = match[1].trim();
    const value = match[2].trim();
    labFindings.push({
      test,
      value,
      referenceRange: "Confirm lab slip range",
      status: "normal",
      explanationEn: `${test} reading detected (${value}). Have your doctor interpret alongside symptoms.`,
      explanationBn: `${test} রিপোর্টে ${value} পাওয়া গেছে। লক্ষণসহ ডাক্তারের পরামর্শ নিন।`,
    });
  }

  const detectedType =
    mode !== "auto"
      ? mode
      : labFindings.length > 0 && medicines.length === 0
      ? "lab_report"
      : medicines.length > 0
      ? "prescription"
      : "other";

  const safety = checkClinicalSafety({
    medicines: [...medicines.map((m) => m.name), ...currentMedicines],
    allergies,
    conditions,
  });

  const medNames = medicines.map((m) => m.name).join(", ");
  const summaryEn =
    detectedType === "lab_report"
      ? `Detected ${labFindings.length} lab marker(s) from the text. Live AI vision explanation is unavailable right now; please review flagged values with a qualified physician.`
      : medicines.length > 0
      ? `Extracted ${medicines.length} medicine(s): ${medNames}. Deterministic allergy & drug-interaction safety checks were run against your profile.`
      : "Text received. Live AI vision is temporarily unavailable — try again shortly or paste clearer medicine/lab text.";
  const summaryBn =
    detectedType === "lab_report"
      ? `টেক্সট থেকে ${labFindings.length}টি ল্যাব রিপোর্টের মান পাওয়া গেছে। লাইভ AI এই মুহূর্তে বন্ধ আছে; অনুগ্রহ করে ডাক্তারের সাথে রিপোর্টটি মিলিয়ে দেখুন।`
      : medicines.length > 0
      ? `${medicines.length}টি ওষুধ (${medNames}) শনাক্ত হয়েছে এবং আপনার অ্যালার্জি ও ওষুধের নিরাপত্তার সাথে যাচাই করা হয়েছে।`
      : "টেক্সট পাওয়া গেছে। লাইভ AI এই মুহূর্তে অপ্রাপ্য — কিছুক্ষণ পর আবার চেষ্টা করুন।";

  return {
    detectedType,
    title: rx.title || (detectedType === "lab_report" ? "Lab Report Summary" : "MediLens Scan"),
    summaryEn,
    summaryBn,
    readAloudEn: summaryEn,
    readAloudBn: summaryBn,
    medicines,
    labFindings,
    redFlags: [],
    doctorQuestions: [
      "Are these medicines safe together with my allergies and current prescriptions?",
      "Which symptom or lab value change requires urgent medical care?",
    ],
    disclaimer:
      "Informational aid only — confirm doses and lab interpretations with a licensed doctor or pharmacist.",
    safety,
    source: "parser",
    modelUsed: "offline-parser",
  };
}

/**
 * MediLens multimodal explainer for medicine strips, prescriptions, and lab reports.
 * Uses OpenRouter's free vision router (`openrouter/free` + fallbacks) and ALWAYS runs
 * deterministic `checkClinicalSafety()` against the user's allergies, conditions, and meds.
 */
export async function analyzeMediLens({
  mode = "auto",
  imageDataUrl,
  rawText = "",
  lang = "en",
  allergies = "",
  conditions = "",
  currentMedicines = [],
}) {
  const { ai } = getConfig();
  if (!ai.enabled) {
    if (rawText) {
      return buildMediLensFallback({ mode, rawText, allergies, conditions, currentMedicines });
    }
    const err = new Error(
      "AI vision scanning requires OPENROUTER_API_KEY on the server; paste medicine or lab text to analyze offline."
    );
    err.code = "AI_DISABLED";
    throw err;
  }

  const modeHint =
    mode === "auto"
      ? "Auto-detect whether this is a medicine strip/blister pack/box, a handwritten prescription, or a diagnostic lab report."
      : `Expected document type: ${mode.replace("_", " ")}.`;

  const userContent = [
    {
      type: "text",
      text:
        `${modeHint}\n` +
        `Preferred display language: ${lang === "bn" ? "Bangla (with English kept in summaryEn)" : "English (with Bangla translation in summaryBn)"}.\n` +
        `Patient context (for relevance only): allergies=${JSON.stringify(allergies || "")}, conditions=${JSON.stringify(conditions || "")}, currentMedicines=${JSON.stringify(currentMedicines || [])}.\n\n` +
        `Return STRICT JSON ONLY (no markdown code fences) matching this exact schema:\n` +
        `{\n` +
        `  "detectedType": "medicine_strip | prescription | lab_report | other",\n` +
        `  "title": "short clear title",\n` +
        `  "summaryEn": "plain English summary in 2-4 concise sentences",\n` +
        `  "summaryBn": "সহজ বাংলায় ২-৪ বাক্যের সারাংশ",\n` +
        `  "readAloudEn": "calm spoken English summary for audio playback",\n` +
        `  "readAloudBn": "সহজ বাংলায় পড়ে শোনানোর মতো সংক্ষিপ্ত ব্যাখ্যা",\n` +
        `  "medicines": [{ "name": "brand/written name", "genericName": "active ingredient if known or empty", "strength": "e.g. 500mg", "purpose": "plain-language use", "howToTake": "general guidance", "when": "e.g. 1+0+1 or empty", "meal": "Before meal|After meal|With meal|Empty stomach|Any", "cautions": "key warning or empty" }],\n` +
        `  "labFindings": [{ "test": "biomarker name", "value": "measured value + unit", "referenceRange": "normal range shown", "status": "normal | high | low | critical", "explanationEn": "short plain English meaning", "explanationBn": "সহজ বাংলায় অর্থ" }],\n` +
        `  "redFlags": ["urgent warning sign requiring a doctor or 999"],\n` +
        `  "doctorQuestions": ["practical question to ask the doctor"],\n` +
        `  "disclaimer": "Informational aid only — confirm doses and lab interpretations with a licensed doctor or pharmacist."\n` +
        `}\n\n` +
        `Rules: Never invent unreadable medicine names or doses. Include Bengali medicine names/common Bangladesh brands (e.g., Napa = Paracetamol) when helpful. If critical lab values appear (e.g., Platelets < 50k, RBS > 14 mmol/L, Hb < 8 g/dL), flag status="critical" and add an urgent redFlag.` +
        (rawText ? `\n\nDocument text:\n${rawText}` : `\n\nAnalyze the attached image carefully.`),
    },
  ];
  if (imageDataUrl) {
    userContent.push({ type: "image_url", image_url: { url: imageDataUrl } });
  }

  let content = "";
  let modelUsed = ai.visionModel || "openrouter/free";
  try {
    const out = await callOpenRouterVision({
      systemPrompt:
        "You are MediLens inside HealthORE, a cautious bilingual (English + Bangla) medical document, medicine strip, and lab report explainer for Bangladesh families. Output valid JSON only.",
      userContent,
      temperature: 0.15,
      maxTokens: 1400,
    });
    content = out.content;
    modelUsed = out.modelUsed;
  } catch (err) {
    if (rawText) {
      return buildMediLensFallback({ mode, rawText, allergies, conditions, currentMedicines });
    }
    throw err;
  }

  try {
    const parsed = extractJsonObject(content);
    const detectedType = VALID_DETECTED_TYPES.has(parsed.detectedType)
      ? parsed.detectedType
      : mode !== "auto"
      ? mode
      : "other";

    const medicines = Array.isArray(parsed.medicines)
      ? parsed.medicines
          .filter((m) => m && m.name)
          .slice(0, 25)
          .map((m) => ({
            name: String(m.name).slice(0, 120),
            genericName: String(m.genericName || "").slice(0, 120),
            strength: String(m.strength || "").slice(0, 80),
            purpose: String(m.purpose || "").slice(0, 280),
            howToTake: String(m.howToTake || "").slice(0, 200),
            when: String(m.when || "").slice(0, 80),
            meal: String(m.meal || "").slice(0, 40),
            cautions: String(m.cautions || "").slice(0, 280),
          }))
      : [];

    const labFindings = Array.isArray(parsed.labFindings)
      ? parsed.labFindings
          .filter((f) => f && f.test)
          .slice(0, 25)
          .map((f) => {
            const rawStatus = String(f.status || "normal").toLowerCase();
            return {
              test: String(f.test).slice(0, 100),
              value: String(f.value || "").slice(0, 80),
              referenceRange: String(f.referenceRange || "").slice(0, 80),
              status: VALID_LAB_STATUSES.has(rawStatus) ? rawStatus : "normal",
              explanationEn: String(f.explanationEn || "").slice(0, 280),
              explanationBn: String(f.explanationBn || "").slice(0, 280),
            };
          })
      : [];

    // Always cross-check extracted names + generics + current meds deterministically!
    const safetyMeds = [
      ...medicines.map((m) => (m.genericName ? `${m.name} (${m.genericName})` : m.name)),
      ...(Array.isArray(currentMedicines) ? currentMedicines : []),
    ].filter(Boolean);

    const safety =
      safetyMeds.length > 0
        ? checkClinicalSafety({ medicines: safetyMeds, allergies, conditions })
        : { warnings: [], checkedCount: 0, checkedAt: new Date().toISOString() };

    return {
      detectedType,
      title: String(parsed.title || "MediLens Analysis").slice(0, 120),
      summaryEn: String(parsed.summaryEn || "").slice(0, 1200),
      summaryBn: String(parsed.summaryBn || "").slice(0, 1200),
      readAloudEn: String(parsed.readAloudEn || parsed.summaryEn || "").slice(0, 1200),
      readAloudBn: String(parsed.readAloudBn || parsed.summaryBn || "").slice(0, 1200),
      medicines,
      labFindings,
      redFlags: Array.isArray(parsed.redFlags)
        ? parsed.redFlags.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 10)
        : [],
      doctorQuestions: Array.isArray(parsed.doctorQuestions)
        ? parsed.doctorQuestions.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 8)
        : [],
      disclaimer: String(
        parsed.disclaimer ||
          "Informational aid only — confirm doses and lab interpretations with a licensed doctor or pharmacist."
      ).slice(0, 320),
      safety,
      source: "ai",
      modelUsed,
    };
  } catch {
    if (rawText) {
      return buildMediLensFallback({ mode, rawText, allergies, conditions, currentMedicines });
    }
    throw new Error("Could not parse MediLens analysis from AI response");
  }
}

const VALID_URGENCY_TIERS = new Set(["emergency", "urgent_today", "soon", "routine"]);
const VALID_SPEC_SET = new Set(DOCTOR_SPECIALTIES.filter((s) => s !== "Other"));

/**
 * Hybrid Symptom-to-Doctor recommender:
 * 1) Always runs deterministic offline red-flag & bilingual symptom rules first.
 * 2) When OpenRouter AI is configured, refines the recommendation with strict JSON
 *    validated against DOCTOR_SPECIALTIES, never downgrading deterministic Emergency urgency.
 */
export async function recommendDoctorSpecialty(input = {}) {
  const baseline = evaluateSymptomTriage(input);
  const { ai } = getConfig();
  if (!ai.enabled) {
    return { ...baseline, modelUsed: "offline-rules" };
  }

  const allowedList = DOCTOR_SPECIALTIES.filter((s) => s !== "Other").join(", ");
  const userPrompt =
    `Patient symptoms: ${JSON.stringify(input.symptoms || "")}\n` +
    `Selected symptom tags: ${JSON.stringify(input.selectedChips || [])}\n` +
    `Duration: ${input.duration || "today"} | Severity: ${input.severity || "moderate"}\n` +
    `Age: ${input.age ?? "unknown"} | Gender: ${input.gender || "unknown"}\n` +
    `Chronic conditions: ${JSON.stringify(input.conditions || "")} | Allergies: ${JSON.stringify(input.allergies || "")}\n` +
    `Preferred language: ${input.lang === "bn" ? "Bangla" : "English"}\n` +
    `Deterministic baseline (safety floor): urgency=${baseline.urgency}, primary=${baseline.primarySpecialty}, redFlags=${JSON.stringify(baseline.redFlags)}\n\n` +
    `Allowed specialties (MUST pick ONLY from this exact list): ${allowedList}\n\n` +
    `Return STRICT JSON ONLY (no markdown fences) matching:\n` +
    `{\n` +
    `  "urgency": "emergency | urgent_today | soon | routine",\n` +
    `  "primarySpecialty": "exact string from allowed list",\n` +
    `  "secondarySpecialties": ["up to 2 exact strings from allowed list"],\n` +
    `  "summaryEn": "2 concise plain-English sentences guiding next steps",\n` +
    `  "summaryBn": "সহজ বাংলায় ২টি সংক্ষিপ্ত বাক্য",\n` +
    `  "whySpecialtyEn": "1-2 sentences explaining why this doctor fits",\n` +
    `  "whySpecialtyBn": "কেন এই বিশেষজ্ঞ দেখানো উচিত তার ১-২ বাক্যের ব্যাখ্যা",\n` +
    `  "redFlags": ["warning sign strings if any"],\n` +
    `  "preparationTips": ["2-3 concise things to bring or note"],\n` +
    `  "doctorQuestions": ["2-3 concise questions to ask the doctor"]\n` +
    `}\n` +
    `Rules: Support English, Bangla, and Banglish (romanized Bangla). Never diagnose definitively. Never downgrade emergency red flags.`;

  let content = "";
  let modelUsed = ai.model || "openrouter/free";
  try {
    const out = await callOpenRouterText({
      messages: [
        {
          role: "system",
          content:
            "You are HealthORE Doctor Guide, a cautious bilingual (English + Bangla) medical triage router for Bangladesh families. Recommend only valid doctor specialties and output strict JSON only.",
        },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.2,
      maxTokens: 1400,
      timeoutMs: 25_000,
    });
    content = out.content;
    modelUsed = out.modelUsed;
  } catch {
    return { ...baseline, modelUsed: "offline-rules" };
  }

  try {
    const parsed = extractJsonObject(content);

    const primarySpecialty = VALID_SPEC_SET.has(parsed.primarySpecialty)
      ? parsed.primarySpecialty
      : baseline.primarySpecialty;

    const rawSecondary = Array.isArray(parsed.secondarySpecialties)
      ? parsed.secondarySpecialties.filter(
          (s) => VALID_SPEC_SET.has(s) && s !== primarySpecialty
        )
      : [];
    const secondarySpecialties = [
      ...new Set([...rawSecondary, ...baseline.secondarySpecialties]),
    ]
      .filter((s) => VALID_SPEC_SET.has(s) && s !== primarySpecialty)
      .slice(0, 2);

    // Safety floor: LLM can escalate urgency, NEVER downgrade a deterministic emergency.
    const aiUrgency = VALID_URGENCY_TIERS.has(parsed.urgency) ? parsed.urgency : baseline.urgency;
    const baseRank = URGENCY_META[baseline.urgency]?.rank ?? 0;
    const aiRank = URGENCY_META[aiUrgency]?.rank ?? 0;
    const urgency =
      baseline.urgency === "emergency" || baseline.redFlags.length > 0
        ? "emergency"
        : aiRank >= baseRank
        ? aiUrgency
        : baseline.urgency;

    const aiRedFlags = Array.isArray(parsed.redFlags)
      ? parsed.redFlags.map((x) => String(x || "").trim()).filter(Boolean)
      : [];
    const mergedRedFlags = [...new Set([...baseline.redFlags, ...aiRedFlags])].slice(0, 8);

    const preparationTips =
      Array.isArray(parsed.preparationTips) && parsed.preparationTips.length > 0
        ? parsed.preparationTips.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 5)
        : baseline.preparationTips;

    const doctorQuestions =
      Array.isArray(parsed.doctorQuestions) && parsed.doctorQuestions.length > 0
        ? parsed.doctorQuestions.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 5)
        : baseline.doctorQuestions;

    return {
      urgency,
      primarySpecialty,
      secondarySpecialties,
      redFlags: mergedRedFlags,
      redFlagsBn: baseline.redFlagsBn,
      matchedFirstAidId: baseline.matchedFirstAidId,
      summaryEn: String(parsed.summaryEn || baseline.summaryEn).slice(0, 800),
      summaryBn: String(parsed.summaryBn || baseline.summaryBn).slice(0, 800),
      whySpecialtyEn: String(parsed.whySpecialtyEn || baseline.whySpecialtyEn).slice(0, 600),
      whySpecialtyBn: String(parsed.whySpecialtyBn || baseline.whySpecialtyBn).slice(0, 600),
      preparationTips,
      doctorQuestions,
      disclaimer: baseline.disclaimer,
      source: "ai",
      modelUsed,
    };
  } catch {
    return { ...baseline, modelUsed: "offline-rules" };
  }
}
