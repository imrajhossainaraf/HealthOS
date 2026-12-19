import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-for-healthos-unit-32-chars-min";
process.env.OPENROUTER_API_KEY = "";

const { normalizePhone } = await import("../src/server/phone.js");
const { getUserEntitlements } = await import("../src/server/entitlements.js");
const {
  analyzeMediLens,
  chatComplete,
  checkClinicalSafety,
  extractMessageText,
  recommendDoctorSpecialty,
  scanPrescription,
} = await import("../src/server/ai.js");
const { sanitizePusherPayload } = await import("../src/server/realtime.js");
const { evaluateSymptomTriage } = await import("../src/lib/symptomTriage.js");
const { estimateResponderEta, getResponderStatusMeta } = await import("../src/lib/responderTracking.js");
const {
  normalizeGooglePlacesResponse,
  mergeAndDedupePlaces,
  resolvePlacesProvider,
  normalizeGeoapifyFeature,
  normalizeOverpassElement,
  normalizeDoctorPlace,
} = await import("../src/server/places.js");
const { sanitizePhotoDataUrl } = await import("../src/server/photo.js");
const { sanitizeCarePeerProfile } = await import("../src/server/services/careCircle.js");
const { generateSlotsForDate, doctorToClient, appointmentToClient } = await import(
  "../src/server/services/appointments.js"
);
const { normalizeMemberId, matchesMember, mongoMemberFilter } = await import(
  "../src/lib/memberScope.js"
);
const { FIRST_AID_PLAYBOOKS } = await import("../src/lib/firstAidPlaybooks.js");
const { getWorkspaceForPath } = await import("../src/lib/workspaces.js");
const {
  NOAKHALI_HOSPITALS,
  computeBedFreshness,
  filterNoakhaliHospitals,
} = await import("../src/lib/noakhaliHospitals.js");
const { hospitalBedReportSchema } = await import("../src/server/validation.js");
const { normalizeLatLng } = await import("../src/lib/geo.js");
const {
  buildOfflineSnapshot,
  encodeOfflinePayload,
  decodeOfflinePayload,
  buildSmartQrPayload,
  formatPlainTextEmergencyQr,
  parseAnyQrPayload,
} = await import("../src/lib/offlineQr.js");
const { isValidPushSubscription } = await import("../src/server/push.js");
const { computeNextFireDate, extractMedicineTimes } = await import("../src/server/reminders.js");
const { googleMapsPinUrl, googleMapsDirectionsUrl, googleMapsEmbedUrl } = await import("../src/lib/maps.js");
const {
  doctorPrescriptionSchema,
  doctorProfileSchema,
  doctorRecommendSchema,
  mediLensSchema,
  rxScanSchema,
  sosActivateSchema,
  sosLocationUpdateSchema,
  sosRespondSchema,
  sosResponderLocationSchema,
  volunteerPresenceSchema,
} = await import("../src/server/validation.js");

test("unit: E.164 international phone normalization", () => {
  assert.equal(normalizePhone("01730-324865"), "+8801730324865");
  assert.equal(normalizePhone("+880 1730 324865"), "+8801730324865");
  assert.equal(normalizePhone("8801730324865"), "+8801730324865");
  assert.equal(normalizePhone("+1 (415) 555-0199"), "+14155550199");
  assert.equal(normalizePhone("+44 7700 900077"), "+447700900077");
  assert.equal(normalizePhone("0044 7700 900077"), "+447700900077");
  assert.equal(normalizePhone(""), "");
});

test("unit: plan entitlements fallback and lookup", () => {
  assert.equal(getUserEntitlements(null).plan, "free");
  assert.equal(getUserEntitlements({ plan: "free" }).careCircleMaxMembers, 6);
  assert.equal(getUserEntitlements({ plan: "care_plus" }).careCircleMaxMembers, 20);
  assert.equal(getUserEntitlements({ plan: "unknown" }).plan, "free");
});

test("unit: clinical medication safety & offline Rx text parser", async () => {
  const safety = checkClinicalSafety({
    medicines: ["Napa 500mg", "Ace 500mg", "Amoxicillin 500mg", "Ibuprofen 400mg", "Warfarin 5mg"],
    allergies: ["Penicillin"],
    conditions: ["Asthma"],
  });
  const titles = safety.warnings.map((w) => w.title).join(" | ");
  assert.match(titles, /Penicillin allergy conflict/i);
  assert.match(titles, /Duplicate Paracetamol/i);
  assert.match(titles, /Elevated bleeding risk/i);

  const rx = await scanPrescription({
    rawText: "Tab. Napa 500mg 1+0+1 after meal\nCap. Sergel 20mg 1+0+0 before meal",
  });
  assert.equal(rx.source, "parser");
  assert.ok(rx.medicines.length >= 2);
});

test("unit: Google Places normalizer, openNow filter, and dedupe merge", () => {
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
  assert.equal(sorted[1].id, "mid-clinic");
  assert.equal(sorted[2].id, "far-pharm");
  assert.equal(sorted[2].photoName, "places/ChIJ123/photos/AUc789");

  const openOnly = normalizeGooglePlacesResponse(rawPlaces, 23.81, 90.4125, { openNow: true });
  assert.equal(openOnly.length, 2);

  const merged = mergeAndDedupePlaces([[sorted[0]], [sorted[2], sorted[0]], [sorted[1]]]);
  assert.equal(merged.length, 3);
  assert.deepEqual(merged.map((p) => p.category), ["hospital", "clinic", "pharmacy"]);
});

test("unit: validation schemas enforce Vercel Rx size cap and volunteer GPS rules", () => {
  const hugeImg = `data:image/jpeg;base64,${"A".repeat(4_000_000)}`;
  assert.equal(rxScanSchema.safeParse({ imageDataUrl: hugeImg }).success, false);
  assert.equal(volunteerPresenceSchema.safeParse({ online: true }).success, false);
  assert.equal(volunteerPresenceSchema.safeParse({ online: true, lat: 23.8, lng: 90.4 }).success, true);
  assert.equal(volunteerPresenceSchema.safeParse({ online: false }).success, true);
  assert.equal(sosActivateSchema.safeParse({ reason: "Medical emergency", radiusKm: 5 }).success, true);
});

test("unit: Web Push subscription validator requires endpoint + encryption keys", () => {
  assert.equal(isValidPushSubscription(null), false);
  assert.equal(isValidPushSubscription({ endpoint: "https://fcm.googleapis.com/fcm/send/abc" }), false);
  assert.equal(
    isValidPushSubscription({
      endpoint: "javascript:alert(1)",
      keys: { p256dh: "k1", auth: "k2" },
    }),
    false
  );
  assert.equal(
    isValidPushSubscription({
      endpoint: "https://fcm.googleapis.com/fcm/send/abc",
      keys: { p256dh: "BKey123", auth: "AuthSecret456" },
    }),
    true
  );
});

test("unit: Google Maps URL builders (zero OpenStreetMap) & SOS location schema", () => {
  assert.match(googleMapsPinUrl(23.8103, 90.4125), /^https:\/\/www\.google\.com\/maps\/search\//);
  assert.match(googleMapsDirectionsUrl(23.8103, 90.4125), /^https:\/\/www\.google\.com\/maps\/dir\//);
  assert.match(googleMapsEmbedUrl(23.8103, 90.4125, 16), /^https:\/\/maps\.google\.com\/maps\?/);
  assert.equal(googleMapsPinUrl(null, null), null);
  assert.equal(sosLocationUpdateSchema.safeParse({ lat: 23.81, lng: 90.41, accuracy: 12 }).success, true);
  assert.equal(sosLocationUpdateSchema.safeParse({ lat: 200, lng: 90.41 }).success, false);
});

test("unit: timezone-aware medicine reminder next-fire calculator & doctor Rx validation", () => {
  const base = new Date("2026-12-05T02:00:00Z"); // 08:00 Asia/Dhaka (+06:00)
  const laterToday = computeNextFireDate("09:30", "Asia/Dhaka", base);
  assert.equal(laterToday.dateKey, "2026-12-05");
  assert.equal(laterToday.slot, "09:30");
  assert.equal(laterToday.fireAt.toISOString(), "2026-12-05T03:30:00.000Z");

  const nextDay = computeNextFireDate("07:00", "Asia/Dhaka", base);
  assert.equal(nextDay.dateKey, "2026-12-06");
  assert.equal(nextDay.fireAt.toISOString(), "2026-12-06T01:00:00.000Z");

  assert.deepEqual(
    extractMedicineTimes({ time: "08:00", times: ["20:00", "08:00", "invalid"] }),
    ["08:00", "20:00"]
  );

  assert.equal(
    doctorPrescriptionSchema.safeParse({
      title: "Fever Consult",
      diagnosis: "Viral fever",
      medicines: [{ name: "Napa", dose: "500mg", time: "08:00" }],
    }).success,
    true
  );
  assert.equal(
    doctorPrescriptionSchema.safeParse({ title: "Empty", medicines: [] }).success,
    false
  );
});

test("unit: memberScope helpers & 3-workspace path routing", () => {
  assert.equal(normalizeMemberId(undefined), "self");
  assert.equal(normalizeMemberId("  "), "self");
  assert.equal(normalizeMemberId("fam-1"), "fam-1");

  assert.equal(matchesMember({ title: "Legacy Rx" }, "self"), true);
  assert.equal(matchesMember({ title: "Mom Rx", memberId: "fam-mom" }, "self"), false);
  assert.equal(matchesMember({ title: "Mom Rx", memberId: "fam-mom" }, "fam-mom"), true);

  const selfFilter = mongoMemberFilter("self");
  assert.ok(Array.isArray(selfFilter.$or));
  assert.deepEqual(mongoMemberFilter("fam-mom"), { memberId: "fam-mom" });

  assert.equal(getWorkspaceForPath("/dashboard").id, "me");
  assert.equal(getWorkspaceForPath("/family/fam-1").id, "me");
  assert.equal(getWorkspaceForPath("/appointments/register").id, "services");
  assert.equal(getWorkspaceForPath("/first-aid").id, "services");
  assert.equal(getWorkspaceForPath("/community").id, "community");
  assert.equal(getWorkspaceForPath("/alerts").id, "community");
});

test("unit: appointment slot generator respects schedule, duration, booked slots & past cutoff", () => {
  const doc = {
    slotDurationMin: 30,
    weeklySchedule: [
      // Monday (1) 10:00 - 11:30 => 3 slots: 10:00, 10:30, 11:00
      { dayOfWeek: 1, startTime: "10:00", endTime: "11:30", mode: "both" },
    ],
  };
  // 2026-12-21 is a Monday.
  const futureMorning = new Date("2026-12-20T06:00:00Z");
  const slots = generateSlotsForDate(doc, "2026-12-21", new Set(["10:30"]), {
    now: futureMorning,
    timeZone: "Asia/Dhaka",
  });
  assert.equal(slots.length, 3);
  assert.equal(slots[0].available, true);
  assert.equal(slots[1].booked, true);
  assert.equal(slots[1].available, false);
  assert.equal(slots[2].startTime, "11:00");
  assert.equal(slots[2].available, true);

  // Past time check on same day (10:15 Dhaka = 04:15 UTC)
  const midMorning = new Date("2026-12-21T04:15:00Z");
  const sameDaySlots = generateSlotsForDate(doc, "2026-12-21", new Set(), {
    now: midMorning,
    timeZone: "Asia/Dhaka",
  });
  assert.equal(sameDaySlots[0].past, true);
  assert.equal(sameDaySlots[0].available, false);
  assert.equal(sameDaySlots[2].available, true);

  // Unscheduled weekday (Tuesday 2026-12-22) returns empty array
  assert.deepEqual(generateSlotsForDate(doc, "2026-12-22", new Set(), { now: futureMorning }), []);
});

test("unit: hybrid Places provider resolution & Geoapify/Overpass/Doctor normalizers", () => {
  assert.equal(
    resolvePlacesProvider({ placesProvider: "auto", googlePlaces: { enabled: false }, geoapify: { enabled: false } }),
    "osm"
  );
  assert.equal(
    resolvePlacesProvider({ placesProvider: "auto", googlePlaces: { enabled: false }, geoapify: { enabled: true } }),
    "geoapify"
  );
  assert.equal(
    resolvePlacesProvider({ placesProvider: "osm", googlePlaces: { enabled: true }, geoapify: { enabled: true } }),
    "osm"
  );

  const geoPlace = normalizeGeoapifyFeature(
    {
      properties: {
        place_id: "gp1",
        name: "Square Hospital",
        categories: ["healthcare.hospital"],
        formatted: "Panthapath, Dhaka",
        lat: 23.753,
        lon: 90.381,
      },
    },
    23.75,
    90.38
  );
  assert.equal(geoPlace.category, "hospital");
  assert.equal(geoPlace.source, "geoapify");
  assert.ok(geoPlace.distanceKm < 1);

  const osmPlace = normalizeOverpassElement(
    {
      type: "node",
      id: 12345,
      lat: 23.76,
      lon: 90.39,
      tags: { amenity: "pharmacy", name: "Lazz Pharma", opening_hours: "24/7" },
    },
    23.75,
    90.38
  );
  assert.equal(osmPlace.category, "pharmacy");
  assert.equal(osmPlace.openNow, true);
  assert.equal(osmPlace.source, "osm");

  const docPlace = normalizeDoctorPlace(
    {
      _id: "doc1",
      fullName: "Dr. Rahman",
      specialty: "Cardiologist",
      chamberName: "Heart Care",
      area: "Dhanmondi",
      lat: 23.746,
      lng: 90.376,
    },
    23.75,
    90.38
  );
  assert.equal(docPlace.healthoreDoctorId, "doc1");
  assert.equal(docPlace.category, "clinic");
});

test("unit: offline first-aid playbooks have complete EN & Bangla clinical content", () => {
  assert.equal(FIRST_AID_PLAYBOOKS.length, 10);
  for (const pb of FIRST_AID_PLAYBOOKS) {
    assert.ok(pb.id && pb.code && pb.severity);
    for (const lang of ["en", "bn"]) {
      const c = pb[lang];
      assert.ok(c?.title && c?.summary && c?.whenToCall999, `${pb.id}.${lang} missing text`);
      assert.ok(Array.isArray(c.steps) && c.steps.length >= 3, `${pb.id}.${lang} needs >=3 steps`);
      assert.ok(Array.isArray(c.dos) && c.dos.length >= 1, `${pb.id}.${lang} needs dos`);
      assert.ok(Array.isArray(c.donts) && c.donts.length >= 1, `${pb.id}.${lang} needs donts`);
    }
  }
  assert.equal(FIRST_AID_PLAYBOOKS.find((p) => p.id === "cpr")?.hasCprMetronome, true);
});

test("unit: Smart Hybrid QR encodes/decodes round-trip for self and family cards", () => {
  const selfSnapshot = buildOfflineSnapshot({
    profile: {
      name: "Amina Rahman",
      dob: "1992-05-14",
      gender: "Female",
      bloodGroup: "O+",
      phone: "+8801711223344",
      area: "Dhanmondi, Dhaka",
      criticalWarnings: ["Pacemaker implanted"],
      allergies: ["Penicillin", "Sulfa"],
      conditions: ["Asthma"],
      medications: ["Salbutamol inhaler"],
      guardianName: "Karim Rahman",
      guardianPhone: "+8801811223344",
    },
    contacts: [{ name: "Tariq", relation: "Spouse", phone: "+8801911223344" }],
    latestVitals: [
      { type: "bp", systolic: 118, diastolic: 76, unit: "mmHg", risk: "normal", recordedAt: "2026-12-10T10:00:00Z" },
      { type: "spo2", value: 98, unit: "%", risk: "normal", recordedAt: "2026-12-10T10:00:00Z" },
    ],
  });

  const selfQr = buildSmartQrPayload({
    origin: "https://healthore.app",
    publicCardToken: "tok_live_abc123xyz",
    snapshot: selfSnapshot,
    mode: "hybrid",
  });
  assert.ok(selfQr.text.startsWith("https://healthore.app/u/tok_live_abc123xyz#h="));
  assert.equal(selfQr.hasLiveToken, true);

  const parsedSelf = parseAnyQrPayload(selfQr.text);
  assert.equal(parsedSelf.ok, true);
  assert.equal(parsedSelf.kind, "hybrid");
  assert.equal(parsedSelf.token, "tok_live_abc123xyz");
  assert.equal(parsedSelf.snapshot.n, "Amina Rahman");
  assert.equal(parsedSelf.snapshot.b, "O+");
  assert.deepEqual(parsedSelf.snapshot.w, ["Pacemaker implanted"]);
  assert.deepEqual(parsedSelf.snapshot.al, ["Penicillin", "Sulfa"]);
  assert.equal(parsedSelf.snapshot.gd?.p, "+8801811223344");
  assert.equal(parsedSelf.snapshot.ic?.[0]?.p, "+8801911223344");

  const familySnapshot = buildOfflineSnapshot({
    profile: { name: "Nusrat", bloodGroup: "B+", allergies: ["Peanuts"] },
    contacts: [{ name: "Amina", relation: "Mother", phone: "+8801711223344" }],
    memberRelation: "Child",
    emergencyNotes: "Needs pediatric inhaler",
  });
  const familyQr = buildSmartQrPayload({
    origin: "https://healthore.app",
    publicCardToken: null,
    snapshot: familySnapshot,
    mode: "hybrid",
  });
  assert.ok(familyQr.text.startsWith("https://healthore.app/u/offline#h="));
  assert.equal(familyQr.hasLiveToken, false);

  const parsedFamily = parseAnyQrPayload(familyQr.text);
  assert.equal(parsedFamily.ok, true);
  assert.equal(parsedFamily.token, null);
  assert.equal(parsedFamily.snapshot.rel, "Child");
  assert.equal(parsedFamily.snapshot.nt, "Needs pediatric inhaler");
});

test("unit: Offline QR strictly enforces vault secrets exclusion and cardPrivacy toggles", () => {
  const secretSnapshot = buildOfflineSnapshot({
    profile: {
      name: "Secret Holder",
      dob: "1988-03-21",
      nid: "SECRET_NID_99887766",
      guardianNid: "SECRET_GNID_55443322",
      address: "SECRET_HOUSE_42_ROAD_9",
      photoDataUrl: "data:image/jpeg;base64,SECRETPHOTO",
      bloodGroup: "AB-",
      allergies: ["Latex"],
      medications: ["PrivateMed"],
    },
    contacts: [{ name: "Hidden Contact", relation: "Brother", phone: "+8801555000111", email: "hidden@example.com" }],
    cardPrivacy: {
      enabled: true,
      showName: false,
      showMedications: false,
      showContacts: false,
    },
  });

  const { encoded } = encodeOfflinePayload(secretSnapshot);
  const decoded = decodeOfflinePayload(encoded);
  assert.ok(decoded);
  assert.equal(decoded.n, "HealthORE Member");
  assert.equal(decoded.b, "AB-");
  assert.deepEqual(decoded.al, ["Latex"]);
  assert.equal(decoded.m, undefined);
  assert.equal(decoded.ic, undefined);

  const rawDump = JSON.stringify(decoded);
  assert.equal(rawDump.includes("SECRET_NID_99887766"), false);
  assert.equal(rawDump.includes("SECRET_GNID_55443322"), false);
  assert.equal(rawDump.includes("SECRET_HOUSE_42_ROAD_9"), false);
  assert.equal(rawDump.includes("SECRETPHOTO"), false);
  assert.equal(rawDump.includes("1988-03-21"), false);
  assert.equal(rawDump.includes("hidden@example.com"), false);
  assert.equal(rawDump.includes("PrivateMed"), false);

  const disabledSnapshot = buildOfflineSnapshot({
    profile: { name: "Disabled User", bloodGroup: "A+" },
    cardPrivacy: { enabled: false },
  });
  assert.equal(disabledSnapshot.disabled, 1);
  assert.equal(disabledSnapshot.b, undefined);

  const disabledQr = buildSmartQrPayload({
    origin: "https://healthore.app",
    publicCardToken: "tok_disabled_123",
    snapshot: disabledSnapshot,
  });
  assert.equal(disabledQr.text, "https://healthore.app/u/tok_disabled_123");
  assert.equal(disabledQr.text.includes("#h="), false);
});

test("unit: Offline QR triage budget trimming preserves life-safety fields", () => {
  const oversized = buildOfflineSnapshot({
    profile: {
      name: "Tariqul Islam Chowdhury",
      bloodGroup: "O-",
      area: "Mirpur 10, Dhaka North Metropolitan",
      criticalWarnings: ["Anaphylaxis risk — carries EpiPen", "Insulin dependent", "Pacemaker"],
      allergies: ["Penicillin", "Aspirin", "Sulfonamides", "Shellfish", "Contrast Dye", "Ibuprofen"],
      conditions: [
        "Type 1 Diabetes Mellitus with Hypoglycemia",
        "Severe Persistent Bronchial Asthma",
        "Stage 2 Essential Hypertension",
        "Chronic Kidney Disease Stage 3",
        "Coronary Artery Disease Post Stent",
        "Atrial Fibrillation Paroxysmal",
      ],
      medications: [
        "Insulin Glargine 24 units bedtime",
        "Aspirin 75mg once daily morning",
        "Clopidogrel 75mg once daily",
        "Atorvastatin 40mg night",
        "Salbutamol HFA Inhaler PRN",
        "Losartan Potassium 50mg morning",
      ],
      guardianName: "Farhana Chowdhury",
      guardianPhone: "+8801711998877",
    },
    contacts: [
      { name: "Primary ICE", relation: "Spouse", phone: "+8801811998877" },
      { name: "Secondary ICE", relation: "Brother", phone: "+8801911998877" },
      { name: "Third ICE", relation: "Uncle", phone: "+8801611998877" },
    ],
    latestVitals: [
      { type: "bp", systolic: 145, diastolic: 92, unit: "mmHg", risk: "elevated" },
      { type: "sugar", value: 11.4, unit: "mmol/L", risk: "high" },
      { type: "spo2", value: 96, unit: "%", risk: "normal" },
      { type: "hr", value: 88, unit: "bpm", risk: "normal" },
    ],
    emergencyNotes: "Do not give beta blockers or NSAIDs under any emergency scenario; contact spouse first.",
  });

  const result = encodeOfflinePayload(oversized, { maxEncodedChars: 360 });
  assert.ok(result.byteLength <= 360, `Expected <= 360 chars, got ${result.byteLength}`);
  assert.equal(result.truncated, true);
  assert.equal(result.snapshot.tr, 1);

  const decoded = decodeOfflinePayload(result.encoded);
  assert.equal(decoded.b, "O-");
  assert.equal(decoded.n, "Tariqul Islam Chowdhury");
  assert.ok(decoded.w?.length >= 1);
  assert.ok(decoded.al?.length >= 1);
  assert.equal(decoded.ic?.[0]?.p, "+8801811998877");
});

test("unit: Plain-Text, Legacy QR, and Online-Only URL parsing", () => {
  const snap = buildOfflineSnapshot({
    profile: {
      name: "Hasibul Hasan",
      dob: "1990-01-01",
      gender: "Male",
      bloodGroup: "B-",
      allergies: ["Sulfa"],
      medications: ["Napa 500mg"],
    },
    contacts: [{ name: "Rana", relation: "Brother", phone: "+8801712345678" }],
  });
  const plainText = formatPlainTextEmergencyQr(snap);
  const parsedNew = parseAnyQrPayload(plainText);
  assert.equal(parsedNew.ok, true);
  assert.equal(parsedNew.kind, "plaintext");
  assert.equal(parsedNew.snapshot.b, "B-");
  assert.deepEqual(parsedNew.snapshot.al, ["Sulfa"]);
  assert.equal(parsedNew.snapshot.ic?.[0]?.p, "+8801712345678");

  const legacyText = [
    "HealthORE Emergency Card",
    "Name: Legacy Patient",
    "Blood: A+",
    "Allergies: Penicillin",
    "ICE: Mom +8801700001111",
  ].join("\n");
  const parsedLegacy = parseAnyQrPayload(legacyText);
  assert.equal(parsedLegacy.ok, true);
  assert.equal(parsedLegacy.kind, "plaintext");
  assert.equal(parsedLegacy.snapshot.n, "Legacy Patient");
  assert.equal(parsedLegacy.snapshot.b, "A+");
  assert.equal(parsedLegacy.snapshot.ic?.[0]?.p, "+8801700001111");

  const onlineOnly = parseAnyQrPayload("https://healthore.app/u/old_token_without_hash");
  assert.equal(onlineOnly.ok, false);
  assert.equal(onlineOnly.kind, "online_only_url");
  assert.equal(onlineOnly.token, "old_token_without_hash");
});

test("unit: sanitizePhotoDataUrl, doctorProfileSchema & appointment/place photo propagation", () => {
  const validJpeg = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/";
  const validPng = "data:image/png;base64,iVBORw0KGgo=";
  assert.equal(sanitizePhotoDataUrl(validJpeg), validJpeg);
  assert.equal(sanitizePhotoDataUrl(validPng), validPng);
  assert.equal(sanitizePhotoDataUrl("data:image/svg+xml;base64,PHN2Zz4="), "");
  assert.equal(sanitizePhotoDataUrl("https://evil.example/a.jpg"), "");
  assert.equal(sanitizePhotoDataUrl(`data:image/jpeg;base64,${"A".repeat(185_000)}`), "");

  const validDoc = doctorProfileSchema.safeParse({
    fullName: "Dr. Farhana Rahman",
    specialty: "Cardiologist",
    area: "Dhanmondi",
    photoDataUrl: validJpeg,
    customPhoto: true,
  });
  assert.equal(validDoc.success, true);
  assert.equal(validDoc.data.photoDataUrl, validJpeg);

  const badDoc = doctorProfileSchema.safeParse({
    fullName: "Dr. Farhana Rahman",
    specialty: "Cardiologist",
    area: "Dhanmondi",
    photoDataUrl: "data:image/svg+xml;base64,PHN2Zz4=",
  });
  assert.equal(badDoc.success, false);

  const mappedDoc = doctorToClient({
    _id: { toString: () => "doc_1" },
    userId: "u1",
    fullName: "Dr. Farhana",
    specialty: "Cardiologist",
    photoDataUrl: validJpeg,
    customPhoto: false,
  });
  assert.equal(mappedDoc.photoDataUrl, validJpeg);
  assert.equal(mappedDoc.customPhoto, false);

  const mappedAppt = appointmentToClient({
    _id: { toString: () => "appt_1" },
    doctorId: "doc_1",
    doctorName: "Dr. Farhana",
    doctorPhotoDataUrl: validJpeg,
    dateKey: "2026-12-21",
    startTime: "10:00",
  });
  assert.equal(mappedAppt.doctorPhotoDataUrl, validJpeg);

  const place = normalizeDoctorPlace(
    {
      _id: "doc_1",
      fullName: "Dr. Farhana",
      specialty: "Cardiologist",
      lat: 23.75,
      lng: 90.38,
      photoDataUrl: validJpeg,
    },
    23.75,
    90.38
  );
  assert.equal(place.photoDataUrl, validJpeg);
});

test("unit: HealthCard Smart Hybrid & Plain-Text QR rasterized matrices decode cleanly via jsQR", async () => {
  const { default: QRCode } = await import("qrcode");
  const { default: jsQR } = await import("jsqr");

  const rasterizeAndDecode = (payloadText) => {
    const qr = QRCode.create(payloadText, { errorCorrectionLevel: "L" });
    const count = qr.modules.size;
    const quiet = 4;
    const scale = 4;
    const totalMods = count + quiet * 2;
    const dim = totalMods * scale;
    const rgba = new Uint8ClampedArray(dim * dim * 4);
    rgba.fill(255);

    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (!qr.modules.data[r * count + c]) continue;
        const y0 = (r + quiet) * scale;
        const x0 = (c + quiet) * scale;
        for (let dy = 0; dy < scale; dy++) {
          for (let dx = 0; dx < scale; dx++) {
            const idx = ((y0 + dy) * dim + (x0 + dx)) * 4;
            rgba[idx] = 0;
            rgba[idx + 1] = 0;
            rgba[idx + 2] = 0;
            rgba[idx + 3] = 255;
          }
        }
      }
    }

    const decoded = jsQR(rgba, dim, dim);
    assert.ok(decoded?.data, `jsQR failed to decode ${payloadText.length}-char QR`);
    return decoded.data;
  };

  const snap = buildOfflineSnapshot({
    profile: {
      name: "Arafat Hossain",
      dob: "1998-05-12",
      gender: "Male",
      bloodGroup: "O+",
      phone: "+8801711223344",
      area: "Dhanmondi, Dhaka",
      criticalWarnings: ["Insulin dependent"],
      allergies: ["Penicillin", "Sulfa"],
      conditions: ["Diabetes", "Asthma"],
      medications: ["Metformin 500mg", "Salbutamol"],
      guardianName: "Kamrul Hossain",
      guardianPhone: "+8801811223344",
    },
    contacts: [{ name: "Mother", relation: "Parent", phone: "+8801911223344" }],
    latestVitals: [
      { type: "bp", systolic: 120, diastolic: 80, unit: "mmHg", risk: "normal" },
    ],
  });

  // 1. Smart Hybrid URL QR
  const hybrid = buildSmartQrPayload({
    origin: "https://healthore.vercel.app",
    publicCardToken: "aBcDeFgHiJkLmNoPqRsTuVwXyZ012345",
    snapshot: snap,
    mode: "hybrid",
  });
  const scannedHybridRaw = rasterizeAndDecode(hybrid.text);
  assert.equal(scannedHybridRaw, hybrid.text);
  const parsedHybrid = parseAnyQrPayload(scannedHybridRaw);
  assert.equal(parsedHybrid.ok, true);
  assert.equal(parsedHybrid.token, "aBcDeFgHiJkLmNoPqRsTuVwXyZ012345");
  assert.equal(parsedHybrid.snapshot.n, "Arafat Hossain");
  assert.equal(parsedHybrid.snapshot.b, "O+");
  assert.deepEqual(parsedHybrid.snapshot.al, ["Penicillin", "Sulfa"]);
  assert.deepEqual(parsedHybrid.snapshot.w, ["Insulin dependent"]);
  assert.equal(parsedHybrid.snapshot.ic?.[0]?.p, "+8801911223344");
  assert.equal(parsedHybrid.snapshot.vt?.[0]?.[0], "bp");

  // 2. Plain-Text QR
  const plain = buildSmartQrPayload({
    origin: "https://healthore.vercel.app",
    publicCardToken: "aBcDeFgHiJkLmNoPqRsTuVwXyZ012345",
    snapshot: snap,
    mode: "plaintext",
  });
  const scannedPlainRaw = rasterizeAndDecode(plain.text);
  const parsedPlain = parseAnyQrPayload(scannedPlainRaw);
  assert.equal(parsedPlain.ok, true);
  assert.equal(parsedPlain.kind, "plaintext");
  assert.equal(parsedPlain.snapshot.b, "O+");
});

test("unit: sanitizeCarePeerProfile exposes clinical snapshot while stripping vault secrets", () => {
  const validPhoto = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/";
  const sanitized = sanitizeCarePeerProfile({
    userDoc: {
      name: "Alo Bp",
      email: "alo@example.com",
      phone: "+8801711111111",
      photoDataUrl: validPhoto,
      publicCardToken: "tok_peer_abc123456789",
      panicToken: "SECRET_PANIC_TOKEN",
      passwordHash: "SECRET_PW_HASH",
      doctorAccessPasswordHash: "SECRET_DOC_PW",
      lastCheckIn: { status: "ok", at: "2026-12-05T03:01:26.000Z" },
      cardPrivacy: { enabled: true },
    },
    profileDocValue: {
      name: "Alo Bp",
      dob: "1968-02-14",
      gender: "Female",
      bloodGroup: "A+",
      nid: "SECRET_NID_12345",
      guardianNid: "SECRET_GNID_999",
      guardianEmail: "secret.guardian@example.com",
      address: "SECRET_STREET_ADDRESS_42",
      area: "Dhanmondi, Dhaka",
      heightCm: "158",
      weightKg: "62",
      allergies: ["Sulfa"],
      criticalWarnings: ["Hypertension"],
      conditions: ["High BP"],
      medications: ["Amlodipine 5mg"],
      guardianName: "Kamal",
      guardianPhone: "+8801811111111",
    },
    contactsValue: [{ name: "Child", relation: "Son", phone: "+8801911111111", email: "c@example.com" }],
  });

  assert.equal(sanitized.name, "Alo Bp");
  assert.equal(sanitized.bloodGroup, "A+");
  assert.equal(sanitized.photoDataUrl, validPhoto);
  assert.deepEqual(sanitized.allergies, ["Sulfa"]);
  assert.deepEqual(sanitized.criticalWarnings, ["Hypertension"]);
  assert.deepEqual(sanitized.medications, ["Amlodipine 5mg"]);
  assert.equal(sanitized.guardian?.phone, "+8801811111111");
  assert.equal(sanitized.contacts?.[0]?.phone, "+8801911111111");
  assert.equal(sanitized.publicCardToken, "tok_peer_abc123456789");
  assert.ok(typeof sanitized.age === "number" && sanitized.age >= 50);
  assert.equal(sanitized.bmi?.value, 24.8);

  const dump = JSON.stringify(sanitized);
  assert.equal(dump.includes("SECRET_NID_12345"), false);
  assert.equal(dump.includes("SECRET_GNID_999"), false);
  assert.equal(dump.includes("SECRET_STREET_ADDRESS_42"), false);
  assert.equal(dump.includes("SECRET_PANIC_TOKEN"), false);
  assert.equal(dump.includes("SECRET_PW_HASH"), false);
  assert.equal(dump.includes("SECRET_DOC_PW"), false);
  assert.equal(dump.includes("1968-02-14"), false);
  assert.equal(dump.includes("secret.guardian@example.com"), false);
});

test("noakhaliHospitals catalog and zone/live filtering work reliably", () => {
  assert.equal(NOAKHALI_HOSPITALS.length, 15);
  for (const h of NOAKHALI_HOSPITALS) {
    assert.ok(typeof h.image === "string" && h.image.startsWith("/images/hospitals/"));
    assert.ok(h.imageType === "official" || h.imageType === "illustrative");
    const rel = h.image.replace(/^\/+/, "");
    assert.equal(
      fs.existsSync(path.join(process.cwd(), "public", rel)),
      true,
      `Missing hospital image on disk: ${h.image}`
    );
  }
  const uhc = NOAKHALI_HOSPITALS.find((h) => h.id === "sonaimuri-uhc");
  const sadar = NOAKHALI_HOSPITALS.find((h) => h.id === "noakhali-sadar-250");
  assert.ok(uhc && uhc.phones.length > 0 && uhc.lat > 22 && uhc.lng > 90);
  assert.ok(sadar && sadar.officialBeds === 250 && sadar.hasIcu && sadar.hasEmergency247);

  const sonaimuriOnly = filterNoakhaliHospitals(NOAKHALI_HOSPITALS, { zone: "sonaimuri" });
  assert.equal(sonaimuriOnly.length, 6);

  const icuOnly = filterNoakhaliHospitals(NOAKHALI_HOSPITALS, { icuOnly: true });
  assert.ok(icuOnly.some((h) => h.id === "noakhali-sadar-250"));
  assert.ok(icuOnly.some((h) => h.id === "amumc-hospital"));

  const now = Date.UTC(2026, 11, 18, 12, 0, 0);
  const freshReports = {
    "sonaimuri-uhc": {
      status: "available",
      generalAvailable: 4,
      cabinAvailable: 1,
      icuAvailable: 0,
      updatedAt: new Date(now - 60 * 60 * 1000).toISOString(),
    },
    "noakhali-sadar-250": {
      status: "available",
      generalAvailable: 10,
      updatedAt: new Date(now - 20 * 60 * 60 * 1000).toISOString(), // stale (>12h)
    },
  };
  const liveFiltered = filterNoakhaliHospitals(NOAKHALI_HOSPITALS, {
    withLiveSeatsOnly: true,
    reportsById: freshReports,
    now,
  });
  assert.deepEqual(
    liveFiltered.map((h) => h.id),
    ["sonaimuri-uhc"]
  );
  assert.equal(getWorkspaceForPath("/noakhali-hospitals")?.id, "services");
});

test("computeBedFreshness distinguishes live, recent, stale, and unreported updates", () => {
  const now = Date.UTC(2026, 11, 18, 12, 0, 0);
  assert.equal(computeBedFreshness(null, now).tier, "unreported");
  assert.equal(computeBedFreshness(now - 30 * 60 * 1000, now).tier, "live");
  assert.equal(computeBedFreshness(now - 8 * 60 * 60 * 1000, now).tier, "recent");
  const stale = computeBedFreshness(now - 13 * 60 * 60 * 1000, now);
  assert.equal(stale.tier, "stale");
  assert.equal(stale.isStale, true);
});

test("hospitalBedReportSchema accepts verified hospital updates and rejects invalid IDs", () => {
  const ok = hospitalBedReportSchema.safeParse({
    hospitalId: "sonaimuri-uhc",
    status: "limited",
    generalAvailable: "3",
    cabinAvailable: null,
    icuAvailable: 0,
    reporterRole: "hospital_staff",
    note: "3 general ward beds open at 2 PM",
  });
  assert.equal(ok.success, true);
  assert.equal(ok.data.generalAvailable, 3);
  assert.equal(ok.data.cabinAvailable, null);

  const badId = hospitalBedReportSchema.safeParse({
    hospitalId: "unknown-hospital",
    status: "available",
  });
  assert.equal(badId.success, false);
});

test("normalizeLatLng accepts [lat, lng] tuples and { lat, lng } objects safely", () => {
  assert.deepEqual(normalizeLatLng([23.0039, 91.095]), [23.0039, 91.095]);
  assert.deepEqual(normalizeLatLng({ lat: 22.8724, lng: 91.0973 }), [22.8724, 91.0973]);
  assert.deepEqual(normalizeLatLng({ lat: "22.944", lng: "91.106" }), [22.944, 91.106]);
  assert.equal(normalizeLatLng(null), null);
  assert.equal(normalizeLatLng(undefined), null);
  assert.equal(normalizeLatLng({ lat: "", lng: 91 }), null);
  assert.equal(normalizeLatLng([95, 91]), null);
  assert.equal(normalizeLatLng([23, 200]), null);
  assert.equal(normalizeLatLng({ lat: NaN, lng: 91 }), null);
});

test("unit: responder tracking ETA calculator, status meta, and validation schemas", () => {
  const arrived = estimateResponderEta([22.9765, 91.0972], [22.97652, 91.09722]);
  assert.equal(arrived.etaLabel, "Arrived");
  assert.equal(arrived.etaMinutes, 0);

  const walking = estimateResponderEta([22.9765, 91.0972], [22.9795, 91.0972]);
  assert.equal(walking.mode, "walking");
  assert.ok(walking.etaMinutes >= 1);

  const gpsSpeed = estimateResponderEta([22.9765, 91.0972], [22.9965, 91.0972], 10);
  assert.equal(gpsSpeed.mode, "gps");
  assert.ok(gpsSpeed.etaMinutes >= 1);

  assert.equal(getResponderStatusMeta("arrived", "en").label, "Arrived");
  assert.equal(getResponderStatusMeta("assisting", "bn").tone, "purple");
  assert.equal(getResponderStatusMeta("unknown").status, "en_route");

  assert.equal(sosRespondSchema.safeParse({}).success, true);
  assert.equal(sosRespondSchema.safeParse({ lat: 22.97, lng: 91.09, status: "en_route" }).success, true);
  assert.equal(sosResponderLocationSchema.safeParse({}).success, false);
  assert.equal(sosResponderLocationSchema.safeParse({ status: "arrived" }).success, true);
  assert.equal(sosResponderLocationSchema.safeParse({ lat: 22.97, lng: 91.09 }).success, true);
});

test("unit: mediLensSchema & analyzeMediLens offline safety cross-checking", async () => {
  assert.equal(mediLensSchema.safeParse({ mode: "lab_report" }).success, false);
  assert.equal(
    mediLensSchema.safeParse({ mode: "medicine_strip", rawText: "Napa Extra 500mg" }).success,
    true
  );

  const stripResult = await analyzeMediLens({
    mode: "medicine_strip",
    rawText: "Napa Extra 500mg 1+0+1 after meal\nClofenac 50mg 1+0+1 after meal\nWarfarin 5mg 0+0+1",
    allergies: ["NSAID"],
    conditions: ["Asthma"],
  });
  assert.equal(stripResult.source, "parser");
  assert.ok(stripResult.medicines.length >= 2);
  const warningTitles = stripResult.safety.warnings.map((w) => w.title).join(" | ");
  assert.match(warningTitles, /NSAID|bleeding/i);

  const labResult = await analyzeMediLens({
    mode: "lab_report",
    rawText: "CBC Report\nHemoglobin: 13.8 g/dL\nPlatelets: 62 K/uL",
  });
  assert.equal(labResult.detectedType, "lab_report");
  assert.ok(labResult.labFindings.length >= 2);
  assert.equal(getWorkspaceForPath("/medilens").id, "services");
});

test("unit: symptom triage engine maps EN/Bangla/Banglish symptoms and escalates red flags", async () => {
  // Specialty routing across English, Bangla, and Banglish
  assert.equal(
    evaluateSymptomTriage({ symptoms: "skin rash and itching for 4 days", duration: "few_days" }).primarySpecialty,
    "Dermatologist"
  );
  assert.equal(
    evaluateSymptomTriage({ symptoms: "chokh lal hoye ache and eye pain" }).primarySpecialty,
    "Ophthalmologist"
  );
  assert.equal(
    evaluateSymptomTriage({ symptoms: "dat betha ar mari fula" }).primarySpecialty,
    "Dentist"
  );
  assert.equal(
    evaluateSymptomTriage({ symptoms: "pet betha ar gastric acidity" }).primarySpecialty,
    "Gastroenterologist"
  );
  assert.equal(
    evaluateSymptomTriage({ symptoms: "পিরিয়ডের সমস্যা" }).primarySpecialty,
    "Gynecologist"
  );
  assert.equal(
    evaluateSymptomTriage({ symptoms: "high blood sugar and insulin check" }).primarySpecialty,
    "Diabetologist"
  );
  // Child age automatically routes general fever to Pediatrician
  assert.equal(
    evaluateSymptomTriage({ symptoms: "fever and cough", age: 6 }).primarySpecialty,
    "Pediatrician"
  );

  // Red-flag emergency escalation
  const cardiac = evaluateSymptomTriage({
    symptoms: "crushing chest pain spreading to left arm with sweating",
    severity: "severe",
  });
  assert.equal(cardiac.urgency, "emergency");
  assert.equal(cardiac.primarySpecialty, "Cardiologist");
  assert.ok(cardiac.redFlags.length >= 1);

  const stroke = evaluateSymptomTriage({ symptoms: "মুখ বেঁকে গেছে and arm weakness" });
  assert.equal(stroke.urgency, "emergency");
  assert.equal(stroke.primarySpecialty, "Neurologist");

  const snake = evaluateSymptomTriage({ symptoms: "sape kamor diyeche" });
  assert.equal(snake.urgency, "emergency");

  // Validation schema & workspace routing
  assert.equal(doctorRecommendSchema.safeParse({}).success, false);
  assert.equal(doctorRecommendSchema.safeParse({ selectedChips: ["skin"] }).success, true);
  assert.equal(getWorkspaceForPath("/symptom-checker").id, "services");

  // Offline fallback via recommendDoctorSpecialty (OPENROUTER_API_KEY="")
  const offline = await recommendDoctorSpecialty({
    symptoms: "crushing chest pain and sweating",
    severity: "severe",
  });
  assert.equal(offline.source, "rules");
  assert.equal(offline.urgency, "emergency");
  assert.equal(offline.primarySpecialty, "Cardiologist");
});

test("unit: extractMessageText, chatComplete free-model fallback & sanitizePusherPayload", async () => {
  // extractMessageText handles strings, array parts, reasoning blocks, and missing content
  assert.equal(extractMessageText({ message: { content: "  Hello world  " } }), "Hello world");
  assert.equal(
    extractMessageText({ message: { content: [{ type: "text", text: "Part 1 " }, { type: "text", text: "Part 2" }] } }),
    "Part 1 Part 2"
  );
  assert.equal(
    extractMessageText({ message: { content: "<think>internal chain</think>\nCall 999 now." } }),
    "Call 999 now."
  );
  assert.equal(extractMessageText({ message: { content: null } }), "");

  // chatComplete skips dead openai/gpt-oss-120b:free and retries across fallbacks on 429/404/empty
  const origFetch = globalThis.fetch;
  const origKey = process.env.OPENROUTER_API_KEY;
  const origModel = process.env.OPENROUTER_MODEL;
  const calledModels = [];
  try {
    process.env.OPENROUTER_API_KEY = "test-openrouter-key";
    process.env.OPENROUTER_MODEL = "openai/gpt-oss-120b:free";
    globalThis.fetch = async (_url, init) => {
      const body = JSON.parse(init.body);
      calledModels.push(body.model);
      if (calledModels.length === 1) {
        return new Response("Rate limited", { status: 429 });
      }
      if (calledModels.length === 2) {
        return new Response(JSON.stringify({ choices: [{ message: { content: "" } }] }), { status: 200 });
      }
      return new Response(
        JSON.stringify({ choices: [{ message: { content: "Fallback reply ok." } }], model: body.model }),
        { status: 200 }
      );
    };

    const reply = await chatComplete({
      messages: [{ role: "user", content: "What should I do for a burn?" }],
      profile: {},
    });
    assert.equal(reply, "Fallback reply ok.");
    assert.equal(calledModels.includes("openai/gpt-oss-120b:free"), false);
    assert.equal(calledModels[0], "openrouter/free");
    assert.equal(calledModels.length, 3);
  } finally {
    globalThis.fetch = origFetch;
    process.env.OPENROUTER_API_KEY = origKey;
    process.env.OPENROUTER_MODEL = origModel;
  }

  // sanitizePusherPayload strips large base64 photos so SOS events stay under Pusher's 10 KB cap
  const bigPhoto = `data:image/jpeg;base64,${"A".repeat(40_000)}`;
  const rawAlert = {
    id: "sos-1",
    victim: "Test Caller",
    lat: 22.9765,
    lng: 91.0972,
    medicalSnapshot: {
      identity: { name: "Test Caller", photoDataUrl: bigPhoto },
      medical: { bloodGroup: "O+", allergies: ["Penicillin"] },
    },
    responders: [{ userId: "r1", name: "Dr. Rafiq", status: "en_route" }],
  };
  const safe = sanitizePusherPayload(rawAlert);
  assert.equal(safe.medicalSnapshot.identity.photoDataUrl, "");
  assert.equal(safe.medicalSnapshot.medical.bloodGroup, "O+");
  assert.deepEqual(safe.medicalSnapshot.medical.allergies, ["Penicillin"]);
  assert.equal(safe.responders[0].name, "Dr. Rafiq");
  assert.ok(Buffer.byteLength(JSON.stringify(safe), "utf8") < 1024);
  // Original object must not be mutated
  assert.equal(rawAlert.medicalSnapshot.identity.photoDataUrl, bigPhoto);
});
