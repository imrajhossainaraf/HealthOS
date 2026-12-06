import test from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-for-healthos-unit-32-chars-min";
process.env.OPENROUTER_API_KEY = "";

const { normalizePhone } = await import("../src/server/phone.js");
const { getUserEntitlements } = await import("../src/server/entitlements.js");
const { checkClinicalSafety, scanPrescription } = await import("../src/server/ai.js");
const { normalizeGooglePlacesResponse, mergeAndDedupePlaces } = await import("../src/server/places.js");
const { isValidPushSubscription } = await import("../src/server/push.js");
const { computeNextFireDate, extractMedicineTimes } = await import("../src/server/reminders.js");
const { googleMapsPinUrl, googleMapsDirectionsUrl, googleMapsEmbedUrl } = await import("../src/lib/maps.js");
const {
  doctorPrescriptionSchema,
  rxScanSchema,
  sosActivateSchema,
  sosLocationUpdateSchema,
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
