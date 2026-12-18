// Offline-ready bilingual (EN / বাংলা) First-Aid & Emergency Playbooks.
// Statically bundled so zero network connection is required in crisis situations.

export const FIRST_AID_PLAYBOOKS = [
  {
    id: "cpr",
    severity: "critical",
    category: "Cardiac",
    code: "CPR",
    hasCprMetronome: true,
    en: {
      title: "Cardiac Arrest — Adult CPR",
      summary: "Unresponsive person who is not breathing or only gasping.",
      whenToCall999: "Call 999 / local emergency immediately and put phone on speaker before starting compressions.",
      steps: [
        "Check safety, tap shoulders firmly, and shout 'Are you okay?'",
        "Look for normal breathing for no more than 10 seconds. Gasping is NOT normal breathing.",
        "Place the heel of one hand on the center of the chest (lower half of breastbone) and interlock your other hand on top.",
        "Push hard and fast at 100–120 compressions per minute, 5–6 cm deep, letting the chest fully recoil between pushes.",
        "If trained, give 2 rescue breaths after every 30 compressions. Otherwise perform continuous Hands-Only CPR.",
        "Use an AED as soon as one arrives and follow voice prompts without stopping CPR unnecessarily.",
      ],
      dos: [
        "Keep arms straight and push using your body weight.",
        "Swap rescuers every 2 minutes if someone else is available.",
      ],
      donts: [
        "Do NOT stop compressions to check pulse repeatedly.",
        "Do NOT leave the person to search for help if a phone is nearby.",
      ],
    },
    bn: {
      title: "কার্ডিয়াক অ্যারেস্ট — প্রাপ্তবয়স্ক সিপিআর (CPR)",
      summary: "অচেতন ব্যক্তি যিনি শ্বাস নিচ্ছেন না বা শুধু হাঁপাচ্ছেন।",
      whenToCall999: "তৎক্ষণাৎ ৯৯৯-এ কল করে স্পিকার অন করুন এবং সিপিআর শুরু করুন।",
      steps: [
        "চারপাশ নিরাপদ কিনা দেখুন, কাঁধে চাপ দিয়ে জোরে ডাকুন।",
        "সর্বোচ্চ ১০ সেকেন্ড শ্বাস-প্রশ্বাস পরীক্ষা করুন। হঠাৎ হাঁপানো স্বাভাবিক শ্বাস নয়।",
        "বুকের ঠিক মাঝখানে এক হাতের তালু রেখে অন্য হাত দিয়ে আঙুল লক করুন।",
        "প্রতি মিনিটে ১০০–১২০ বার গতিতে ৫–৬ সেমি গভীরে চাপ দিন এবং প্রতিবার বুক পুরোপুরি উপরে উঠতে দিন।",
        "প্রশিক্ষণ থাকলে প্রতি ৩০ চাপে ২ বার শ্বাস দিন; নাহলে বিরতিহীন শুধু বুকে চাপ দিন।",
        "AED যন্ত্র থাকলে চালু করে নির্দেশনা অনুসরণ করুন।",
      ],
      dos: [
        "হাত সোজা রেখে শরীরের ওজন দিয়ে চাপ দিন।",
        "পাশে কেউ থাকলে প্রতি ২ মিনিট পরপর পালা বদল করুন।",
      ],
      donts: [
        "বারবার নাড়ি দেখতে চাপ থামাবেন না।",
        "অচেতন ব্যক্তির মুখে পানি বা খাবার দেবেন না।",
      ],
    },
  },
  {
    id: "choking",
    severity: "critical",
    category: "Airway",
    code: "AIR",
    en: {
      title: "Choking (Adult & Child)",
      summary: "Sudden inability to speak, cough, or breathe; clutching the throat.",
      whenToCall999: "Call 999 immediately if the airway does not clear within 1 minute or the person collapses.",
      steps: [
        "If they can cough forcefully, encourage them to keep coughing without hitting their back.",
        "If they cannot speak or cough, stand behind them, lean them forward, and give 5 firm back blows between the shoulder blades.",
        "If still blocked, wrap arms around their waist, make a fist just above the navel, and give 5 upward abdominal thrusts (Heimlich).",
        "Alternate 5 back blows and 5 abdominal thrusts until the object clears.",
        "If they become unconscious, lower them gently to the floor and start CPR immediately.",
      ],
      dos: [
        "For infants under 1 year, alternate 5 back slaps and 5 chest thrusts with two fingers—never abdominal thrusts.",
      ],
      donts: [
        "Do NOT blindly sweep fingers inside the throat—it can push the object deeper.",
        "Do NOT give water to wash down a blocked airway.",
      ],
    },
    bn: {
      title: "গলায় কিছু আটকে যাওয়া (Choking)",
      summary: "হঠাৎ কথা বলতে, কাশতে বা শ্বাস নিতে না পারা।",
      whenToCall999: "১ মিনিটের মধ্যে না খুললে বা ব্যক্তি অচেতন হলে তৎক্ষণাৎ ৯৯৯-এ কল করুন।",
      steps: [
        "ব্যক্তি জোরে কাশতে পারলে কাশতে উৎসাহ দিন।",
        "কথা বা কাশি বন্ধ হলে সামনে ঝুঁকিয়ে দুই কাঁধের মাঝখানে ৫ বার জোরে চাপড় দিন।",
        "কাজ না হলে পেছন থেকে পেটের নাভির ঠিক উপরে মুষ্টিবদ্ধ হাত রেখে উপরের দিকে ৫ বার চাপ দিন।",
        "বস্তুটি বের না হওয়া পর্যন্ত ৫ বার পিঠে চাপড় ও ৫ বার পেটে চাপ পালাক্রমে দিন।",
        "অচেতন হয়ে গেলে মেঝেতে শুইয়ে সিপিআর শুরু করুন।",
      ],
      dos: [
        "১ বছরের কম শিশুর ক্ষেত্রে পেটে চাপ দেবেন না; বুকে দুই আঙুলে ৫ বার চাপ দিন।",
      ],
      donts: [
        "না দেখে গলার ভেতর আঙুল ঢোকাবেন না, এতে বস্তু আরও গভীরে যেতে পারে।",
        "এ অবস্থায় পানি খাওয়ানোর চেষ্টা করবেন না।",
      ],
    },
  },
  {
    id: "stroke",
    severity: "critical",
    category: "Neurological",
    code: "FAST",
    en: {
      title: "Stroke — F.A.S.T. Check",
      summary: "Sudden facial droop, arm weakness, slurred speech, or sudden confusion.",
      whenToCall999: "Every minute counts. Call 999 or rush to a stroke-ready hospital immediately and note exact symptom onset time.",
      steps: [
        "F (Face): Ask the person to smile — check if one side droops.",
        "A (Arms): Ask them to raise both arms — check if one arm drifts downward.",
        "S (Speech): Ask them to repeat a simple sentence — listen for slurred or strange speech.",
        "T (Time): Note the exact time symptoms started — clot-busting treatment depends on this window.",
        "Keep them lying slightly propped up on one side if nauseous, with tight collar loosened.",
      ],
      dos: [
        "Record exact onset time and current medications (especially blood thinners).",
      ],
      donts: [
        "Do NOT give aspirin, water, or food before a hospital scan rules out brain bleeding.",
        "Do NOT let the person 'sleep it off' or drive themselves.",
      ],
    },
    bn: {
      title: "স্ট্রোক — F.A.S.T. পরীক্ষা",
      summary: "হঠাৎ মুখ বেঁকে যাওয়া, হাত দুর্বল হওয়া বা কথা জড়িয়ে যাওয়া।",
      whenToCall999: "প্রতিটি মিনিট গুরুত্বপূর্ণ। তৎক্ষণাৎ ৯৯৯-এ কল করুন এবং লক্ষণ শুরুর সঠিক সময় লিখে রাখুন।",
      steps: [
        "F (মুখ): হাসতে বলুন — মুখের একপাশ ঝুলে পড়ছে কিনা দেখুন।",
        "A (হাত): দুই হাত উপরে তুলতে বলুন — একটি হাত নিচে নেমে যাচ্ছে কিনা দেখুন।",
        "S (কথা): একটি সহজ বাক্য বলতে বলুন — কথা জড়িয়ে যাচ্ছে কিনা শুনুন।",
        "T (সময়): উপসর্গ শুরুর ঠিক সময় লিখে রাখুন ও দ্রুত হাসপাতালে নিন।",
        "বমি ভাব থাকলে একপাশে কাত করে শুইয়ে রাখুন।",
      ],
      dos: [
        "রোগীর চলমান ওষুধের তালিকা (বিশেষ করে রক্ত পাতলা করার ওষুধ) সঙ্গে নিন।",
      ],
      donts: [
        "সিটি স্ক্যানের আগে অ্যাসপিরিন বা কোনো খাবার/পানি দেবেন না।",
        "ঘুমিয়ে ঠিক হয়ে যাবে ভেবে অপেক্ষা করবেন না।",
      ],
    },
  },
  {
    id: "bleeding",
    severity: "critical",
    category: "Trauma",
    code: "BLD",
    en: {
      title: "Severe Bleeding",
      summary: "Rapid or spurting blood loss from a deep cut or injury.",
      whenToCall999: "Call 999 if bleeding doesn't slow after 5 minutes of firm pressure, spurts bright red, or causes dizziness.",
      steps: [
        "Apply firm, continuous direct pressure on the wound using clean gauze or cloth.",
        "If blood soaks through, place another clean layer ON TOP without removing the first cloth.",
        "Keep the person lying flat and keep them warm to prevent shock.",
        "For life-threatening limb bleeding that won't stop with pressure, apply a commercial tourniquet 5–7 cm above the wound (never on a joint).",
      ],
      dos: [
        "Maintain steady pressure without peeking for at least 5–10 minutes.",
      ],
      donts: [
        "Do NOT remove embedded objects (glass/metal) — press around them.",
        "Do NOT apply turmeric, toothpaste, or dirt to open wounds.",
      ],
    },
    bn: {
      title: "তীব্র রক্তক্ষরণ (Severe Bleeding)",
      summary: "গভীর ক্ষত থেকে দ্রুত বা ফিনকি দিয়ে রক্ত পড়া।",
      whenToCall999: "৫ মিনিট চাপেও রক্ত না থামলে বা মাথা ঘুরলে তৎক্ষণাৎ ৯৯৯-এ কল করুন।",
      steps: [
        "পরিষ্কার গজ বা কাপড় দিয়ে ক্ষতের ওপর সরাসরি শক্ত করে চেপে ধরুন।",
        "রক্তে ভিজে গেলে প্রথম কাপড় না সরিয়ে তার ওপর আরেকটি পরিষ্কার কাপড় রাখুন।",
        "রোগীকে শুইয়ে রাখুন এবং শরীর গরম রাখুন।",
        "হাত-পায়ের প্রাণঘাতী রক্তপাত চাপে না থামলে ক্ষতের ৫–৭ সেমি উপরে ট্যুর্নিকেট বাঁধুন (জয়েন্টের ওপর নয়)।",
      ],
      dos: [
        "কমপক্ষে ৫–১০ মিনিট একটানা চাপ ধরে রাখুন।",
      ],
      donts: [
        "ক্ষতের ভেতর গেঁথে থাকা কাঁচ বা ধাতব বস্তু টেনে বের করবেন না।",
        "কাটা স্থানে হলুদ, মাজন বা মাটি লাগাবেন না।",
      ],
    },
  },
  {
    id: "burns",
    severity: "urgent",
    category: "Trauma",
    code: "BRN",
    en: {
      title: "Burns & Scalds",
      summary: "Thermal, hot liquid, steam, or chemical skin burns.",
      whenToCall999: "Call 999 for facial/airway burns, electrical burns, chemical burns, or burns larger than the person's palm.",
      steps: [
        "Remove from heat source and run cool (not ice-cold) tap water over the burn for 20 full minutes.",
        "Gently remove rings, watches, and non-sticking clothing before swelling begins.",
        "Cover loosely with clean cling film or a sterile non-fluffy dressing.",
        "Give standard oral pain relief if alert and keep the rest of the body warm.",
      ],
      dos: [
        "Cool with running water for a full 20 minutes — it still helps up to 3 hours after injury.",
      ],
      donts: [
        "NEVER apply toothpaste, ice, butter, oil, egg white, or raw turmeric.",
        "Do NOT pop blisters or peel off stuck fabric.",
      ],
    },
    bn: {
      title: "পোড়া ও গরম পানির ক্ষত (Burns)",
      summary: "আগুন, গরম পানি, তেল বা রাসায়নিক থেকে পোড়া।",
      whenToCall999: "মুখ, শ্বাসনালী, বিদ্যুৎ বা হাতের তালুর চেয়ে বড় অংশ পুড়লে ৯৯৯-এ কল করুন।",
      steps: [
        "পোড়া স্থানে টানা ২০ মিনিট স্বাভাবিক ঠান্ডা কলের পানি ঢালুন (বরফ নয়)।",
        "ফোলা শুরু হওয়ার আগে আংটি, ঘড়ি বা আলগা কাপড় খুলে ফেলুন।",
        "পরিষ্কার নন-স্টিক গজ বা পরিষ্কার প্লাস্টিক র‌্যাপ দিয়ে হালকা করে ঢেকে দিন।",
        "রোগী সচেতন থাকলে ব্যথানাশক দেওয়া যায়।",
      ],
      dos: [
        "পুরো ২০ মিনিট পরিষ্কার পানি ঢালাই সবচেয়ে কার্যকর প্রাথমিক চিকিৎসা।",
      ],
      donts: [
        "কখনোই টুথপেস্ট, বরফ, ডিমের সাদা অংশ, তেল বা মাখন লাগাবেন না।",
        "ফোসকা ফাটাবেন না বা চামড়ায় আটকে থাকা কাপড় টানবেন না।",
      ],
    },
  },
  {
    id: "dengue",
    severity: "urgent",
    category: "Infectious",
    code: "DNG",
    en: {
      title: "Dengue Warning Signs & Care",
      summary: "High fever, severe headache behind eyes, body ache, or rash.",
      whenToCall999: "Seek emergency care immediately for severe abdominal pain, persistent vomiting, mucosal bleeding, lethargy, or cold clammy skin.",
      steps: [
        "Use ONLY Paracetamol for fever/pain and keep hydrated with ORS, coconut water, and soups.",
        "Watch closely during days 3–7 when fever drops — this critical phase needs close monitoring.",
        "Track urine output (should urinate at least every 4–6 hours) and blood pressure if possible.",
        "Get a CBC + NS1/IgM test as advised by a physician.",
      ],
      dos: [
        "Prioritize oral rehydration (ORS) and rest.",
      ],
      donts: [
        "NEVER take NSAIDs like Ibuprofen, Diclofenac, Naproxen, or Aspirin — they increase bleeding risk.",
        "Do NOT ignore sudden drops in fever paired with weakness or belly pain.",
      ],
    },
    bn: {
      title: "ডেঙ্গু সতর্কতা ও পরিচর্যা",
      summary: "তীব্র জ্বর, চোখের পেছনে ব্যথা, শরীর ব্যথা বা র‌্যাশ।",
      whenToCall999: "তীব্র পেট ব্যথা, বারবার বমি, নাক/দাঁতের মাড়ি থেকে রক্তপাত, অতিরিক্ত দুর্বলতা বা হাত-পা ঠান্ডা হলে জরুরি বিভাগে নিন।",
      steps: [
        "জ্বরের জন্য শুধুমাত্র প্যারাসিটামল ব্যবহার করুন এবং প্রচুর ওরস্যালাইন, ডাবের পানি ও তরল পান করুন।",
        "জ্বর কমে যাওয়ার পর ৩য় থেকে ৭ম দিন পর্যন্ত সবচেয়ে সতর্ক থাকুন।",
        "নিয়মিত প্রস্রাব হচ্ছে কিনা (প্রতি ৪–৬ ঘণ্টায়) লক্ষ্য রাখুন।",
        "চিকিৎসকের পরামর্শে CBC ও NS1 পরীক্ষা করান।",
      ],
      dos: [
        "ওরস্যালাইন ও পর্যাপ্ত বিশ্রাম নিশ্চিত করুন।",
      ],
      donts: [
        "কখনোই আইবুপ্রোফেন, ডাইক্লোফেনাক, নেপ্রোক্সেন বা অ্যাসপিরিন খাবেন না — রক্তক্ষরণের ঝুঁকি বাড়ে।",
      ],
    },
  },
  {
    id: "heatstroke",
    severity: "critical",
    category: "Environmental",
    code: "HET",
    en: {
      title: "Heatstroke & Severe Dehydration",
      summary: "High body temperature, confusion, dizziness, or stopping sweating in heat.",
      whenToCall999: "Call 999 immediately if confused, fainting, seizing, or body temperature is above 40°C (104°F).",
      steps: [
        "Move immediately to shade or an air-conditioned space and remove excess outer clothing.",
        "Cool rapidly: wet skin thoroughly with cool water and fan continuously; place wet cloths or ice packs on neck, armpits, and groin.",
        "If fully alert and not vomiting, give small sips of ORS.",
      ],
      dos: [
        "Rapid active cooling (water mist + fan + neck/armpit/groin cold packs) saves lives.",
      ],
      donts: [
        "Do NOT give fluids to someone who is confused, drowsy, or vomiting.",
        "Do NOT give fever pills like paracetamol — they do not fix heatstroke.",
      ],
    },
    bn: {
      title: "হিটস্ট্রোক ও তীব্র পানিশূন্যতা",
      summary: "প্রচণ্ড গরমে শরীরের তাপমাত্রা বেড়ে যাওয়া, বিভ্রান্তি বা অজ্ঞান হওয়া।",
      whenToCall999: "অচেতন, প্রলাপ বা খিঁচুনি হলে তৎক্ষণাৎ ৯৯৯-এ কল করুন।",
      steps: [
        "দ্রুত ছায়ায় বা ঠান্ডা জায়গায় নিয়ে বাড়তি কাপড় আলগা করুন।",
        "গায়ে ঠান্ডা পানি ছিটিয়ে বাতাস করুন এবং ঘাড়, বগল ও কুঁচকিতে ভেজা কাপড় বা বরফ-প্যাক দিন।",
        "সম্পূর্ণ সচেতন থাকলে অল্প অল্প করে ওরস্যালাইন পান করান।",
      ],
      dos: [
        "দ্রুত শরীর ঠান্ডা করাই প্রধান চিকিৎসা।",
      ],
      donts: [
        "অর্ধচেতন বা বমি করা ব্যক্তিকে পানি খাওয়াবেন না।",
      ],
    },
  },
  {
    id: "seizure",
    severity: "urgent",
    category: "Neurological",
    code: "SEZ",
    en: {
      title: "Seizure / Convulsion Safety",
      summary: "Sudden shaking, stiffening, staring, or loss of awareness.",
      whenToCall999: "Call 999 if the seizure lasts over 5 minutes, repeats without recovery, happens in water, or it is their first seizure.",
      steps: [
        "Stay calm, start a timer, and clear hard or sharp objects away from the person.",
        "Cushion their head with a folded jacket or pillow and loosen neckwear.",
        "Turn them gently onto their side (recovery position) once jerking stops so saliva drains safely.",
        "Stay until they are fully alert and reoriented.",
      ],
      dos: [
        "Time the seizure and protect the head.",
      ],
      donts: [
        "NEVER put a spoon, finger, leather shoe, or anything into their mouth.",
        "Do NOT hold down or restrain their arms and legs.",
      ],
    },
    bn: {
      title: "খিঁচুনি (Seizure) নিরাপত্তা",
      summary: "হঠাৎ হাত-পা কাঁপা, শক্ত হয়ে যাওয়া বা জ্ঞান হারানো।",
      whenToCall999: "খিঁচুনি ৫ মিনিটের বেশি স্থায়ী হলে বা পরপর হলে তৎক্ষণাৎ ৯৯৯-এ কল করুন।",
      steps: [
        "শান্ত থাকুন, সময় গণনা শুরু করুন এবং আশপাশ থেকে শক্ত বা ধারালো জিনিস সরিয়ে দিন।",
        "মাথার নিচে নরম কাপড় বা বালিশ দিন এবং গলার কাপড় আলগা করুন।",
        "কাঁপুনি কমলে একপাশে কাত করে শুইয়ে দিন যাতে শ্বাসনালী পরিষ্কার থাকে।",
      ],
      dos: [
        "খিঁচুনির সময়কাল নোট করুন ও রোগীর সাথে থাকুন।",
      ],
      donts: [
        "কখনোই মুখে চামচ, আঙুল বা চামড়ার জুতা দেবেন না।",
        "হাত-পা জোর করে চেপে ধরবেন না।",
      ],
    },
  },
  {
    id: "snakebite",
    severity: "critical",
    category: "Envenomation",
    code: "SNK",
    en: {
      title: "Snakebite Emergency",
      summary: "Puncture marks, swelling, pain, drooping eyelids, or bleeding after a bite.",
      whenToCall999: "Call 999 immediately and transport to a hospital stocked with antivenom—do NOT wait for symptoms.",
      steps: [
        "Keep the person completely calm and still—movement spreads venom faster.",
        "Immobilize the bitten limb loosely with a splint below heart level and remove rings/bracelets before swelling.",
        "Keep note of the time of bite; take a photo of the snake ONLY from a safe distance.",
      ],
      dos: [
        "Rapid hospital transport for antivenom is the only definitive cure.",
      ],
      donts: [
        "NEVER cut the wound, suck out venom, apply electric shocks, or go to traditional charmers (ojha).",
        "Do NOT tie tight rope/wire tourniquets that cut off blood flow.",
      ],
    },
    bn: {
      title: "সাপে কাটা জরুরি ব্যবস্থা",
      summary: "দংশনের দাগ, ফোলা, ব্যথা বা চোখের পাতা ভারী হয়ে আসা।",
      whenToCall999: "লক্ষণের অপেক্ষা না করে দ্রুত ৯৯৯-এ কল করুন ও অ্যান্টিভেনমযুক্ত হাসপাতালে নিন।",
      steps: [
        "আক্রান্ত ব্যক্তিকে সম্পূর্ণ শান্ত ও স্থির রাখুন — নড়াচড়ায় বিষ দ্রুত ছড়ায়।",
        "দংশিত হাত বা পা কাঠ/স্প্লিন্ট দিয়ে সোজা ও স্থির রাখুন এবং আংটি/চুড়ি খুলে ফেলুন।",
        "কামড়ের সময় লিখে রাখুন; নিরাপদ দূরত্ব থেকে সাপের ছবি তোলা গেলে চিকিৎসককে দেখান।",
      ],
      dos: [
        "হাসপাতালে গিয়ে অ্যান্টিভেনম নেওয়া একমাত্র সঠিক চিকিৎসা।",
      ],
      donts: [
        "ক্ষত কাটবেন না, মুখ দিয়ে চুষে বিষ বের করার চেষ্টা করবেন না বা ওঝা/ঝাড়ফুঁকে সময় নষ্ট করবেন না।",
        "রক্ত চলাচল বন্ধ করে এমন শক্ত বাঁধন দেবেন না।",
      ],
    },
  },
  {
    id: "anaphylaxis",
    severity: "critical",
    category: "Allergy",
    code: "ALR",
    en: {
      title: "Anaphylaxis (Severe Allergic Reaction)",
      summary: "Swelling of lips/tongue, wheezing, hoarse voice, hives, or sudden dizziness.",
      whenToCall999: "Call 999 immediately — airway swelling can progress within minutes.",
      steps: [
        "If the person carries an epinephrine auto-injector (EpiPen), help them use it immediately in the outer mid-thigh.",
        "Have them lie flat with legs slightly raised (or sit upright if breathing is hard).",
        "Remove the trigger (bee stinger, food, medication) if safe and monitor breathing until ambulance arrives.",
      ],
      dos: [
        "Use epinephrine first if available — antihistamines alone are too slow for anaphylaxis.",
      ],
      donts: [
        "Do NOT make them stand or walk suddenly if dizzy (can trigger collapse).",
      ],
    },
    bn: {
      title: "তীব্র অ্যালার্জি (Anaphylaxis)",
      summary: "ঠোঁট-জিহ্বা ফুলে যাওয়া, শ্বাসকষ্ট, গলা বসে যাওয়া বা মাথা ঘোরা।",
      whenToCall999: "তৎক্ষণাৎ ৯৯৯-এ কল করুন — কয়েক মিনিটের মধ্যে শ্বাসনালী বন্ধ হতে পারে।",
      steps: [
        "রোগীর কাছে এপিনেফ্রিন ইনজেকশন (EpiPen) থাকলে দ্রুত উরুর বাইরের মাংসপেশিতে দিন।",
        "পা একটু উঁচু করে শুইয়ে দিন (শ্বাসকষ্ট হলে বসিয়ে রাখুন)।",
        "অ্যালার্জির উৎস (যেমন মৌমাছির হুল) নিরাপদে সরিয়ে অ্যাম্বুলেন্স আসা পর্যন্ত শ্বাস লক্ষ্য রাখুন।",
      ],
      dos: [
        "সম্ভব হলে দ্রুত হাসপাতালে জরুরি ইনজেকশন নিশ্চিত করুন।",
      ],
      donts: [
        "মাথা ঘুরলে রোগীকে হঠাৎ দাঁড় করাবেন না বা হাঁটাবেন না।",
      ],
    },
  },
];
