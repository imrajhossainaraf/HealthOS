// AI Health Copilot — talks to OpenRouter's OpenAI-compatible chat API.
// Uses a single unified clinical/emergency/family care prompt grounded with
// first-aid knowledge. If no API key is configured, `aiEnabled()` is false and
// callers fall back to the built-in rule-based answers on the client.
import { config } from "./config.js";

export const aiEnabled = () => config.ai.enabled;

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

/** Pull only the safe, useful fields out of a client-supplied profile object. */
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

/**
 * Run a chat completion through OpenRouter. `messages` is the prior conversation
 * as [{ role: "user"|"assistant", content }]. Throws on misconfig / API failure;
 * the route turns those into graceful HTTP responses.
 */
export async function chatComplete({ messages = [], profile = {} }) {
  if (!config.ai.enabled) {
    const err = new Error("AI is not configured");
    err.code = "AI_DISABLED";
    throw err;
  }

  const body = {
    model: config.ai.model,
    temperature: 0.35,
    max_tokens: 800,
    messages: [
      { role: "system", content: buildSystemPrompt(profile) },
      ...messages.slice(-12),
    ],
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);
  let res;
  try {
    res = await fetch(`${config.ai.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.ai.apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": config.ai.appUrl,
        "X-Title": config.ai.appTitle,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`OpenRouter ${res.status}: ${detail.slice(0, 300)}`);
  }

  const data = await res.json();
  const reply = data?.choices?.[0]?.message?.content?.trim();
  if (!reply) throw new Error("OpenRouter returned an empty response");
  return reply;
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

/**
 * Deterministic medication safety check against user allergies, chronic conditions,
 * duplicate active ingredients, and major drug-drug interactions. Runs offline with
 * zero latency and high clinical reliability.
 */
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

  // 1. Direct & cross-reactive allergy checks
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

  // 2. Duplicate active ingredient detection (very common with brand names like Napa + Ace)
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

  // 3. Drug-drug interaction checks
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

  // 4. Drug-condition precautions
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

export async function scanPrescription({ imageDataUrl, rawText }) {
  if (!config.ai.enabled) {
    if (rawText) return parsePrescriptionTextFallback(rawText);
    const err = new Error("AI vision scanning requires OPENROUTER_API_KEY on the server; paste prescription text to parse offline.");
    err.code = "AI_DISABLED";
    throw err;
  }

  const userContent = [];
  userContent.push({
    type: "text",
    text:
      `Extract structured prescription details into strict JSON ONLY (no markdown fences) matching:\n` +
      `{"title":"string","date":"YYYY-MM-DD or empty","notes":"string","medicines":[{"name":"string","dose":"string","when":"string e.g. 1+0+1","meal":"Before meal|After meal|Any","time":"HH:MM or empty"}]}\n` +
      (rawText ? `\nPrescription text:\n${rawText}` : `\nRead the attached prescription image carefully. Never invent unreadable medicines.`),
  });
  if (imageDataUrl) {
    userContent.push({ type: "image_url", image_url: { url: imageDataUrl } });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 35_000);
  let res;
  try {
    res = await fetch(`${config.ai.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.ai.apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": config.ai.appUrl,
        "X-Title": config.ai.appTitle,
      },
      body: JSON.stringify({
        model: config.ai.model,
        temperature: 0.1,
        max_tokens: 900,
        messages: [
          {
            role: "system",
            content:
              "You extract structured medication schedules from prescriptions accurately. Output valid JSON only.",
          },
          { role: "user", content: userContent },
        ],
      }),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }

  if (!res.ok) {
    if (rawText) return parsePrescriptionTextFallback(rawText);
    const detail = await res.text().catch(() => "");
    throw new Error(`OpenRouter ${res.status}: ${detail.slice(0, 300)}`);
  }

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content?.trim() || "";
  const jsonText = content.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```$/i, "").trim();
  try {
    const parsed = JSON.parse(jsonText);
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
    };
  } catch {
    if (rawText) return parsePrescriptionTextFallback(rawText);
    throw new Error("Could not parse structured medicines from AI response");
  }
}
