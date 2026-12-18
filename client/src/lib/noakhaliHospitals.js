export const NOAKHALI_CENTER = [22.944, 91.106];

export const NOAKHALI_ZONES = [
  { id: "all", labelEn: "All Zones", labelBn: "সব এলাকা" },
  { id: "sonaimuri", labelEn: "Sonaimuri", labelBn: "সোনাইমুড়ী" },
  { id: "maijdee", labelEn: "Maijdee (Sadar)", labelBn: "মাইজদী (সদর)" },
  { id: "chowmuhani", labelEn: "Chowmuhani (Begumganj)", labelBn: "চৌমুহনী (বেগমগঞ্জ)" },
];

export const NOAKHALI_TYPES = [
  { id: "all", labelEn: "All Types", labelBn: "সব ধরন" },
  { id: "government", labelEn: "Government", labelBn: "সরকারি" },
  { id: "private", labelEn: "Private Hospital", labelBn: "বেসরকারি হাসপাতাল" },
  { id: "diagnostic", labelEn: "Diagnostic & Consultation", labelBn: "ডায়াগনস্টিক ও কনসালটেশন" },
];

export const BED_AVAILABILITY_STATUSES = ["available", "limited", "full", "unknown"];

/**
 * Verified catalog of hospitals and diagnostic centres across Sonaimuri, Maijdee (Noakhali Sadar),
 * and Chowmuhani (Begumganj). Static figures represent sanctioned/official capacity; real-time
 * available seat counts come strictly from live/crowd-reported MongoDB entries (`hospitalBedReports`).
 */
export const NOAKHALI_HOSPITALS = [
  // ───────── SONAIMURI (6) ─────────
  {
    id: "sonaimuri-uhc",
    image: "/images/hospitals/sonaimuri-uhc.jpg",
    imageType: "illustrative",
    name: "Sonaimuri Upazila Health Complex",
    nameBn: "সোনাইমুড়ী উপজেলা স্বাস্থ্য কমপ্লেক্স",
    zone: "sonaimuri",
    zoneLabel: "Sonaimuri",
    zoneLabelBn: "সোনাইমুড়ী",
    type: "government",
    address: "Hospital Rd, Sonaimuri Upazila, Noakhali - 3827",
    addressBn: "হাসপাতাল রোড, সোনাইমুড়ী উপজেলা, নোয়াখালী - ৩৮২৭",
    officialCapacityLabel: "31–50 Sanctioned Beds",
    officialCapacityLabelBn: "৩১–৫০ অনুমোদিত শয্যা",
    officialBeds: 50,
    hasEmergency247: true,
    hasIcu: false,
    hasNicu: false,
    hasCabin: true,
    hasAmbulance: true,
    phones: ["+8801730324865", "+8801753337756", "+8801711829594"],
    email: "sonaimuri@uhfpo.dghs.gov.bd",
    lat: 23.0039,
    lng: 91.095,
    services: [
      "24/7 Emergency",
      "Outpatient (OPD)",
      "Maternal & Child Care",
      "EPI Vaccination",
      "Ambulance",
      "General Ward",
    ],
    notes: "Primary government referral hospital for Sonaimuri Upazila.",
  },
  {
    id: "sonaimuri-maa-o-shishu",
    image: "/images/hospitals/sonaimuri-maa-o-shishu.jpg",
    imageType: "illustrative",
    name: "Sonaimuri Maa O Shishu Hospital (Pvt.)",
    nameBn: "সোনাইমুড়ী মা ও শিশু হাসপাতাল (প্রা.)",
    zone: "sonaimuri",
    zoneLabel: "Sonaimuri",
    zoneLabelBn: "সোনাইমুড়ী",
    type: "private",
    address: "100 Yards East of Sonaimuri Thana, Sonaimuri, Noakhali",
    addressBn: "সোনাইমুড়ী থানার ১০০ গজ পূর্বে, সোনাইমুড়ী, নোয়াখালী",
    officialCapacityLabel: "Private Maternity & Pediatric Beds + Cabins",
    officialCapacityLabelBn: "বেসরকারি প্রসূতি ও শিশু শয্যা ও কেবিন",
    officialBeds: 30,
    hasEmergency247: true,
    hasIcu: false,
    hasNicu: true,
    hasCabin: true,
    hasAmbulance: true,
    phones: ["+8801705319271"],
    email: "",
    lat: 23.0385,
    lng: 91.1132,
    services: [
      "24/7 Emergency",
      "Maternity & Gynae",
      "NICU / Neonatal",
      "Private Cabins",
      "Ambulance",
    ],
    notes: "Specialized mother, maternity, and pediatric care in Sonaimuri.",
  },
  {
    id: "sonaimuri-general",
    image: "/images/hospitals/sonaimuri-general.jpg",
    imageType: "illustrative",
    name: "Sonaimuri General Hospital",
    nameBn: "সোনাইমুড়ী জেনারেল হাসপাতাল",
    zone: "sonaimuri",
    zoneLabel: "Sonaimuri",
    zoneLabelBn: "সোনাইমুড়ী",
    type: "private",
    address: "Chatar Paiya Rd, Sonaimuri, Noakhali",
    addressBn: "চাটার পাইয়া রোড, সোনাইমুড়ী, নোয়াখালী",
    officialCapacityLabel: "General Ward & Private Cabins",
    officialCapacityLabelBn: "জেনারেল ওয়ার্ড ও প্রাইভেট কেবিন",
    officialBeds: 25,
    hasEmergency247: true,
    hasIcu: false,
    hasNicu: false,
    hasCabin: true,
    hasAmbulance: false,
    phones: ["+8801714369695"],
    email: "",
    lat: 23.0372,
    lng: 91.1118,
    services: ["24/7 Emergency", "General Medicine", "Surgery", "Private Cabins", "Pathology"],
    notes: "24/7 private inpatient and emergency facility on Chatar Paiya Rd.",
  },
  {
    id: "sonaimuri-central",
    image: "/images/hospitals/sonaimuri-central.jpg",
    imageType: "illustrative",
    name: "Sonaimuri Central Hospital & Diagnostic Center",
    nameBn: "সোনাইমুড়ী সেন্ট্রাল হাসপাতাল ও ডায়াগনস্টিক সেন্টার",
    zone: "sonaimuri",
    zoneLabel: "Sonaimuri",
    zoneLabelBn: "সোনাইমুড়ী",
    type: "private",
    address: "Ema Plaza, East Side of Boro Mosque, Eshak Miah Rd, Sonaimuri",
    addressBn: "ইমা প্লাজা, বড় মসজিদের পূর্ব পাশে, ইছহাক মিয়া রোড, সোনাইমুড়ী",
    officialCapacityLabel: "Inpatient Beds & Consultation Chambers",
    officialCapacityLabelBn: "ইনপেশেন্ট শয্যা ও কনসালটেশন চেম্বার",
    officialBeds: 20,
    hasEmergency247: true,
    hasIcu: false,
    hasNicu: false,
    hasCabin: true,
    hasAmbulance: false,
    phones: ["+8801714369695"],
    email: "",
    lat: 23.0394,
    lng: 91.1105,
    services: ["Diagnostics & Lab", "Ultrasonography", "Specialist Chambers", "Cabins"],
    notes: "Central town hospital and diagnostic hub near Boro Mosque.",
  },
  {
    id: "sonaimuri-adhunik-shishu",
    image: "/images/hospitals/sonaimuri-adhunik-shishu.jpg",
    imageType: "illustrative",
    name: "Sonaimuri Adhunik Shishu Hospital",
    nameBn: "সোনাইমুড়ী আধুনিক শিশু হাসপাতাল",
    zone: "sonaimuri",
    zoneLabel: "Sonaimuri",
    zoneLabelBn: "সোনাইমুড়ী",
    type: "private",
    address: "Sonaimuri Bazaar, Sonaimuri, Noakhali",
    addressBn: "সোনাইমুড়ী বাজার, সোনাইমুড়ী, নোয়াখালী",
    officialCapacityLabel: "Pediatric Ward, NICU & Cabins",
    officialCapacityLabelBn: "শিশু ওয়ার্ড, এনআইসিইউ ও কেবিন",
    officialBeds: 20,
    hasEmergency247: true,
    hasIcu: false,
    hasNicu: true,
    hasCabin: true,
    hasAmbulance: false,
    phones: ["+8801783759585"],
    email: "",
    lat: 23.0365,
    lng: 91.1092,
    services: ["Pediatrics", "Neonatal Care / NICU", "24/7 Emergency", "Private Cabins"],
    notes: "Dedicated pediatric and neonatal care hospital in Sonaimuri Bazaar.",
  },
  {
    id: "sonaimuri-niramoy",
    image: "/images/hospitals/sonaimuri-niramoy.jpg",
    imageType: "illustrative",
    name: "The Niramoy Diagnostic Center",
    nameBn: "দ্য নিরাময় ডায়াগনস্টিক সেন্টার",
    zone: "sonaimuri",
    zoneLabel: "Sonaimuri",
    zoneLabelBn: "সোনাইমুড়ী",
    type: "diagnostic",
    address: "Ali Tower, Sonaimuri, Noakhali",
    addressBn: "আলী টাওয়ার, সোনাইমুড়ী, নোয়াখালী",
    officialCapacityLabel: "Outpatient & Diagnostics (No Inpatient Beds)",
    officialCapacityLabelBn: "আউটপেশেন্ট ও ডায়াগনস্টিক (ইনপেশেন্ট শয্যা নেই)",
    officialBeds: 0,
    hasEmergency247: false,
    hasIcu: false,
    hasNicu: false,
    hasCabin: false,
    hasAmbulance: false,
    phones: ["+8801831297000"],
    email: "",
    lat: 23.0379,
    lng: 91.1144,
    services: ["Digital X-Ray", "Pathology Lab", "ECG & Echo", "Doctor Chambers"],
    notes: "Outpatient diagnostics and specialist consultation in Sonaimuri.",
  },

  // ───────── MAIJDEE · NOAKHALI SADAR (5) ─────────
  {
    id: "noakhali-sadar-250",
    image: "/images/hospitals/noakhali-sadar-250.jpg",
    imageType: "official",
    name: "250-Bed Noakhali General Hospital (Sadar)",
    nameBn: "২৫০ শয্যা বিশিষ্ট নোয়াখালী জেনারেল হাসপাতাল (সদর)",
    zone: "maijdee",
    zoneLabel: "Maijdee (Sadar)",
    zoneLabelBn: "মাইজদী (সদর)",
    type: "government",
    address: "2 Hospital Rd, Maijdee Court, Noakhali - 3800",
    addressBn: "২ হাসপাতাল রোড, মাইজদী কোর্ট, নোয়াখালী - ৩৮০০",
    officialCapacityLabel: "250 Sanctioned Beds (District Referral)",
    officialCapacityLabelBn: "২৫০ অনুমোদিত শয্যা (জেলা সদর হাসপাতাল)",
    officialBeds: 250,
    hasEmergency247: true,
    hasIcu: true,
    hasNicu: true,
    hasCabin: true,
    hasAmbulance: true,
    phones: ["0321-61333", "+8801715241399"],
    email: "noakhali@hospi.dghs.gov.bd",
    lat: 22.8724,
    lng: 91.0973,
    services: [
      "24/7 Emergency",
      "ICU",
      "NICU / SCANU",
      "Surgery & Ortho",
      "Medicine & Gynae",
      "Blood Bank",
      "Ambulance",
    ],
    notes: "Main 250-bed district government hospital serving all of Noakhali.",
  },
  {
    id: "prime-hospital-maijdee",
    image: "/images/hospitals/prime-hospital-maijdee.jpg",
    imageType: "illustrative",
    name: "Prime Hospital Ltd. (Maijdee)",
    nameBn: "প্রাইম হাসপাতাল লি. (মাইজদী)",
    zone: "maijdee",
    zoneLabel: "Maijdee (Sadar)",
    zoneLabelBn: "মাইজদী (সদর)",
    type: "private",
    address: "Hospital Rd, Maijdee Court, Noakhali",
    addressBn: "হাসপাতাল রোড, মাইজদী কোর্ট, নোয়াখালী",
    officialCapacityLabel: "Multi-Specialty Private Beds, ICU & Cabins",
    officialCapacityLabelBn: "মাল্টি-স্পেশালিটি শয্যা, আইসিইউ ও কেবিন",
    officialBeds: 100,
    hasEmergency247: true,
    hasIcu: true,
    hasNicu: true,
    hasCabin: true,
    hasAmbulance: true,
    phones: ["09617-080808", "0321-62361"],
    email: "",
    lat: 22.8712,
    lng: 91.0985,
    services: [
      "24/7 Emergency",
      "ICU / CCU",
      "NICU",
      "AC / Non-AC Cabins",
      "Dialysis",
      "Ambulance",
    ],
    notes: "Major private tertiary hospital in Maijdee with ICU and NICU support.",
  },
  {
    id: "modern-hospital-maijdee",
    image: "/images/hospitals/modern-hospital-maijdee.jpg",
    imageType: "illustrative",
    name: "Modern Hospital (Maijdee)",
    nameBn: "মডার্ন হাসপাতাল (মাইজদী)",
    zone: "maijdee",
    zoneLabel: "Maijdee (Sadar)",
    zoneLabelBn: "মাইজদী (সদর)",
    type: "private",
    address: "Maijdee Bazaar Main Rd, Maijdee, Noakhali",
    addressBn: "মাইজদী বাজার মেইন রোড, মাইজদী, নোয়াখালী",
    officialCapacityLabel: "Inpatient Wards, ICU, NICU & Cabins",
    officialCapacityLabelBn: "ইনপেশেন্ট ওয়ার্ড, আইসিইউ, এনআইসিইউ ও কেবিন",
    officialBeds: 70,
    hasEmergency247: true,
    hasIcu: true,
    hasNicu: true,
    hasCabin: true,
    hasAmbulance: true,
    phones: ["+8801714101446", "+8801813203623"],
    email: "",
    lat: 22.8689,
    lng: 91.0968,
    services: ["24/7 Emergency", "ICU", "NICU", "Laparoscopic Surgery", "Cabins", "Ambulance"],
    notes: "Established private hospital on Maijdee Bazaar Main Rd.",
  },
  {
    id: "good-heal-maijdee",
    image: "/images/hospitals/good-heal-maijdee.jpg",
    imageType: "illustrative",
    name: "Good Heal Hospital Complex",
    nameBn: "গুড হিল হাসপাতাল কমপ্লেক্স",
    zone: "maijdee",
    zoneLabel: "Maijdee (Sadar)",
    zoneLabelBn: "মাইজদী (সদর)",
    type: "private",
    address: "Hospital Rd, Maijdee Court, Noakhali",
    addressBn: "হাসপাতাল রোড, মাইজদী কোর্ট, নোয়াখালী",
    officialCapacityLabel: "Private Wards & Deluxe Cabins",
    officialCapacityLabelBn: "প্রাইভেট ওয়ার্ড ও ডিলাক্স কেবিন",
    officialBeds: 50,
    hasEmergency247: true,
    hasIcu: false,
    hasNicu: false,
    hasCabin: true,
    hasAmbulance: true,
    phones: ["+8801718500280", "+8801711464812"],
    email: "",
    lat: 22.8731,
    lng: 91.0962,
    services: ["24/7 Emergency", "Surgery & Gynae", "Private Cabins", "Diagnostics", "Ambulance"],
    notes: "Private hospital and diagnostic complex near Sadar Hospital Rd.",
  },
  {
    id: "metro-hospital-maijdee",
    image: "/images/hospitals/metro-hospital-maijdee.jpg",
    imageType: "illustrative",
    name: "Metro Hospital (Maijdee)",
    nameBn: "মেট্রো হাসপাতাল (মাইজদী)",
    zone: "maijdee",
    zoneLabel: "Maijdee (Sadar)",
    zoneLabelBn: "মাইজদী (সদর)",
    type: "private",
    address: "Holding 1125/02 Central Rd, Hospital Rd, Maijdee, Noakhali",
    addressBn: "হোল্ডিং ১১২৫/০২ সেন্ট্রাল রোড, হাসপাতাল রোড, মাইজদী",
    officialCapacityLabel: "General Beds & Cabins",
    officialCapacityLabelBn: "জেনারেল শয্যা ও কেবিন",
    officialBeds: 40,
    hasEmergency247: true,
    hasIcu: false,
    hasNicu: false,
    hasCabin: true,
    hasAmbulance: false,
    phones: ["+8801710088722"],
    email: "",
    lat: 22.8705,
    lng: 91.0954,
    services: ["24/7 Emergency", "Medicine & Surgery", "Private Cabins", "Pathology"],
    notes: "Private multi-care hospital along Central / Hospital Rd, Maijdee.",
  },

  // ───────── CHOWMUHANI · BEGUMGANJ (4) ─────────
  {
    id: "amumc-hospital",
    image: "/images/hospitals/amumc-hospital.jpg",
    imageType: "illustrative",
    name: "Abdul Malek Ukil Medical College Hospital",
    nameBn: "আব্দুল মালেক উকিল মেডিকেল কলেজ হাসপাতাল",
    zone: "chowmuhani",
    zoneLabel: "Chowmuhani (Begumganj)",
    zoneLabelBn: "চৌমুহনী (বেগমগঞ্জ)",
    type: "government",
    address: "Begumganj–Sonaimuri–Ramganj Rd, Chowmuhani, Noakhali",
    addressBn: "বেগমগঞ্জ–সোনাইমুড়ী–রামগঞ্জ সড়ক, চৌমুহনী, নোয়াখালী",
    officialCapacityLabel: "Public Teaching Hospital (250–500 Bed Complex)",
    officialCapacityLabelBn: "সরকারি মেডিকেল কলেজ হাসপাতাল",
    officialBeds: 250,
    hasEmergency247: true,
    hasIcu: true,
    hasNicu: true,
    hasCabin: false,
    hasAmbulance: true,
    phones: ["+8801822233069"],
    email: "",
    lat: 22.9525,
    lng: 91.1147,
    services: [
      "24/7 Emergency",
      "Tertiary Referral",
      "ICU",
      "NICU",
      "Specialist OPD",
      "Ambulance",
    ],
    notes: "Public medical college teaching hospital on the Begumganj–Sonaimuri corridor.",
  },
  {
    id: "comfort-general-chowmuhani",
    image: "/images/hospitals/comfort-general-chowmuhani.jpg",
    imageType: "illustrative",
    name: "Comfort General Hospital (Chowmuhani)",
    nameBn: "কমফোর্ট জেনারেল হাসপাতাল (চৌমুহনী)",
    zone: "chowmuhani",
    zoneLabel: "Chowmuhani (Begumganj)",
    zoneLabelBn: "চৌমুহনী (বেগমগঞ্জ)",
    type: "private",
    address: "Feni Rd (Beside Municipality Gate), Purba Bazar, Chowmuhani",
    addressBn: "ফেনী রোড (পৌরসভা গেট সংলগ্ন), পূর্ব বাজার, চৌমুহনী",
    officialCapacityLabel: "Up to 100 Beds, ICU & Cabins",
    officialCapacityLabelBn: "প্রায় ১০০ শয্যা, আইসিইউ ও কেবিন",
    officialBeds: 100,
    hasEmergency247: true,
    hasIcu: true,
    hasNicu: false,
    hasCabin: true,
    hasAmbulance: true,
    phones: ["+8801896170720", "+8801865204600"],
    email: "",
    lat: 22.9438,
    lng: 91.1218,
    services: ["24/7 Emergency", "ICU", "CT / Imaging", "Private Cabins", "Ambulance"],
    notes: "Multi-specialty private hospital beside Chowmuhani Municipality Gate.",
  },
  {
    id: "prime-hospital-chowmuhani",
    image: "/images/hospitals/prime-hospital-chowmuhani.jpg",
    imageType: "illustrative",
    name: "Prime Hospital Ltd. (Chowmuhani Unit-2)",
    nameBn: "প্রাইম হাসপাতাল লি. (চৌমুহনী ইউনিট-২)",
    zone: "chowmuhani",
    zoneLabel: "Chowmuhani (Begumganj)",
    zoneLabelBn: "চৌমুহনী (বেগমগঞ্জ)",
    type: "private",
    address: "Chowmuhani Main Rd, Begumganj, Noakhali",
    addressBn: "চৌমুহনী মেইন রোড, বেগমগঞ্জ, নোয়াখালী",
    officialCapacityLabel: "Multi-Specialty Beds, ICU & Cabins",
    officialCapacityLabelBn: "মাল্টি-স্পেশালিটি শয্যা, আইসিইউ ও কেবিন",
    officialBeds: 60,
    hasEmergency247: true,
    hasIcu: true,
    hasNicu: false,
    hasCabin: true,
    hasAmbulance: true,
    phones: ["09617-090909"],
    email: "",
    lat: 22.9451,
    lng: 91.1189,
    services: ["24/7 Emergency", "ICU / CCU", "Private Cabins", "Cardiology", "Ambulance"],
    notes: "Chowmuhani branch of Prime Hospital on the main highway.",
  },
  {
    id: "labaid-chowmuhani",
    image: "/images/hospitals/labaid-chowmuhani.jpg",
    imageType: "illustrative",
    name: "Labaid Diagnostic & Consultation Centre (Chowmuhani)",
    nameBn: "ল্যাবএইড ডায়াগনস্টিক ও কনসালটেশন সেন্টার (চৌমুহনী)",
    zone: "chowmuhani",
    zoneLabel: "Chowmuhani (Begumganj)",
    zoneLabelBn: "চৌমুহনী (বেগমগঞ্জ)",
    type: "diagnostic",
    address: "Alipur, Maijdee Rd Chowrasta, Chowmuhani, Noakhali",
    addressBn: "আলীপুর, মাইজদী রোড চৌরাস্তা, চৌমুহনী, নোয়াখালী",
    officialCapacityLabel: "Outpatient & Diagnostics (No Inpatient Beds)",
    officialCapacityLabelBn: "আউটপেশেন্ট ও ডায়াগনস্টিক (ইনপেশেন্ট শয্যা নেই)",
    officialBeds: 0,
    hasEmergency247: false,
    hasIcu: false,
    hasNicu: false,
    hasCabin: false,
    hasAmbulance: false,
    phones: ["10606", "+8801766661600"],
    email: "",
    lat: 22.9412,
    lng: 91.1154,
    services: ["CT & MRI", "Pathology & Lab", "Specialist Chambers", "Pharmacy"],
    notes: "National diagnostic network branch at Chowmuhani Chowrasta.",
  },
];

export const NOAKHALI_HOSPITAL_IDS = NOAKHALI_HOSPITALS.map((h) => h.id);

export const NOAKHALI_HOSPITAL_MAP = Object.fromEntries(
  NOAKHALI_HOSPITALS.map((h) => [h.id, h])
);

/**
 * Classifies how fresh a live/crowd-reported bed status update is:
 * - "live": <= 4 hours old
 * - "recent": > 4 hours and <= 12 hours old
 * - "stale": > 12 hours old (UI treats counts as unconfirmed and nudges callers to dial desk)
 * - "unreported": no timestamp
 */
export function computeBedFreshness(updatedAt, now = Date.now()) {
  if (!updatedAt) {
    return { tier: "unreported", ageMinutes: null, isStale: true };
  }
  const ts = typeof updatedAt === "number" ? updatedAt : new Date(updatedAt).getTime();
  if (!Number.isFinite(ts)) {
    return { tier: "unreported", ageMinutes: null, isStale: true };
  }
  const ageMs = Math.max(0, now - ts);
  const ageMinutes = Math.round(ageMs / 60000);
  if (ageMinutes <= 240) {
    return { tier: "live", ageMinutes, isStale: false };
  }
  if (ageMinutes <= 720) {
    return { tier: "recent", ageMinutes, isStale: false };
  }
  return { tier: "stale", ageMinutes, isStale: true };
}

/**
 * Filters the Noakhali hospital catalog by zone, facility type, capabilities,
 * live reported availability, and search query.
 */
export function filterNoakhaliHospitals(hospitals, opts = {}) {
  const {
    zone = "all",
    type = "all",
    query = "",
    emergencyOnly = false,
    icuOnly = false,
    withLiveSeatsOnly = false,
    reportsById = {},
    now = Date.now(),
  } = opts;

  const q = String(query || "").trim().toLowerCase();

  return (hospitals || []).filter((h) => {
    if (zone && zone !== "all" && h.zone !== zone) return false;
    if (type && type !== "all" && h.type !== type) return false;
    if (emergencyOnly && !h.hasEmergency247) return false;
    if (icuOnly && !h.hasIcu && !h.hasNicu) return false;

    if (withLiveSeatsOnly) {
      const report = reportsById[h.id];
      if (!report) return false;
      const freshness = computeBedFreshness(report.updatedAt, now);
      if (freshness.isStale) return false;
      const totalAvail =
        (Number(report.generalAvailable) || 0) +
        (Number(report.cabinAvailable) || 0) +
        (Number(report.icuAvailable) || 0);
      if (totalAvail <= 0 && report.status !== "available" && report.status !== "limited") {
        return false;
      }
    }

    if (q) {
      const haystack = [
        h.name,
        h.nameBn,
        h.zoneLabel,
        h.zoneLabelBn,
        h.address,
        h.addressBn,
        h.notes,
        ...(h.services || []),
        ...(h.phones || []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });
}
