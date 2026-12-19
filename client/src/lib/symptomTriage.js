// Pure deterministic bilingual (EN / বাংলা / Banglish) symptom-to-doctor & red-flag engine.
// Safe for client components, server route handlers, and Node unit tests.
import { DOCTOR_SPECIALTIES } from "./doctorSpecialties.js";

export const VALID_DOCTOR_SPECIALTIES = new Set(DOCTOR_SPECIALTIES);

export const URGENCY_META = {
  emergency: {
    labelEn: "Emergency — Seek Care Now",
    labelBn: "জরুরি অবস্থা — এখনই চিকিৎসা নিন",
    tone: "rose",
    rank: 3,
  },
  urgent_today: {
    labelEn: "See a Doctor Today",
    labelBn: "আজই ডাক্তার দেখান",
    tone: "amber",
    rank: 2,
  },
  soon: {
    labelEn: "Book Soon (1–3 Days)",
    labelBn: "শীঘ্রই দেখান (১–৩ দিন)",
    tone: "blue",
    rank: 1,
  },
  routine: {
    labelEn: "Routine / General Consult",
    labelBn: "সাধারণ পরামর্শ",
    tone: "emerald",
    rank: 0,
  },
};

export const QUICK_SYMPTOM_CHIPS = [
  { id: "fever_dengue", labelEn: "Fever / Dengue", labelBn: "জ্বর / ডেঙ্গু", promptText: "Fever and body ache" },
  { id: "chest_pain", labelEn: "Chest Pain", labelBn: "বুকে ব্যথা", promptText: "Chest pain or tightness" },
  { id: "breathing", labelEn: "Cough / Breathing", labelBn: "কাশি / শ্বাসকষ্ট", promptText: "Cough and breathing difficulty" },
  { id: "stomach", labelEn: "Stomach / Acidity", labelBn: "পেট ব্যথা / গ্যাস্ট্রিক", promptText: "Stomach pain and acidity" },
  { id: "headache", labelEn: "Headache / Dizziness", labelBn: "মাথাব্যথা / মাথা ঘোরা", promptText: "Headache and dizziness" },
  { id: "skin", labelEn: "Skin Rash / Itching", labelBn: "ত্বকের র‍্যাশ / চুলকানি", promptText: "Skin rash and itching" },
  { id: "joints", labelEn: "Bone / Joint / Back", labelBn: "হাড় / গিঁট / কোমর ব্যথা", promptText: "Joint or lower back pain" },
  { id: "eye", labelEn: "Eye Problem", labelBn: "চোখের সমস্যা", promptText: "Red or painful eye" },
  { id: "ent", labelEn: "Ear / Nose / Throat", labelBn: "কান / নাক / গলা", promptText: "Sore throat, ear pain, or blocked nose" },
  { id: "dental", labelEn: "Tooth / Gum Pain", labelBn: "দাঁত / মাড়ির ব্যথা", promptText: "Toothache or swollen gums" },
  { id: "child", labelEn: "Child Illness", labelBn: "শিশুর অসুস্থতা", promptText: "Child has fever or illness" },
  { id: "diabetes", labelEn: "Diabetes / Thyroid", labelBn: "ডায়াবেটিস / থাইরয়েড", promptText: "High blood sugar or thyroid symptoms" },
  { id: "mental", labelEn: "Anxiety / Sleep", labelBn: "দুশ্চিন্তা / ঘুমের সমস্যা", promptText: "Stress, anxiety, or trouble sleeping" },
  { id: "womens", labelEn: "Period / Pregnancy", labelBn: "পিরিয়ড / গর্ভাবস্থা", promptText: "Period pain or pregnancy concern" },
];

const RED_FLAG_PATTERNS = [
  {
    id: "cardiac_emergency",
    pattern: /(crushing\s+chest|chest\s+pain.*(arm|jaw|sweat|breath|shortness)|heart\s*attack|cardiac\s*arrest|হার্ট\s*অ্যাটাক|বুকে\s*তীব্র\s*ব্যথা|বুকে\s*চাপ.*ঘাম|buk\s*e\s*betha.*(gham|shash|hat))/i,
    labelEn: "Possible cardiac emergency (chest pain with warning signs)",
    labelBn: "সম্ভাব্য হৃদরোগজনিত জরুরি অবস্থা (বুকে ব্যথার সাথে ঝুঁকিপূর্ণ লক্ষণ)",
    firstAidId: "cpr",
    specialty: "Cardiologist",
  },
  {
    id: "chest_severe",
    pattern: /(chest\s*pain|chest\s*tightness|chest\s*pressure|বুকে\s*ব্যথা|buk\s*e?\s*betha|buke\s*betha)/i,
    requiresSevere: true,
    labelEn: "Severe chest pain or pressure — rule out heart emergency immediately",
    labelBn: "তীব্র বুকে ব্যথা বা চাপ — অবিলম্বে জরুরি হৃদরোগ পরীক্ষা প্রয়োজন",
    firstAidId: "cpr",
    specialty: "Cardiologist",
  },
  {
    id: "airway_emergency",
    pattern: /(can'?t\s*breathe|cannot\s*breathe|severe\s*shortness\s*of\s*breath|gasping|choking|turning\s*blue|শ্বাস\s*নিতে\s*পারছ[িে]\s*না|গলায়\s*আটকে|তীব্র\s*শ্বাসকষ্ট|shash\s*nite\s*parchi\s*na)/i,
    labelEn: "Severe breathing difficulty or blocked airway",
    labelBn: "তীব্র শ্বাসকষ্ট বা শ্বাসনালী আটকে যাওয়ার আশঙ্কা",
    firstAidId: "choking",
    specialty: "Pulmonologist",
  },
  {
    id: "stroke_fast",
    pattern: /(stroke|face\s*droop|arm\s*weakness|slurred\s*speech|one\s*side\s*(weak|numb|paraly)|স্ট্রোক|মুখ\s*বেঁকে|এক\s*পাশ\s*অবশ|কথা\s*জড়িয়ে)/i,
    labelEn: "Possible stroke warning signs (F.A.S.T.)",
    labelBn: "সম্ভাব্য স্ট্রোকের লক্ষণ (মুখ বেঁকে যাওয়া / হাত-পা অবশ / কথা জড়িয়ে যাওয়া)",
    firstAidId: "stroke",
    specialty: "Neurologist",
  },
  {
    id: "seizure_unconscious",
    pattern: /(unconscious|not\s*waking|seizure|convulsion|fits\b|passed\s*out|fainted|অজ্ঞান|খিঁচুনি|হুঁশ\s*নেই|oggan|khichuni)/i,
    labelEn: "Unconsciousness, fainting, or active seizure",
    labelBn: "অজ্ঞান হয়ে যাওয়া বা খিঁচুনি",
    firstAidId: "seizure",
    specialty: "Neurologist",
  },
  {
    id: "severe_bleeding",
    pattern: /(heavy\s*bleeding|uncontrolled\s*bleeding|vomiting\s*blood|coughing\s*blood|blood\s*in\s*vomit|অতিরিক্ত\s*রক্তপাত|রক্ত\s*বমি|কাশি.*রক্ত|rokto\s*bomi)/i,
    labelEn: "Severe or internal bleeding warning sign",
    labelBn: "অতিরিক্ত বা অভ্যন্তরীণ রক্তপাতের সতর্কতা লক্ষণ",
    firstAidId: "bleeding",
    specialty: "General Physician",
  },
  {
    id: "snakebite",
    pattern: /(snake\s*bite|snakebite|সাপে\s*কাট|সাপে\s*কামড়|sape\s*kamor|sape\s*kat)/i,
    labelEn: "Snakebite requires immediate hospital anti-venom care",
    labelBn: "সাপের কামড়ে তৎক্ষণাৎ হাসপাতালে অ্যান্টি-ভেনম চিকিৎসা প্রয়োজন",
    firstAidId: "snakebite",
    specialty: "General Physician",
  },
  {
    id: "anaphylaxis",
    pattern: /(anaphylaxis|throat\s*swelling|lip\s*swelling|tongue\s*swelling|severe\s*allergic|গলা\s*ফুলে|জিহ্বা\s*ফুলে|ঠোঁট\s*ফুলে.*শ্বাস)/i,
    labelEn: "Severe allergic reaction (anaphylaxis risk)",
    labelBn: "তীব্র অ্যালার্জিক প্রতিক্রিয়া (অ্যানাফাইল্যাক্সিসের ঝুঁকি)",
    firstAidId: "anaphylaxis",
    specialty: "General Physician",
  },
  {
    id: "poisoning",
    pattern: /(poison|overdose|swallowed\s*chemical|acid\s*burn|বিষ\s*খেয়ে|বিষক্রিয়া|ওভারডোজ|bish\s*kheye)/i,
    labelEn: "Possible poisoning or medication overdose",
    labelBn: "সম্ভাব্য বিষক্রিয়া বা ওষুধের ওভারডোজ",
    firstAidId: "cpr",
    specialty: "General Physician",
  },
  {
    id: "pregnancy_bleeding",
    pattern: /(pregnan\w*.*bleed|bleed\w*.*pregnan|গর্ভাবস্থায়\s*রক্তপাত|প্রেগন্যান্ট.*রক্ত)/i,
    labelEn: "Bleeding during pregnancy needs urgent OB/GYN care",
    labelBn: "গর্ভাবস্থায় রক্তপাত — অবিলম্বে গাইনি/জরুরি বিভাগে দেখান",
    firstAidId: "bleeding",
    specialty: "Gynecologist",
  },
  {
    id: "dengue_warning",
    pattern: /(dengue|ডেঙ্গু).*(bleed|platelet|severe\s*stomach|vomit|রক্ত|প্লাটিলেট|অতিরিক্ত\s*বমি)/i,
    labelEn: "Dengue warning sign (bleeding, low platelets, or persistent vomiting)",
    labelBn: "ডেঙ্গুর ঝুঁকিপূর্ণ লক্ষণ (রক্তপাত, কম প্লাটিলেট বা ক্রমাগত বমি)",
    firstAidId: "dengue",
    specialty: "General Physician",
  },
];

const SPECIALTY_RULES = [
  {
    specialty: "Cardiologist",
    chips: ["chest_pain"],
    patterns: [
      /\b(chest|heart|cardiac|palpitation|racing\s*heart|high\s*bp|blood\s*pressure|hypertension|bp\s*high|angina)\b/i,
      /\b(buk\s*e?\s*betha|buke\s*betha|buk\s*dhorfor|heart\s*problem)\b/i,
      /(বুকে\s*ব্যথা|বুক\s*ধড়ফড়|হৃদরোগ|উচ্চ\s*রক্তচাপ|প্রেসার\s*বেড়ে|হার্ট)/i,
    ],
    whyEn: "Heart-related symptoms like chest discomfort, palpitations, or uncontrolled blood pressure are best evaluated by a Cardiologist.",
    whyBn: "বুকে ব্যথা, বুক ধড়ফড় বা অনিয়ন্ত্রিত রক্তচাপের মতো হৃদরোগজনিত লক্ষণের জন্য কার্ডিওলজিস্ট দেখানো সবচেয়ে নিরাপদ।",
    prep: ["Bring any recent ECG, Echo, or blood pressure log.", "List your current blood pressure or blood-thinner medicines."],
    questions: ["Could this symptom be related to my heart or blood pressure?", "Do I need an ECG, Echo, or lipid test right now?"],
  },
  {
    specialty: "Pulmonologist",
    chips: ["breathing"],
    patterns: [
      /\b(cough|wheez\w*|asthma|shortness\s*of\s*breath|breathless|breathing|chest\s*congestion|pneumonia|tb|tuberculosis|sputum|phlegm|copd)\b/i,
      /\b(shashkoshto|shash\s*koshto|kashi|hapani|buk\s*e\s*kof)\b/i,
      /(কাশি|শ্বাসকষ্ট|হাঁপানি|বুকে\s*কফ|ফুসফুস|যক্ষ্মা|নিউমোনিয়া)/i,
    ],
    whyEn: "Persistent cough, wheezing, asthma flares, or breathing difficulty fall under lung and airway care (Pulmonologist).",
    whyBn: "দীর্ঘস্থায়ী কাশি, হাঁপানি বা শ্বাসকষ্টের জন্য বক্ষব্যাধি বিশেষজ্ঞ (পালমোনোলজিস্ট) দেখানো উচিত।",
    prep: ["Note how long the cough has lasted and whether there is fever or sputum.", "Bring any inhaler you currently use."],
    questions: ["Do I need a chest X-ray or spirometry test?", "How should I adjust my inhaler or breathing medication safely?"],
  },
  {
    specialty: "Gastroenterologist",
    chips: ["stomach"],
    patterns: [
      /\b(stomach|abdomen|abdominal|gastric|acidity|acid\s*reflux|heartburn|ulcer|diarrh\w*|loose\s*motion|constipat\w*|vomit\w*|nausea|bloat\w*|liver|jaundice|ibs|piles|stool|indigestion)\b/i,
      /\b(pet\s*betha|pet\s*kharap|gas|gastric|bomi|paykhana|jondis|amashoy)\b/i,
      /(পেট\s*ব্যথা|পেট\s*খারাপ|গ্যাস্ট্রিক|অ্যাসিডিটি|বমি|ডায়রিয়া|কোষ্ঠকাঠিন্য|জন্ডিস|লিভার|হজম)/i,
    ],
    whyEn: "Digestive, liver, acidity, or persistent abdominal symptoms are best assessed by a Gastroenterologist.",
    whyBn: "পেট ব্যথা, গ্যাস্ট্রিক, জন্ডিস, বমি বা হজমের সমস্যার জন্য গ্যাস্ট্রোএন্টারোলজিস্ট দেখানো উপযুক্ত।",
    prep: ["Track when the pain happens (before or after meals) and any trigger foods.", "Note stool color changes, fever, or weight loss."],
    questions: ["Could this be gastritis, an ulcer, or an infection?", "Do I need an abdominal ultrasound or stool/liver test?"],
  },
  {
    specialty: "Neurologist",
    chips: ["headache"],
    patterns: [
      /\b(migraine|headache|dizz\w*|vertigo|numbness|tingling|tremor|memory|seizure|epilepsy|paralysis|stroke|nerve|sciatica|convulsion)\b/i,
      /\b(matha\s*betha|matha\s*ghora|obosh|jhinjhin|khichuni)\b/i,
      /(মাথাব্যথা|মাথা\s*ব্যথা|মাথা\s*ঘোরা|মাইগ্রেন|অবশ|ঝিনঝিন|খিঁচুনি|স্নায়ু|স্ট্রোক)/i,
    ],
    whyEn: "Recurring headaches, migraines, vertigo, numbness, tingling, or nerve symptoms point to a Neurologist.",
    whyBn: "বারবার মাথাব্যথা, মাইগ্রেন, মাথা ঘোরা, হাত-পা অবশ হওয়া বা স্নায়ুজনিত সমস্যায় নিউরোলজিস্ট দেখান।",
    prep: ["Write down when episodes start, how long they last, and any triggers.", "Bring prior CT/MRI scans if you have them."],
    questions: ["What warning signs mean I need an urgent brain scan?", "Are my headaches likely migraine, tension, or blood-pressure related?"],
  },
  {
    specialty: "Dermatologist",
    chips: ["skin"],
    patterns: [
      /\b(skin|rash|itch\w*|eczema|acne|pimple|fungal|ringworm|hives|psoriasis|hair\s*fall|dandruff|boil|allergy\s*rash|spot|nail|scabies)\b/i,
      /\b(chulkani|daad|dadh|ghao|brono|chul\s*pora|rash)\b/i,
      /(চুলকানি|র‍্যাশ|ত্বক|চর্ম|দাদ|একজিমা|ব্রণ|চুল\s*পড়া|অ্যালার্জি|ফুসকুড়ি)/i,
    ],
    whyEn: "Rashes, itching, fungal infections, acne, eczema, or hair/nail issues are treated by a Dermatologist.",
    whyBn: "ত্বকের র‍্যাশ, চুলকানি, দাদ, একজিমা, ব্রণ বা চুল পড়ার সমস্যার জন্য চর্মরোগ বিশেষজ্ঞ (ডার্মাটোলজিস্ট) দেখান।",
    prep: ["Avoid applying steroid creams right before the visit so the doctor sees the true rash.", "Take a clear photo if the rash comes and goes."],
    questions: ["Is this fungal, allergic, or inflammatory?", "How long should I continue the prescribed cream or medicine?"],
  },
  {
    specialty: "Orthopedic",
    chips: ["joints"],
    patterns: [
      /\b(bone|fracture|joint|knee|shoulder|ankle|wrist|sprain|back\s*pain|lower\s*back|neck\s*pain|spine|disc|arthritis|swollen\s*joint|sports\s*injury|muscle\s*tear|fall\s*injury)\b/i,
      /\b(har\s*betha|hantu\s*betha|komor\s*betha|ghar\s*betha|mochka)\b/i,
      /(হাড়|গিঁট|হাঁটু\s*ব্যথা|কোমর\s*ব্যথা|ঘাড়\s*ব্যথা|মচকে|ফ্র্যাকচার|বাত)/i,
    ],
    whyEn: "Bone injuries, sprains, joint swelling, arthritis, or chronic back/neck pain fit an Orthopedic specialist.",
    whyBn: "হাড়, গিঁট, হাঁটু, কোমর ব্যথা বা মচকে যাওয়ার সমস্যায় অর্থোপেডিক বিশেষজ্ঞ দেখানো ভালো।",
    prep: ["Bring any previous X-ray or MRI films.", "Note whether pain started after a fall, heavy lifting, or gradually."],
    questions: ["Do I need an X-ray or physiotherapy?", "Which movements or weights should I avoid while healing?"],
  },
  {
    specialty: "Ophthalmologist",
    chips: ["eye"],
    patterns: [
      /\b(eye|eyes|vision|blur\w*|red\s*eye|eye\s*pain|cataract|glaucoma|conjunctivitis|pink\s*eye|itchy\s*eye|watery\s*eye|glasses|double\s*vision)\b/i,
      /\b(chokh|chokh\s*lal|chokh\s*betha|jhapsa)\b/i,
      /(চোখ|চোখ\s*লাল|চোখে\s*ব্যথা|ঝাপসা\s*দেখা|ছানি|দৃষ্টি)/i,
    ],
    whyEn: "Eye redness, pain, blurred vision, discharge, or vision changes should be checked by an Ophthalmologist.",
    whyBn: "চোখ লাল হওয়া, ব্যথা, পানি পড়া বা ঝাপসা দেখার জন্য চক্ষু বিশেষজ্ঞ (অপথালমোলজিস্ট) দেখান।",
    prep: ["Bring your current glasses prescription or eye drop bottles.", "Avoid wearing contact lenses if your eye is red or painful."],
    questions: ["Is this an infection, dryness, allergy, or eye pressure issue?", "Which eye drops are safe and for how many days?"],
  },
  {
    specialty: "ENT Specialist",
    chips: ["ent"],
    patterns: [
      /\b(ear|earache|hearing|nose|sinus|nasal|blocked\s*nose|tonsil|throat|sore\s*throat|hoarse|voice|snor\w*|tinnitus|nosebleed|vertigo\s*ear)\b/i,
      /\b(kan\s*betha|gola\s*betha|nak\s*bondho|sinus|tonsillitis)\b/i,
      /(কান\s*ব্যথা|গলা\s*ব্যথা|নাক\s*বন্ধ|সাইনাস|টনসিল|কানে\s*কম\s*শোনা)/i,
    ],
    whyEn: "Ear pain, hearing loss, sinus pressure, tonsillitis, or persistent sore throat are treated by an ENT Specialist.",
    whyBn: "কান ব্যথা, সাইনাস, নাক বন্ধ, টনসিল বা গলা ব্যথার জন্য নাক-কান-গলা (ENT) বিশেষজ্ঞ দেখান।",
    prep: ["Avoid putting cotton swabs or unprescribed oil into a painful ear.", "Note any fever, discharge, or difficulty swallowing."],
    questions: ["Is this bacterial or viral — do I really need antibiotics?", "Should I follow up if symptoms persist beyond 7 days?"],
  },
  {
    specialty: "Dentist",
    chips: ["dental"],
    patterns: [
      /\b(tooth|teeth|toothache|dental|gum|gums|cavity|wisdom\s*tooth|jaw\s*pain|bleeding\s*gum|mouth\s*ulcer|bad\s*breath|sensitive\s*teeth)\b/i,
      /\b(dat\s*betha|dath\s*betha|mari\s*fula|dat\s*poka)\b/i,
      /(দাঁত|দাঁতে\s*ব্যথা|মাড়ি|মাড়ি\s*ফোলা|দাঁতের\s*পোকা|মুখের\s*ঘা)/i,
    ],
    whyEn: "Toothaches, gum swelling/bleeding, cavities, or jaw pain should be examined directly by a Dentist.",
    whyBn: "দাঁত ব্যথা, মাড়ি ফোলা বা রক্ত পড়া এবং ক্যাভিটির জন্য ডেন্টিস্ট (দন্ত চিকিৎসক) দেখান।",
    prep: ["Note whether pain worsens with hot, cold, or sweet foods.", "Mention any blood thinners or drug allergies before dental work."],
    questions: ["Can this tooth be saved with a filling/root canal?", "Do I need a dental X-ray today?"],
  },
  {
    specialty: "Gynecologist",
    chips: ["womens"],
    patterns: [
      /\b(period|menstru\w*|pregnan\w*|pcod|pcos|ovary|uterus|vaginal|discharge|fertility|menopause|cramp|missed\s*period|breast\s*lump|pelvic)\b/i,
      /\b(mashik|period|pregnant|garbhabostha|shada\s*srab)\b/i,
      /(পিরিয়ড|মাসিক|গর্ভাবস্থা|গর্ভবতী|সাদাস্রাব|পিসিওএস|জরায়ু|স্তনে\s*চাকা)/i,
    ],
    whyEn: "Menstrual, pregnancy, hormonal (PCOS), pelvic, or women's reproductive health concerns fit a Gynecologist.",
    whyBn: "পিরিয়ডের সমস্যা, গর্ভাবস্থা, PCOS বা নারীস্বাস্থ্যজনিত সমস্যার জন্য গাইনি ও প্রসূতি বিশেষজ্ঞ দেখান।",
    prep: ["Note the date of your last menstrual period (LMP).", "Bring any recent pregnancy test or pelvic ultrasound report."],
    questions: ["What tests or scans should I complete next?", "Which warning signs require urgent evaluation?"],
  },
  {
    specialty: "Pediatrician",
    chips: ["child"],
    patterns: [
      /\b(baby|infant|toddler|newborn|child|kid|son|daughter|vaccin\w*|immuniz\w*|pediatric)\b/i,
      /\b(baccha|shishu|chhele|meye\s*jor)\b/i,
      /(শিশু|বাচ্চা|নবজাতক|টিকা)/i,
    ],
    whyEn: "Infants, children, and young teens should be seen by a Pediatrician who specializes in child dosing and development.",
    whyBn: "নবজাতক, শিশু ও কিশোরদের অসুস্থতা এবং সঠিক ওষুধের ডোজের জন্য শিশু বিশেষজ্ঞ (পেডিয়াট্রিশিয়ান) দেখানো জরুরি।",
    prep: ["Record the child's current weight and exact temperature readings.", "Bring the vaccination card and list any wet diapers/feeding changes."],
    questions: ["What is the exact weight-based dose for fever medicine?", "What dehydration or breathing signs mean we should go to ER?"],
  },
  {
    specialty: "Diabetologist",
    chips: ["diabetes"],
    patterns: [
      /\b(diabet\w*|blood\s*sugar|sugar\s*high|hba1c|insulin|glucose|fasting\s*sugar|hypoglyc\w*|frequent\s*urinat\w*)\b/i,
      /\b(sugar|diabetes|diabetics|insulin|proshrab\s*beshi)\b/i,
      /(ডায়াবেটিস|সুগার|ইনসুলিন|ব্লাড\s*সুগার|ঘন\s*ঘন\s*প্রস্রাব)/i,
    ],
    whyEn: "Blood sugar swings, diabetes management, HbA1c review, or insulin dosing are best managed by a Diabetologist.",
    whyBn: "রক্তে শর্করা ওঠানামা, ডায়াবেটিস নিয়ন্ত্রণ বা ইনসুলিন পরামর্শের জন্য ডায়াবেটোলজিস্ট দেখান।",
    prep: ["Bring your last 7 days of fasting/post-meal sugar logs and HbA1c.", "Carry your current diabetes tablets or insulin pen."],
    questions: ["Do my target sugar ranges or medicines need adjustment?", "How often should I check kidney, eye, and foot health?"],
  },
  {
    specialty: "Endocrinologist",
    chips: ["diabetes"],
    patterns: [
      /\b(thyroid|tsh|hormon\w*|goiter|adrenal|pituitary|unexplained\s*weight|weight\s*gain|weight\s*loss|osteoporosis|calcium\s*low)\b/i,
      /\b(thyroid|hormone|gola\s*fola)\b/i,
      /(থাইরয়েড|হরমোন|গলগণ্ড|হঠাৎ\s*ওজন)/i,
    ],
    whyEn: "Thyroid imbalances, hormonal symptoms, or metabolic concerns are evaluated by an Endocrinologist.",
    whyBn: "থাইরয়েড, হরমোনজনিত বা হঠাৎ ওজন পরিবর্তনের সমস্যায় এন্ডোক্রাইনোলজিস্ট দেখানো উচিত।",
    prep: ["Bring recent TSH/FT4, HbA1c, or hormone lab reports.", "Note energy level, sleep, and weight changes over recent months."],
    questions: ["Should I repeat thyroid or hormone tests after adjusting meds?", "Can diet or timing of my tablet affect absorption?"],
  },
  {
    specialty: "Psychiatrist",
    chips: ["mental"],
    patterns: [
      /\b(anxiety|depress\w*|panic|stress|insomnia|sleep\s*problem|can'?t\s*sleep|mood|trauma|ptsd|ocd|bipolar|mental\s*health|sad|hopeless|suicid\w*)\b/i,
      /\b(ghoom\s*hoy\s*na|mon\s*kharap|tension|chinta|oshanti|depression)\b/i,
      /(দুশ্চিন্তা|হতাশা|মানসিক|ঘুম\s*হয়\s*না|অনিদ্রা|প্যানিক|স্ট্রেস|মন\s*খারাপ)/i,
    ],
    whyEn: "Ongoing stress, panic attacks, depression, or sleep disruption can be supported confidentially by a Psychiatrist.",
    whyBn: "দীর্ঘস্থায়ী দুশ্চিন্তা, প্যানিক অ্যাটাক, হতাশা বা অনিদ্রার জন্য মনোরোগ বিশেষজ্ঞ (সাইকিয়াট্রিস্ট) সাহায্য করতে পারেন।",
    prep: ["Jot down how long sleep or mood changes have lasted.", "Mention any current medications, caffeine, or major stressors."],
    questions: ["Would therapy, lifestyle changes, or medication help most here?", "What side effects should I watch for if starting treatment?"],
  },
  {
    specialty: "General Physician",
    chips: ["fever_dengue"],
    patterns: [
      /\b(fever|dengue|typhoid|cold|flu|viral|body\s*ache|weakness|fatigue|chills|infection|general\s*check|malaise|sore\s*body|urine\s*burn|uti)\b/i,
      /\b(jor|jhor|dengue|shordi|kashi|durbol|shorir\s*betha|proshrab\s*e\s*jalapora)\b/i,
      /(জ্বর|ডেঙ্গু|টাইফয়েড|সর্দি|দুর্বলতা|শরীর\s*ব্যথা|সংক্রমণ|প্রস্রাবে\s*জ্বালাপোড়া)/i,
    ],
    whyEn: "A General Physician (Medicine specialist) is the best first stop for fevers, dengue evaluation, infections, and multi-symptom concerns.",
    whyBn: "জ্বর, ডেঙ্গু, সর্দি, সাধারণ সংক্রমণ বা একাধিক মিশ্র লক্ষণের জন্য প্রথমে মেডিসিন / জেনারেল ফিজিশিয়ান দেখান।",
    prep: ["Record temperature readings with times and any medicines already taken.", "Bring recent CBC, Dengue NS1, or urine test slips if available."],
    questions: ["Do I need blood tests like CBC or Dengue NS1 today?", "What warning signs mean I should go to the hospital right away?"],
  },
];

export function detectRedFlags(text = "", severity = "moderate") {
  const raw = String(text || "").trim();
  if (!raw) return [];
  const hits = [];
  const seen = new Set();
  for (const rule of RED_FLAG_PATTERNS) {
    if (rule.requiresSevere && severity !== "severe") continue;
    if (rule.pattern.test(raw) && !seen.has(rule.id)) {
      seen.add(rule.id);
      hits.push({
        id: rule.id,
        labelEn: rule.labelEn,
        labelBn: rule.labelBn,
        firstAidId: rule.firstAidId,
        specialty: rule.specialty,
      });
    }
  }
  return hits;
}

/**
 * Compute deterministic specialty recommendations, urgency tier, red flags,
 * and visit preparation guidance offline with zero API dependency.
 */
export function evaluateSymptomTriage({
  symptoms = "",
  selectedChips = [],
  duration = "today",
  severity = "moderate",
  age = null,
  gender = "",
  conditions = "",
} = {}) {
  const chipIds = Array.isArray(selectedChips) ? selectedChips.filter(Boolean) : [];
  const chipText = chipIds
    .map((id) => QUICK_SYMPTOM_CHIPS.find((c) => c.id === id)?.promptText || id)
    .join(". ");
  const combinedText = [String(symptoms || "").trim(), chipText].filter(Boolean).join(". ");
  const redFlagHits = detectRedFlags(combinedText, severity);

  const scores = new Map();
  for (const rule of SPECIALTY_RULES) {
    let score = 0;
    for (const c of rule.chips) {
      if (chipIds.includes(c)) score += 3;
    }
    for (const re of rule.patterns) {
      if (re.test(combinedText)) score += 2;
    }
    if (score > 0) scores.set(rule.specialty, score);
  }

  for (const rf of redFlagHits) {
    scores.set(rf.specialty, (scores.get(rf.specialty) || 0) + 4);
  }

  const numericAge = typeof age === "number" && Number.isFinite(age) ? age : null;
  const isChild = numericAge !== null && numericAge >= 0 && numericAge < 14;
  if (isChild) {
    scores.set("Pediatrician", (scores.get("Pediatrician") || 0) + 3);
  }

  const condText = Array.isArray(conditions) ? conditions.join(" ") : String(conditions || "");
  if (/(diabet|sugar)/i.test(condText) && /(sugar|numb|foot|wound|thirst|urin)/i.test(combinedText)) {
    scores.set("Diabetologist", (scores.get("Diabetologist") || 0) + 1);
  }

  const ranked = [...scores.entries()]
    .filter(([spec]) => VALID_DOCTOR_SPECIALTIES.has(spec))
    .sort((a, b) => b[1] - a[1]);

  let primarySpecialty = ranked[0]?.[0] || (isChild ? "Pediatrician" : "General Physician");
  const secondarySpecialties = ranked
    .map(([spec]) => spec)
    .filter((spec) => spec !== primarySpecialty)
    .slice(0, 2);

  if (secondarySpecialties.length === 0) {
    secondarySpecialties.push(
      primarySpecialty === "General Physician" ? "Cardiologist" : "General Physician"
    );
  }

  // Ensure Pediatrician appears clearly for children if a narrow specialist led.
  if (isChild && primarySpecialty !== "Pediatrician" && !secondarySpecialties.includes("Pediatrician")) {
    secondarySpecialties.unshift("Pediatrician");
    secondarySpecialties.length = Math.min(secondarySpecialties.length, 2);
  }

  // Urgency evaluation (deterministic floor)
  let urgency = "routine";
  if (redFlagHits.length > 0) {
    urgency = "emergency";
  } else if (
    severity === "severe" ||
    /(dengue|ডেঙ্গু|high\s*fever|তীব্র\s*জ্বর|chest\s*pain|বুকে\s*ব্যথা|breathing|শ্বাসকষ্ট)/i.test(
      combinedText
    )
  ) {
    urgency = "urgent_today";
  } else if (duration === "week_plus" || duration === "chronic" || severity === "moderate") {
    urgency = "soon";
  }

  const rule =
    SPECIALTY_RULES.find((r) => r.specialty === primarySpecialty) ||
    SPECIALTY_RULES.find((r) => r.specialty === "General Physician");

  const meta = URGENCY_META[urgency] || URGENCY_META.routine;
  const ageTag = numericAge !== null ? ` (age ${numericAge})` : "";
  const genderTag = gender ? ` · ${gender}` : "";

  const summaryEn =
    urgency === "emergency"
      ? `Potential emergency signs detected${ageTag}. Call 999 or head to the nearest emergency hospital immediately, and follow up with a ${primarySpecialty}.`
      : `Based on your symptoms${ageTag}${genderTag}, a ${primarySpecialty} is the best starting specialist (${meta.labelEn}).`;
  const summaryBn =
    urgency === "emergency"
      ? `সম্ভাব্য জরুরি লক্ষণ শনাক্ত হয়েছে। দেরি না করে ৯৯৯-এ কল করুন অথবা নিকটস্থ হাসপাতালের জরুরি বিভাগে যান (সংশ্লিষ্ট বিশেষজ্ঞ: ${primarySpecialty})।`
      : `আপনার বর্ণিত লক্ষণ অনুযায়ী ${primarySpecialty} দেখানো সবচেয়ে উপযুক্ত (${meta.labelBn})।`;

  return {
    urgency,
    primarySpecialty,
    secondarySpecialties,
    redFlags: redFlagHits.map((r) => r.labelEn),
    redFlagsBn: redFlagHits.map((r) => r.labelBn),
    matchedFirstAidId: redFlagHits[0]?.firstAidId || null,
    summaryEn,
    summaryBn,
    whySpecialtyEn: rule.whyEn,
    whySpecialtyBn: rule.whyBn,
    preparationTips: rule.prep,
    doctorQuestions: rule.questions,
    disclaimer:
      "Triage guidance only — not a medical diagnosis. In life-threatening emergencies, always call 999 or visit the nearest hospital ER.",
    source: "rules",
  };
}
