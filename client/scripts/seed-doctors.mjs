// Idempotent MongoDB seeder creating 10 diverse test doctor profiles with portrait photos.
// Usage:
//   npm run db:seed-doctors
//   npm run db:seed-doctors -- --clean
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { MongoClient } from "mongodb";
import { sanitizePhotoDataUrl } from "../src/server/photo.js";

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

const FULL_WEEK_MORNING_EVENING = [
  { dayOfWeek: 0, startTime: "09:00", endTime: "13:00", mode: "both" },
  { dayOfWeek: 1, startTime: "16:00", endTime: "21:00", mode: "both" },
  { dayOfWeek: 2, startTime: "16:00", endTime: "21:00", mode: "both" },
  { dayOfWeek: 3, startTime: "16:00", endTime: "21:00", mode: "both" },
  { dayOfWeek: 4, startTime: "16:00", endTime: "21:00", mode: "both" },
  { dayOfWeek: 5, startTime: "10:00", endTime: "13:00", mode: "online" },
  { dayOfWeek: 6, startTime: "09:00", endTime: "14:00", mode: "both" },
];

const TEST_DOCTORS = [
  {
    userId: "seed-doctor-01",
    gender: "women",
    fullName: "Dr. Farhana Rahman",
    specialty: "Cardiologist",
    qualifications: "MBBS, FCPS (Cardiology), MD",
    licenseNumber: "A-48210",
    experienceYears: 14,
    bio: "Interventional & preventive cardiologist focusing on hypertension, arrhythmias, and post-stent cardiac rehab.",
    languages: ["English", "বাংলা"],
    consultationModes: ["in_person", "online"],
    feeBdt: 1200,
    chamberName: "Heart & Vascular Care Centre",
    chamberAddress: "House 24, Road 9/A, Dhanmondi",
    area: "Dhanmondi, Dhaka",
    phone: "+8801711200101",
    lat: 23.7461,
    lng: 90.3742,
    slotDurationMin: 30,
  },
  {
    userId: "seed-doctor-02",
    gender: "men",
    fullName: "Dr. Tanvir Ahmed",
    specialty: "Pediatrician",
    qualifications: "MBBS, DCH, FCPS (Pediatrics)",
    licenseNumber: "A-51904",
    experienceYears: 11,
    bio: "Child & adolescent health specialist handling newborn care, pediatric asthma, nutrition, and immunization.",
    languages: ["English", "বাংলা"],
    consultationModes: ["in_person", "online"],
    feeBdt: 800,
    chamberName: "Shishu Care Clinic",
    chamberAddress: "Plot 12, Sonargaon Janapath, Sector 7, Uttara",
    area: "Uttara, Dhaka",
    phone: "+8801711200102",
    lat: 23.8759,
    lng: 90.3995,
    slotDurationMin: 20,
  },
  {
    userId: "seed-doctor-03",
    gender: "women",
    fullName: "Dr. Nusrat Jahan",
    specialty: "Gynecologist",
    qualifications: "MBBS, FCPS (Obs & Gynae)",
    licenseNumber: "A-46338",
    experienceYears: 13,
    bio: "Maternal care, PCOS management, and high-risk obstetrics specialist offering compassionate outpatient consultations.",
    languages: ["English", "বাংলা"],
    consultationModes: ["in_person", "online"],
    feeBdt: 1000,
    chamberName: "MatriCare Specialty Chamber",
    chamberAddress: "House 18, Road 71, Gulshan 2",
    area: "Gulshan 2, Dhaka",
    phone: "+8801711200103",
    lat: 23.7925,
    lng: 90.4078,
    slotDurationMin: 30,
  },
  {
    userId: "seed-doctor-04",
    gender: "men",
    fullName: "Dr. Mahmudul Hasan",
    specialty: "Dermatologist",
    qualifications: "MBBS, DDV (DU), MCPS",
    licenseNumber: "A-55120",
    experienceYears: 9,
    bio: "Clinical dermatologist treating eczema, fungal infections, acne, psoriasis, and allergic skin disorders.",
    languages: ["English", "বাংলা"],
    consultationModes: ["in_person", "online"],
    feeBdt: 700,
    chamberName: "ClearSkin Consultation Point",
    chamberAddress: "Block C, Road 4, Banani",
    area: "Banani, Dhaka",
    phone: "+8801711200104",
    lat: 23.7937,
    lng: 90.4066,
    slotDurationMin: 20,
  },
  {
    userId: "seed-doctor-05",
    gender: "men",
    fullName: "Dr. Kamrul Islam",
    specialty: "Orthopedic",
    qualifications: "MBBS, MS (Orthopedics)",
    licenseNumber: "A-43019",
    experienceYears: 16,
    bio: "Bone, joint, and sports injury surgeon specializing in osteoarthritis care, fracture rehab, and spine pain.",
    languages: ["English", "বাংলা"],
    consultationModes: ["in_person"],
    feeBdt: 1000,
    chamberName: "OrthoSpine Diagnostic & Clinic",
    chamberAddress: "58 Panthapath, Green Road Corner",
    area: "Panthapath, Dhaka",
    phone: "+8801711200105",
    lat: 23.7518,
    lng: 90.3865,
    slotDurationMin: 30,
  },
  {
    userId: "seed-doctor-06",
    gender: "women",
    fullName: "Dr. Sabrina Karim",
    specialty: "Neurologist",
    qualifications: "MBBS, MD (Neurology)",
    licenseNumber: "A-49772",
    experienceYears: 12,
    bio: "Neurologist focused on migraine, epilepsy, stroke recovery follow-up, and peripheral neuropathy management.",
    languages: ["English", "বাংলা"],
    consultationModes: ["in_person", "online"],
    feeBdt: 1400,
    chamberName: "NeuroHealth Medical Hub",
    chamberAddress: "House 7, Road 104, Gulshan 2",
    area: "Gulshan, Dhaka",
    phone: "+8801711200106",
    lat: 23.7889,
    lng: 90.4152,
    slotDurationMin: 30,
  },
  {
    userId: "seed-doctor-07",
    gender: "men",
    fullName: "Dr. Rafiqul Alam",
    specialty: "General Physician",
    qualifications: "MBBS, BCS (Health), CCD",
    licenseNumber: "A-60241",
    experienceYears: 7,
    bio: "Primary care family physician for seasonal viral fevers, dengue monitoring, preventive checkups, and acute infections.",
    languages: ["English", "বাংলা"],
    consultationModes: ["in_person", "online"],
    feeBdt: 500,
    chamberName: "Mirpur Family Clinic",
    chamberAddress: "Plot 9, Section 10 Circle, Mirpur",
    area: "Mirpur 10, Dhaka",
    phone: "+8801711200107",
    lat: 23.8069,
    lng: 90.3687,
    slotDurationMin: 20,
  },
  {
    userId: "seed-doctor-08",
    gender: "women",
    fullName: "Dr. Tasnim Chowdhury",
    specialty: "ENT Specialist",
    qualifications: "MBBS, DLO, FCPS (ENT)",
    licenseNumber: "A-53814",
    experienceYears: 10,
    bio: "Ear, nose, throat, sinusitis, vertigo, and voice disorder specialist with pediatric ENT experience.",
    languages: ["English", "বাংলা"],
    consultationModes: ["in_person", "online"],
    feeBdt: 900,
    chamberName: "Bashundhara ENT Centre",
    chamberAddress: "Block D, Main Road, Bashundhara R/A",
    area: "Bashundhara, Dhaka",
    phone: "+8801711200108",
    lat: 23.8191,
    lng: 90.4316,
    slotDurationMin: 20,
  },
  {
    userId: "seed-doctor-09",
    gender: "men",
    fullName: "Dr. Ashraful Haque",
    specialty: "Diabetologist",
    qualifications: "MBBS, DEM (BIRDEM), CCD",
    licenseNumber: "A-44908",
    experienceYears: 15,
    bio: "Diabetes, thyroid, and metabolic health specialist helping families stabilize blood sugar and prevent complications.",
    languages: ["English", "বাংলা"],
    consultationModes: ["in_person", "online"],
    feeBdt: 1100,
    chamberName: "Metabolic & Diabetes Care",
    chamberAddress: "212 Elephant Road, Hatirpool",
    area: "Shahbagh, Dhaka",
    phone: "+8801711200109",
    lat: 23.7396,
    lng: 90.3911,
    slotDurationMin: 30,
  },
  {
    userId: "seed-doctor-10",
    gender: "women",
    fullName: "Dr. Samira Sultana",
    specialty: "Psychiatrist",
    qualifications: "MBBS, MCPS (Psychiatry), MPhil",
    licenseNumber: "A-57605",
    experienceYears: 8,
    bio: "Compassionate mental health specialist supporting anxiety, insomnia, caregiver burnout, and adolescent stress.",
    languages: ["English", "বাংলা"],
    consultationModes: ["online", "in_person"],
    feeBdt: 1300,
    chamberName: "MindSpace Telehealth & Clinic",
    chamberAddress: "House 14, Satmasjid Road, Mohammadpur",
    area: "Mohammadpur, Dhaka",
    phone: "+8801711200110",
    lat: 23.7654,
    lng: 90.3626,
    slotDurationMin: 30,
  },
];

function pickRandomIds(count, max = 90) {
  const used = new Set();
  while (used.size < count) {
    used.add(Math.floor(Math.random() * max) + 1);
  }
  return [...used];
}

async function generateSharpAvatarFallback(fullName, idx) {
  const { default: sharp } = await import("sharp");
  const initials = fullName
    .replace(/^dr\.?\s+/i, "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("") || "DR";
  const palettes = [
    ["#1d4ed8", "#3b82f6"],
    ["#0f766e", "#14b8a6"],
    ["#6d28d9", "#8b5cf6"],
    ["#be123c", "#f43f5e"],
    ["#0369a1", "#0ea5e9"],
  ];
  const [c1, c2] = palettes[idx % palettes.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" viewBox="0 0 220 220">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${c1}" />
        <stop offset="100%" stop-color="${c2}" />
      </linearGradient>
    </defs>
    <rect width="220" height="220" fill="url(#g)" />
    <circle cx="110" cy="84" r="38" fill="rgba(255,255,255,0.22)" />
    <text x="110" y="128" text-anchor="middle" font-family="Arial,sans-serif" font-size="72" font-weight="bold" fill="#ffffff">${initials}</text>
  </svg>`;
  const buf = await sharp(Buffer.from(svg)).jpeg({ quality: 86 }).toBuffer();
  return `data:image/jpeg;base64,${buf.toString("base64")}`;
}

async function fetchRandomPortrait(gender, portraitId, fullName, idx) {
  const url = `https://randomuser.me/api/portraits/${gender}/${portraitId}.jpg`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const arr = await res.arrayBuffer();
    const buf = Buffer.from(arr);
    const dataUrl = sanitizePhotoDataUrl(`data:image/jpeg;base64,${buf.toString("base64")}`);
    if (dataUrl) return { dataUrl, source: url };
  } catch {
    /* fallback below */
  } finally {
    clearTimeout(timer);
  }
  const fallback = await generateSharpAvatarFallback(fullName, idx);
  return { dataUrl: fallback, source: "sharp-fallback" };
}

async function main() {
  const cleanOnly = process.argv.includes("--clean");
  const mongoUri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017";
  const dbName = process.env.MONGODB_DB || "healthos";

  const client = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 8000 });
  try {
    await client.connect();
    const db = client.db(dbName);
    const doctors = db.collection("doctors");

    if (cleanOnly) {
      const del = await doctors.deleteMany({
        userId: { $in: TEST_DOCTORS.map((d) => d.userId) },
      });
      console.log(`Removed ${del.deletedCount} seeded test doctors from "${dbName}".`);
      return;
    }

    const randomIds = pickRandomIds(TEST_DOCTORS.length, 95);
    const now = new Date();
    const summary = [];

    for (let i = 0; i < TEST_DOCTORS.length; i++) {
      const d = TEST_DOCTORS[i];
      const { dataUrl, source } = await fetchRandomPortrait(
        d.gender,
        randomIds[i],
        d.fullName,
        i
      );

      await doctors.updateOne(
        { userId: d.userId },
        {
          $set: {
            fullName: d.fullName,
            specialty: d.specialty,
            qualifications: d.qualifications,
            licenseNumber: d.licenseNumber,
            experienceYears: d.experienceYears,
            bio: d.bio,
            languages: d.languages,
            consultationModes: d.consultationModes,
            feeBdt: d.feeBdt,
            chamberName: d.chamberName,
            chamberAddress: d.chamberAddress,
            area: d.area,
            phone: d.phone,
            lat: d.lat,
            lng: d.lng,
            location: { type: "Point", coordinates: [d.lng, d.lat] },
            slotDurationMin: d.slotDurationMin,
            weeklySchedule: FULL_WEEK_MORNING_EVENING,
            photoDataUrl: dataUrl,
            customPhoto: true,
            verificationStatus: "registered",
            acceptingBookings: true,
            active: true,
            isSeedData: true,
            updatedAt: now,
          },
          $setOnInsert: {
            userId: d.userId,
            createdAt: now,
          },
        },
        { upsert: true }
      );

      summary.push({
        name: d.fullName,
        specialty: d.specialty,
        area: d.area,
        photoBytes: dataUrl.length,
        source: source === "sharp-fallback" ? "sharp-fallback" : `randomuser#${randomIds[i]}`,
      });
    }

    const totalDoctors = await doctors.countDocuments({ active: { $ne: false } });
    console.table(summary);
    console.log(
      `Seeded ${summary.length} test doctor profiles into "${dbName}". Active doctors in DB: ${totalDoctors}`
    );
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error("Failed to seed test doctors:", err?.message || err);
  process.exit(1);
});
