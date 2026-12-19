"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Building2,
  ClipboardList,
  HeartPulse,
  HelpCircle,
  Hospital,
  MapPin,
  Phone,
  RotateCcw,
  Siren,
  Sparkles,
  Stethoscope,
  UserRound,
  Video,
} from "lucide-react";
import { useActiveMember } from "@/lib/activeMember";
import { aiApi } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useLocation } from "@/lib/location";
import { normalizeMemberId } from "@/lib/memberScope";
import { KEYS, useLocalState } from "@/lib/storage";
import {
  QUICK_SYMPTOM_CHIPS,
  URGENCY_META,
  detectRedFlags,
} from "@/lib/symptomTriage";
import {
  EmptyState,
  PageHeader,
  PanelHeader,
  SpecularTopLine,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";

const DURATION_OPTIONS = [
  { id: "today", labelEn: "Today", labelBn: "আজ থেকে" },
  { id: "few_days", labelEn: "2–3 Days", labelBn: "২–৩ দিন" },
  { id: "week_plus", labelEn: "1+ Week", labelBn: "১ সপ্তাহ+" },
  { id: "chronic", labelEn: "Ongoing / Chronic", labelBn: "দীর্ঘদিন ধরে" },
];

const SEVERITY_OPTIONS = [
  { id: "mild", labelEn: "Mild", labelBn: "মৃদু" },
  { id: "moderate", labelEn: "Moderate", labelBn: "মাঝারি" },
  { id: "severe", labelEn: "Severe", labelBn: "তীব্র" },
];

const MATCH_TIER_META = {
  primary: { labelEn: "Best Match", labelBn: "সেরা মিল", tone: "emerald" },
  secondary: { labelEn: "Backup Specialty", labelBn: "বিকল্প বিশেষজ্ঞ", tone: "blue" },
  general: { labelEn: "General Care", labelBn: "সাধারণ চিকিৎসা", tone: "neutral" },
};

function calcAgeFromDob(dob) {
  if (!dob) return "";
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return "";
  const years = Math.floor((Date.now() - d.getTime()) / (365.25 * 24 * 3600 * 1000));
  return years >= 0 && years <= 120 ? String(years) : "";
}

function getInitials(name = "") {
  return (
    name
      .replace(/^Dr\.?\s+/i, "")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || "")
      .join("") || "DR"
  );
}

export default function SymptomCheckerPage() {
  const { lang, setLang } = useI18n();
  const isBn = lang === "bn";
  const { activeMember, activeMemberId } = useActiveMember();
  const memberId = normalizeMemberId(activeMemberId);
  const { coords } = useLocation();
  const [profile] = useLocalState(KEYS.profile, {});

  const memberProfile = useMemo(
    () => (memberId === "self" ? profile : activeMember?.profile || {}),
    [memberId, profile, activeMember]
  );

  const [symptoms, setSymptoms] = useState("");
  const [selectedChips, setSelectedChips] = useState([]);
  const [duration, setDuration] = useState("today");
  const [severity, setSeverity] = useState("moderate");
  const [ageOverride, setAgeOverride] = useState("");
  const [genderOverride, setGenderOverride] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [result, setResult] = useState(null);
  const [aiMeta, setAiMeta] = useState({ enabled: null, model: null });

  const profileAge = calcAgeFromDob(memberProfile?.dob);
  const profileGender = memberProfile?.gender || "";

  useEffect(() => {
    let alive = true;
    aiApi
      .status()
      .then((res) => {
        if (alive) setAiMeta({ enabled: Boolean(res?.enabled), model: res?.model || null });
      })
      .catch(() => {
        if (alive) setAiMeta({ enabled: false, model: null });
      });
    return () => {
      alive = false;
    };
  }, []);

  // Instant client-side red-flag preview as the user types.
  const liveRedFlags = useMemo(() => {
    const chipText = selectedChips
      .map((id) => QUICK_SYMPTOM_CHIPS.find((c) => c.id === id)?.promptText || "")
      .join(". ");
    return detectRedFlags([symptoms, chipText].filter(Boolean).join(". "), severity);
  }, [symptoms, selectedChips, severity]);

  const toggleChip = (id) => {
    setSelectedChips((cur) =>
      cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id].slice(0, 12)
    );
  };

  const resetForm = () => {
    setSymptoms("");
    setSelectedChips([]);
    setDuration("today");
    setSeverity("moderate");
    setAgeOverride("");
    setGenderOverride("");
    setErrorMsg("");
    setResult(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (symptoms.trim().length < 2 && selectedChips.length === 0) {
      setErrorMsg(
        isBn
          ? "আপনার সমস্যা লিখুন অথবা অন্তত একটি লক্ষণ নির্বাচন করুন।"
          : "Describe what you are facing or pick at least one symptom chip."
      );
      return;
    }

    setErrorMsg("");
    setSubmitting(true);
    const effectiveAgeRaw = ageOverride !== "" ? ageOverride : profileAge;
    const numericAge = effectiveAgeRaw !== "" ? Number(effectiveAgeRaw) : null;

    try {
      const res = await aiApi.recommendDoctor({
        symptoms: symptoms.trim(),
        selectedChips,
        duration,
        severity,
        age: Number.isFinite(numericAge) && numericAge >= 0 && numericAge <= 120 ? Math.round(numericAge) : null,
        gender: (genderOverride || profileGender || "").slice(0, 30),
        lang,
        conditions: memberProfile?.conditions || "",
        allergies: memberProfile?.allergies || "",
        ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
      });
      setResult(res || null);
    } catch (err) {
      setErrorMsg(
        err?.message ||
          (isBn
            ? "এই মুহূর্তে ডাক্তার সুপারিশ তৈরি করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।"
            : "Could not generate a doctor recommendation right now. Please try again.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const rec = result?.recommendation || null;
  const matchingDoctors = result?.matchingDoctors || [];
  const urgencyMeta = rec ? URGENCY_META[rec.urgency] || URGENCY_META.routine : null;
  const activeName = activeMember?.name || memberProfile?.name || (isBn ? "আমি" : "Myself");

  return (
    <div className="mx-auto max-w-[1280px] px-3.5 py-5 sm:px-6 sm:py-7">
      <PageHeader
        title={isBn ? "কোন ডাক্তার দেখাবেন — গাইড" : "Doctor Guide & Symptom Match"}
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={aiMeta.enabled ? "emerald" : "blue"} dot>
              {aiMeta.enabled
                ? isBn
                  ? "হাইব্রিড: AI + সেফটি রুল"
                  : "Hybrid: AI + Safety Rules"
                : isBn
                ? "অফলাইন সেফটি রুল"
                : "Offline Safety Rules"}
            </StatusBadge>
            <StatusBadge tone="purple">
              <UserRound className="h-3 w-3" />
              <span>{activeName}</span>
            </StatusBadge>
          </div>
        }
        description={
          isBn
            ? "আপনার অসুস্থতা বা লক্ষণ ইংরেজি, বাংলা বা বাংলিশে লিখুন — কোন বিশেষজ্ঞ ডাক্তার দেখানো উচিত, কতটা জরুরি এবং বুক করার মতো ডাক্তারদের তালিকা সাথে সাথে পাবেন।"
            : "Enter what you're feeling in English, Bangla, or Banglish to get the right doctor specialty, urgency level, red-flag alerts, and live bookable doctors on HealthORE."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="app-pill-tabs p-0.5">
              <button
                type="button"
                data-active={lang === "en"}
                onClick={() => setLang("en")}
                className="app-pill-tab px-3 py-1 text-[11.5px]"
              >
                EN
              </button>
              <button
                type="button"
                data-active={lang === "bn"}
                onClick={() => setLang("bn")}
                className="app-pill-tab px-3 py-1 text-[11.5px]"
              >
                বাংলা
              </button>
            </div>
            <Link href="/appointments" className="app-btn-secondary px-3.5 py-2 text-[12px]">
              <Stethoscope className="h-3.5 w-3.5" />
              <span>{isBn ? "সব ডাক্তার" : "All Doctors"}</span>
            </Link>
          </div>
        }
      />

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left 5 Cols: Symptom Intake */}
        <section className="app-panel-elevated relative overflow-hidden p-4.5 sm:p-5 lg:col-span-5">
          <SpecularTopLine tone={liveRedFlags.length > 0 ? "rose" : "blue"} />
          <PanelHeader
            icon={Activity}
            iconTone={liveRedFlags.length > 0 ? "rose" : "blue"}
            title={isBn ? "আপনার সমস্যা লিখুন" : "Describe What You're Facing"}
            subtitle={
              isBn
                ? "ইংরেজি, বাংলা বা বাংলিশ (যেমন: buk e betha, chokh lal) সমর্থিত।"
                : "English, বাংলা, or Banglish (e.g., buk e betha, chokh lal)."
            }
          />

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <textarea
                rows={4}
                value={symptoms}
                onChange={(e) => setSymptoms(e.target.value)}
                className="app-input w-full resize-y text-[13px]"
                placeholder={
                  isBn
                    ? "যেমন: ৩ দিন ধরে জ্বর ও শরীর ব্যথা, অথবা ত্বকে চুলকানি ও র‍্যাশ…"
                    : "e.g., Fever and body aches for 3 days, or skin rash and itching, or chokh lal hoye ache…"
                }
              />
            </div>

            {/* Instant Red-Flag Hint While Typing */}
            {liveRedFlags.length > 0 && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/[0.1] p-3 text-[12px] text-rose-900 dark:text-rose-100">
                <p className="flex items-center gap-1.5 font-bold text-rose-700 dark:text-rose-300">
                  <Siren className="h-4 w-4 shrink-0 animate-pulse" />
                  <span>
                    {isBn ? "সম্ভাব্য জরুরি লক্ষণ শনাক্ত হয়েছে" : "Possible emergency sign detected"}
                  </span>
                </p>
                <p className="mt-1">
                  {isBn ? liveRedFlags[0].labelBn : liveRedFlags[0].labelEn}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <a href="tel:999" className="app-btn-danger px-3 py-1 text-[11.5px]">
                    <Phone className="h-3 w-3" />
                    <span>Call 999</span>
                  </a>
                  <Link href="/emergency?sos=1" className="app-btn-danger-soft px-3 py-1 text-[11.5px]">
                    <Siren className="h-3 w-3" />
                    <span>Trigger SOS</span>
                  </Link>
                </div>
              </div>
            )}

            {/* Quick Symptom Chips */}
            <div>
              <p className="text-[11.5px] font-semibold text-zinc-500 dark:text-zinc-400">
                {isBn ? "দ্রুত লক্ষণ নির্বাচন করুন" : "Quick Symptom Tags"}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {QUICK_SYMPTOM_CHIPS.map((chip) => {
                  const active = selectedChips.includes(chip.id);
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => toggleChip(chip.id)}
                      className={`rounded-full px-3 py-1.5 text-[11.5px] font-medium transition ${
                        active
                          ? "bg-blue-600 text-white shadow-sm"
                          : "app-inset text-zinc-700 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
                      }`}
                    >
                      {isBn ? chip.labelBn : chip.labelEn}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Duration & Severity */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <p className="text-[11.5px] font-semibold text-zinc-500 dark:text-zinc-400">
                  {isBn ? "কতদিন ধরে?" : "How Long?"}
                </p>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  {DURATION_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDuration(opt.id)}
                      className={`rounded-xl px-2.5 py-2 text-[11.5px] font-medium transition ${
                        duration === opt.id
                          ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950"
                          : "app-inset text-zinc-700 dark:text-zinc-300"
                      }`}
                    >
                      {isBn ? opt.labelBn : opt.labelEn}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-[11.5px] font-semibold text-zinc-500 dark:text-zinc-400">
                  {isBn ? "তীব্রতা" : "Severity"}
                </p>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                  {SEVERITY_OPTIONS.map((opt) => {
                    const active = severity === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSeverity(opt.id)}
                        className={`rounded-xl px-2 py-2 text-[11.5px] font-semibold transition ${
                          active
                            ? opt.id === "severe"
                              ? "bg-rose-600 text-white"
                              : opt.id === "moderate"
                              ? "bg-amber-500 text-white"
                              : "bg-emerald-600 text-white"
                            : "app-inset text-zinc-700 dark:text-zinc-300"
                        }`}
                      >
                        {isBn ? opt.labelBn : opt.labelEn}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Optional Age / Gender Override (e.g., asking for a child or parent) */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                  {isBn ? "বয়স (ঐচ্ছিক)" : "Age (optional)"}
                </label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={ageOverride}
                  onChange={(e) => setAgeOverride(e.target.value)}
                  placeholder={profileAge ? `${profileAge} (profile)` : isBn ? "যেমন: ২৮" : "e.g., 28"}
                  className="app-input mt-1 text-[12.5px]"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                  {isBn ? "লিঙ্গ (ঐচ্ছিক)" : "Gender (optional)"}
                </label>
                <select
                  value={genderOverride}
                  onChange={(e) => setGenderOverride(e.target.value)}
                  className="app-input mt-1 text-[12.5px]"
                >
                  <option value="">
                    {profileGender ? `${profileGender} (profile)` : isBn ? "নির্বাচন করুন" : "Select"}
                  </option>
                  <option value="Male">{isBn ? "পুরুষ" : "Male"}</option>
                  <option value="Female">{isBn ? "মহিলা" : "Female"}</option>
                  <option value="Other">{isBn ? "অন্যান্য" : "Other"}</option>
                </select>
              </div>
            </div>

            {errorMsg && (
              <p className="rounded-xl border border-rose-500/30 bg-rose-500/[0.08] px-3 py-2 text-[12.5px] text-rose-700 dark:text-rose-300">
                {errorMsg}
              </p>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={submitting}
                className="app-btn-primary flex-1 px-4 py-2.5 text-[13px]"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {submitting
                    ? isBn
                      ? "বিশ্লেষণ হচ্ছে…"
                      : "Matching Specialist…"
                    : isBn
                    ? "কোন ডাক্তার দেখাবেন খুঁজুন"
                    : "Find Right Doctor"}
                </span>
              </button>
              <button
                type="button"
                onClick={resetForm}
                className="app-btn-secondary px-3 py-2.5 text-[12.5px]"
                aria-label="Reset form"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </form>
        </section>

        {/* Right 7 Cols: Full Triage Card & Live Bookable Doctors */}
        <section className="space-y-5 lg:col-span-7">
          {!rec && !submitting && (
            <div className="app-panel p-6 sm:p-10">
              <EmptyState
                icon={Stethoscope}
                title={
                  isBn
                    ? "কোন বিশেষজ্ঞ ডাক্তার দেখাবেন জেনে নিন"
                    : "Not sure which specialist to book?"
                }
                description={
                  isBn
                    ? "বাম পাশে আপনার সমস্যা লিখুন বা ট্যাগ নির্বাচন করুন। জরুরি ঝুঁকি থাকলে সাথে সাথে ৯৯৯/SOS সতর্কতা দেখাবে, নাহলে সঠিক বিশেষজ্ঞ ও বুক করার মতো ডাক্তারদের তালিকা দেখাবে।"
                    : "Describe your symptoms in English, বাংলা, or Banglish on the left. We instantly check emergency red flags, recommend the right specialty, and show real HealthORE doctors you can book right now."
                }
              />
            </div>
          )}

          {submitting && (
            <div className="app-panel-elevated relative overflow-hidden p-8 text-center">
              <SpecularTopLine tone="blue" />
              <Activity className="mx-auto h-8 w-8 animate-pulse text-blue-600 dark:text-blue-400" />
              <p className="mt-3 font-landing-headline text-[16px] font-semibold text-zinc-950 dark:text-white">
                {isBn
                  ? "লক্ষণ যাচাই ও ডাক্তার খোঁজা হচ্ছে…"
                  : "Checking red flags & matching specialists…"}
              </p>
              <p className="mt-1 text-[12.5px] text-zinc-500 dark:text-zinc-400">
                {isBn
                  ? "সেফটি রুল ও রেজিস্টার্ড ডাক্তার ডিরেক্টরি মিলিয়ে দেখা হচ্ছে।"
                  : "Running deterministic safety checks and querying registered doctors."}
              </p>
            </div>
          )}

          {rec && !submitting && (
            <>
              {/* Emergency Red-Flag Banner */}
              {rec.urgency === "emergency" && (
                <div className="app-panel-elevated relative overflow-hidden border-rose-500/45 bg-rose-500/[0.09] p-4.5 sm:p-5">
                  <SpecularTopLine tone="rose" />
                  <div className="flex items-start gap-3">
                    <Siren className="mt-0.5 h-6 w-6 shrink-0 animate-pulse text-rose-600 dark:text-rose-400" />
                    <div className="min-w-0 flex-1">
                      <h2 className="font-landing-headline text-[17px] font-bold text-rose-700 dark:text-rose-300">
                        {isBn
                          ? "জরুরি সতর্কতা — এখনই চিকিৎসা নিন"
                          : "Emergency Warning — Seek Care Immediately"}
                      </h2>
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-[12.5px] font-medium text-rose-950 dark:text-rose-100">
                        {(isBn && rec.redFlagsBn?.length ? rec.redFlagsBn : rec.redFlags).map(
                          (rf, i) => (
                            <li key={i}>{rf}</li>
                          )
                        )}
                      </ul>
                      <div className="mt-3.5 flex flex-wrap gap-2">
                        <a href="tel:999" className="app-btn-danger px-4 py-2 text-[12.5px]">
                          <Phone className="h-3.5 w-3.5" />
                          <span>Call 999</span>
                        </a>
                        <Link
                          href="/emergency?sos=1"
                          className="app-btn-danger-soft px-4 py-2 text-[12.5px]"
                        >
                          <Siren className="h-3.5 w-3.5" />
                          <span>Trigger SOS</span>
                        </Link>
                        <Link
                          href="/first-aid"
                          className="app-btn-secondary px-4 py-2 text-[12.5px]"
                        >
                          <HeartPulse className="h-3.5 w-3.5 text-rose-600" />
                          <span>{isBn ? "প্রাথমিক চিকিৎসা" : "Open First Aid"}</span>
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Primary Specialist Recommendation Card */}
              <div className="app-panel-elevated relative overflow-hidden p-4.5 sm:p-5">
                <SpecularTopLine tone={urgencyMeta?.tone === "rose" ? "rose" : "blue"} />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge tone={urgencyMeta?.tone || "blue"} dot>
                      {isBn ? urgencyMeta?.labelBn : urgencyMeta?.labelEn}
                    </StatusBadge>
                    <StatusBadge tone={rec.source === "ai" ? "purple" : "neutral"} mono>
                      {rec.source === "ai" ? "AI + Safety Rules" : "Offline Rules"}
                    </StatusBadge>
                  </div>
                </div>

                <div className="mt-3.5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-[11.5px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                      {isBn ? "প্রস্তাবিত বিশেষজ্ঞ ডাক্তার" : "Recommended Specialist"}
                    </p>
                    <h2 className="mt-0.5 font-landing-headline text-[24px] font-bold tracking-[-0.02em] text-zinc-950 dark:text-white">
                      {rec.primarySpecialty}
                    </h2>
                  </div>
                  <Link
                    href={`/appointments?specialty=${encodeURIComponent(rec.primarySpecialty)}`}
                    className="app-btn-primary px-4 py-2 text-[12.5px]"
                  >
                    <span>
                      {isBn
                        ? `${rec.primarySpecialty} দেখুন`
                        : `View All ${rec.primarySpecialty}s`}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <p className="mt-3 text-[13.5px] leading-relaxed text-zinc-800 dark:text-zinc-200">
                  {isBn ? rec.summaryBn || rec.summaryEn : rec.summaryEn || rec.summaryBn}
                </p>

                <div className="app-inset mt-3 p-3 text-[12.5px] text-zinc-700 dark:text-zinc-300">
                  <p className="font-semibold text-zinc-950 dark:text-white">
                    {isBn ? "কেন এই বিশেষজ্ঞ?" : `Why a ${rec.primarySpecialty}?`}
                  </p>
                  <p className="mt-0.5">
                    {isBn
                      ? rec.whySpecialtyBn || rec.whySpecialtyEn
                      : rec.whySpecialtyEn || rec.whySpecialtyBn}
                  </p>
                </div>

                {rec.secondarySpecialties?.length > 0 && (
                  <div className="mt-3.5 flex flex-wrap items-center gap-2">
                    <span className="text-[11.5px] font-semibold text-zinc-500 dark:text-zinc-400">
                      {isBn ? "বিকল্প বিশেষজ্ঞ:" : "Also consider:"}
                    </span>
                    {rec.secondarySpecialties.map((spec) => (
                      <Link
                        key={spec}
                        href={`/appointments?specialty=${encodeURIComponent(spec)}`}
                        className="app-inset rounded-full px-3 py-1 text-[11.5px] font-medium text-blue-600 transition hover:border-blue-500/40 dark:text-blue-400"
                      >
                        {spec} →
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {/* Live Matching Registered Doctors */}
              <div className="app-panel p-4.5 sm:p-5">
                <PanelHeader
                  icon={Stethoscope}
                  iconTone="emerald"
                  title={isBn ? "এখন বুক করার মতো ডাক্তার" : "Matching Registered Doctors"}
                  subtitle={
                    matchingDoctors.length > 0
                      ? isBn
                        ? `সর্বমোট ${result.totalMatches} জন ডাক্তার পাওয়া গেছে।`
                        : `Showing top ${matchingDoctors.length} of ${result.totalMatches} available matches.`
                      : undefined
                  }
                  action={
                    <StatusBadge tone={matchingDoctors.length > 0 ? "emerald" : "neutral"} mono>
                      {matchingDoctors.length}
                    </StatusBadge>
                  }
                />

                {matchingDoctors.length === 0 ? (
                  <div className="app-inset space-y-3 p-4 text-[12.5px] text-zinc-600 dark:text-zinc-400">
                    <p>
                      {isBn
                        ? `এখনো কোনো নিবন্ধিত ${rec.primarySpecialty} বা জেনারেল ফিজিশিয়ান পাওয়া যায়নি। নিচের হাসপাতাল ডিরেক্টরি থেকে নিকটস্থ চেম্বার খুঁজুন।`
                        : `No registered ${rec.primarySpecialty} or General Physician is listed yet. Search nearby hospitals & clinics below.`}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Link href="/hospitals" className="app-btn-secondary px-3.5 py-2 text-[12px]">
                        <Hospital className="h-3.5 w-3.5 text-blue-600" />
                        <span>{isBn ? "কেয়ার ফাইন্ডার" : "Care Finder"}</span>
                      </Link>
                      <Link
                        href="/noakhali-hospitals"
                        className="app-btn-secondary px-3.5 py-2 text-[12px]"
                      >
                        <Building2 className="h-3.5 w-3.5 text-emerald-600" />
                        <span>{isBn ? "নোয়াখালী হাসপাতাল" : "Noakhali Hospitals"}</span>
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {matchingDoctors.map((doc) => {
                      const tier = MATCH_TIER_META[doc.matchTier] || MATCH_TIER_META.general;
                      return (
                        <div
                          key={doc.id}
                          className="app-inset flex flex-col justify-between gap-3 p-3.5"
                        >
                          <div className="flex items-start gap-3">
                            {doc.photoDataUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={doc.photoDataUrl}
                                alt={doc.fullName}
                                className="h-12 w-12 shrink-0 rounded-xl border border-black/10 object-cover dark:border-white/10"
                              />
                            ) : (
                              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-emerald-600/15 text-[13px] font-bold text-emerald-700 dark:text-emerald-300">
                                {getInitials(doc.fullName)}
                              </span>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="truncate text-[13.5px] font-semibold text-zinc-950 dark:text-white">
                                  {doc.fullName}
                                </p>
                                {doc.verificationStatus === "verified" && (
                                  <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                                )}
                              </div>
                              <p className="text-[12px] font-medium text-emerald-700 dark:text-emerald-400">
                                {doc.specialty}
                              </p>
                              {doc.qualifications && (
                                <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                                  {doc.qualifications}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="space-y-1.5 text-[11.5px] text-zinc-600 dark:text-zinc-400">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <StatusBadge tone={tier.tone}>
                                {isBn ? tier.labelBn : tier.labelEn}
                              </StatusBadge>
                              <span className="app-mono font-semibold text-zinc-900 dark:text-zinc-100">
                                {doc.feeBdt > 0 ? `৳${doc.feeBdt}` : "Contact for fee"}
                              </span>
                            </div>
                            {(doc.chamberName || doc.area) && (
                              <p className="flex items-center gap-1 truncate">
                                <MapPin className="h-3 w-3 shrink-0" />
                                <span className="truncate">
                                  {[doc.chamberName, doc.area].filter(Boolean).join(" · ")}
                                  {typeof doc.distanceKm === "number"
                                    ? ` (${doc.distanceKm.toFixed(1)} km)`
                                    : ""}
                                </span>
                              </p>
                            )}
                            {Array.isArray(doc.consultationModes) &&
                              doc.consultationModes.includes("online") && (
                                <p className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400">
                                  <Video className="h-3 w-3" />
                                  <span>{isBn ? "অনলাইন পরামর্শ উপলব্ধ" : "Online consult available"}</span>
                                </p>
                              )}
                          </div>

                          <Link
                            href={`/appointments?doctorId=${encodeURIComponent(doc.id)}&memberId=${encodeURIComponent(memberId)}`}
                            className="app-btn-emerald w-full justify-center px-3 py-2 text-[12px]"
                          >
                            <span>{isBn ? "এখনই বুক করুন" : "Book Now"}</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Visit Preparation & Questions to Ask */}
              {(rec.preparationTips?.length > 0 || rec.doctorQuestions?.length > 0) && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {rec.preparationTips?.length > 0 && (
                    <div className="app-panel p-4">
                      <p className="flex items-center gap-1.5 text-[12px] font-bold text-emerald-600 dark:text-emerald-400">
                        <ClipboardList className="h-4 w-4" />
                        <span>{isBn ? "ডাক্তারের কাছে যা নিয়ে যাবেন" : "What to Bring & Note"}</span>
                      </p>
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-[12px] text-zinc-700 dark:text-zinc-300">
                        {rec.preparationTips.map((tip, i) => (
                          <li key={i}>{tip}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {rec.doctorQuestions?.length > 0 && (
                    <div className="app-panel p-4">
                      <p className="flex items-center gap-1.5 text-[12px] font-bold text-blue-600 dark:text-blue-400">
                        <HelpCircle className="h-4 w-4" />
                        <span>{isBn ? "ডাক্তারকে যা জিজ্ঞাসা করবেন" : "Questions to Ask Your Doctor"}</span>
                      </p>
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-[12px] text-zinc-700 dark:text-zinc-300">
                        {rec.doctorQuestions.map((q, i) => (
                          <li key={i}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              <p className="app-inset flex items-start gap-2 px-4 py-2.5 text-[11.5px] text-zinc-500 dark:text-zinc-400">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                <span>{rec.disclaimer}</span>
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
