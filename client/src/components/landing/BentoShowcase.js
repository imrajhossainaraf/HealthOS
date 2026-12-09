"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Droplet,
  Eye,
  EyeOff,
  Lock,
  MapPin,
  QrCode,
  ShieldCheck,
  Sparkles,
  Timer,
} from "lucide-react";
import SectionHeading from "@/components/landing/SectionHeading";

const INK = "text-slate-950 dark:text-white";
const SUB = "text-slate-600 dark:text-slate-400";
const TEAL = "text-teal-700 dark:text-teal-400";
const ROSE = "text-rose-700 dark:text-rose-400";
const MONO = "font-landing-mono";

const CARE_PLACES = [
  {
    name: "Labaid Specialized Hospital",
    area: "Road 4, Dhanmondi",
    category: "emergency",
    badge: "Emergency 24h",
    rating: "4.6",
    dist: "0.6 km",
  },
  {
    name: "Popular Diagnostic Centre",
    area: "Road 2, Dhanmondi",
    category: "clinic",
    badge: "Open Now",
    rating: "4.5",
    dist: "0.9 km",
  },
  {
    name: "Tamanna Pharmacy 24h",
    area: "Satmasjid Road",
    category: "pharmacy",
    badge: "24h Pharmacy",
    rating: "4.7",
    dist: "1.1 km",
  },
  {
    name: "Lazz Pharma 24h",
    area: "Kalabagan, Dhanmondi",
    category: "pharmacy",
    badge: "24h Pharmacy",
    rating: "4.6",
    dist: "1.3 km",
  },
  {
    name: "Square Hospital ER",
    area: "West Panthapath",
    category: "emergency",
    badge: "Trauma ER",
    rating: "4.7",
    dist: "1.8 km",
  },
];

function handleGlassMove(e) {
  const el = e.currentTarget;
  const r = el.getBoundingClientRect();
  el.style.setProperty("--mx", `${e.clientX - r.left}px`);
  el.style.setProperty("--my", `${e.clientY - r.top}px`);
}

export default function BentoShowcase() {
  const [checkedIn, setCheckedIn] = useState(true);
  const [sosPhase, setSosPhase] = useState("idle");
  const [tenthsLeft, setTenthsLeft] = useState(30);
  const sosIntervalRef = useRef(null);
  const [qrView, setQrView] = useState("responder");
  const [donorRevealed, setDonorRevealed] = useState(false);
  const [placeFilter, setPlaceFilter] = useState("all");

  useEffect(() => {
    return () => {
      if (sosIntervalRef.current) clearInterval(sosIntervalRef.current);
    };
  }, []);

  const handleSosDemo = () => {
    if (sosPhase === "arming") {
      if (sosIntervalRef.current) clearInterval(sosIntervalRef.current);
      sosIntervalRef.current = null;
      setSosPhase("cancelled");
      setTenthsLeft(30);
      return;
    }

    if (sosIntervalRef.current) clearInterval(sosIntervalRef.current);
    setSosPhase("arming");
    setTenthsLeft(30);

    sosIntervalRef.current = setInterval(() => {
      setTenthsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(sosIntervalRef.current);
          sosIntervalRef.current = null;
          setSosPhase("dispatched");
          return 0;
        }
        return prev - 1;
      });
    }, 100);
  };

  const sosStatusText =
    sosPhase === "arming"
      ? "Arming staged dispatch..."
      : sosPhase === "cancelled"
      ? "Cancelled · No false alarm sent"
      : sosPhase === "dispatched"
      ? "Stage 1 dispatched · GPS & panic link live"
      : "Ready · Panic token gated";

  const sosButtonLabel =
    sosPhase === "arming"
      ? "Cancel SOS"
      : sosPhase === "dispatched"
      ? "Reset"
      : "Test Countdown";

  const visiblePlaces =
    placeFilter === "all"
      ? CARE_PLACES.slice(0, 4)
      : CARE_PLACES.filter((p) => p.category === placeFilter);

  const cardSurface =
    "bento-card lg-surface lg-glow relative overflow-hidden rounded-[22px] border border-slate-900/[0.08] p-4.5 sm:rounded-[24px] sm:p-7 dark:border-white/[0.08]";

  return (
    <section id="bento" className="scroll-mt-24 py-14 sm:scroll-mt-28 sm:py-20 lg:py-28">
      <div className="mx-auto max-w-[1160px] px-4 sm:px-6">
        <SectionHeading
          accentLine="Precision Platform"
          mainLine="Built for daily care, engineered for crisis"
          description="Every tile below is an interactive slice of the real HealthORE workspace — test the countdown, toggle QR privacy, reveal an audited donor contact, or filter live nearby care."
        />

        {/* Formal Asymmetric 12-Column Hairline Bento Grid */}
        <div className="mt-8 grid grid-cols-1 gap-3.5 sm:mt-14 sm:gap-4 lg:grid-cols-12">
          {/* ===== Bento 1 (7 cols): Family Care Circle ===== */}
          <article onPointerMove={handleGlassMove} className={`${cardSurface} group lg:col-span-7`}>
            <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-12">
              <div className="flex flex-col gap-3.5 md:col-span-6">
                <span className={`${MONO} text-[11px] font-medium ${TEAL}`}>
                  Family Care Circle
                </span>
                <h3 className={`font-landing-headline text-[22px] leading-[1.2] font-semibold tracking-[-0.025em] ${INK}`}>
                  Peace of mind for aging parents, from any city
                </h3>
                <p className={`text-[14px] leading-[1.6] ${SUB}`}>
                  Organize prescriptions, chronic risk markers, and daily medicine adherence in one
                  shared family vault — whether you live next door or abroad.
                </p>

                <div className="lg-inner mt-1 flex items-center justify-between gap-3 rounded-xl p-3">
                  <div className="min-w-0">
                    <span className={`block text-[12.5px] font-semibold ${INK}`}>
                      {checkedIn ? "Abbu checked in · I'm Okay" : "Awaiting morning check-in"}
                    </span>
                    <span className={`${MONO} block text-[11px] tabular-nums ${checkedIn ? TEAL : SUB}`}>
                      {checkedIn ? "08:15 AM · 2/2 doses" : "Tap to simulate"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCheckedIn((v) => !v)}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors ${
                      checkedIn
                        ? "border border-slate-900/12 bg-white text-slate-800 hover:bg-slate-100 dark:border-white/12 dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/[0.1]"
                        : "bg-slate-950 text-white hover:bg-slate-800 dark:bg-teal-500 dark:text-slate-950"
                    }`}
                  >
                    {checkedIn ? "Reset" : "I'm Okay"}
                  </button>
                </div>
              </div>

              <div className="relative overflow-hidden rounded-2xl border border-slate-900/[0.08] md:col-span-6 dark:border-white/[0.08]">
                <Image
                  src="/images/workflow-family.jpg"
                  alt="Adult daughter reviewing daily medication schedules with her elderly father"
                  width={960}
                  height={540}
                  sizes="(max-width: 768px) 100vw, (max-width: 1160px) 48vw, 480px"
                  className="h-60 w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-[1.03] md:h-[268px]"
                />
                <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 rounded-xl border border-white/20 bg-slate-950/65 px-3 py-2 text-white backdrop-blur-md">
                  <span className="truncate text-[12px] font-medium">
                    Morning Rx · Safety checked
                  </span>
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-400" />
                </div>
              </div>
            </div>
          </article>

          {/* ===== Bento 2 (5 cols): 3-Second Cancel SOS Countdown ===== */}
          <article
            onPointerMove={handleGlassMove}
            className={`${cardSurface} flex flex-col justify-between gap-5 lg:col-span-5`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2.5 sm:flex-nowrap sm:gap-3">
              <div className="min-w-0">
                <span className={`${MONO} inline-flex items-center gap-1.5 text-[11px] font-medium ${ROSE}`}>
                  <Timer className="h-3.5 w-3.5" />
                  Pocket-Alarm Guard
                </span>
                <h3 className={`mt-1.5 font-landing-headline text-[19px] leading-[1.2] font-semibold tracking-[-0.025em] sm:text-[21px] ${INK}`}>
                  3-Second Cancel SOS Dispatch
                </h3>
              </div>

              <button
                type="button"
                onClick={handleSosDemo}
                className="shrink-0 rounded-full bg-rose-600 px-3.5 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-rose-500 active:scale-[0.97]"
              >
                {sosButtonLabel}
              </button>
            </div>

            <div className="lg-inner relative overflow-hidden rounded-xl p-3.5 sm:p-4">
              <div
                className="absolute bottom-0 left-0 h-[2px] bg-rose-500 transition-[width] duration-100"
                style={{
                  width:
                    sosPhase === "arming"
                      ? `${((30 - tenthsLeft) / 30) * 100}%`
                      : sosPhase === "dispatched"
                      ? "100%"
                      : "0%",
                }}
              />
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className={`block text-[11px] font-medium ${SUB}`}>Incident Timeline</span>
                  <span className={`${MONO} mt-0.5 block text-[11.5px] leading-snug font-medium tabular-nums sm:text-[12px] ${INK}`}>
                    {sosStatusText}
                  </span>
                </div>
                <span className={`font-landing-headline shrink-0 text-[25px] font-semibold tabular-nums sm:text-[28px] ${ROSE}`}>
                  {(tenthsLeft / 10).toFixed(1)}s
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
              {[
                { s: "Stage 1", n: "Family", on: sosPhase === "dispatched" },
                { s: "Stage 2", n: "Contacts", on: false },
                { s: "Stage 3", n: "Responders", on: false },
              ].map((st) => (
                <div
                  key={st.s}
                  className={`rounded-xl border px-1.5 py-2 text-center transition-colors duration-200 sm:px-2.5 sm:py-2.5 ${
                    st.on
                      ? "border-rose-500/40 bg-rose-500/10"
                      : "border-slate-900/[0.07] bg-white/50 dark:border-white/[0.07] dark:bg-white/[0.02]"
                  }`}
                >
                  <span className={`${MONO} block text-[10px] font-medium sm:text-[10.5px] ${st.on ? ROSE : SUB}`}>
                    {st.s}
                  </span>
                  <span className={`mt-0.5 block truncate text-[11px] font-medium sm:text-[12px] ${INK}`}>
                    {st.n}
                  </span>
                </div>
              ))}
            </div>
          </article>

          {/* ===== Bento 3 (4 cols): Zero-PII Opaque QR ===== */}
          <article
            onPointerMove={handleGlassMove}
            className={`${cardSurface} flex flex-col justify-between gap-5 lg:col-span-4`}
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <QrCode className={`h-5 w-5 shrink-0 ${TEAL}`} strokeWidth={1.85} />
                <div className="inline-flex rounded-full border border-slate-900/[0.08] bg-slate-950/[0.03] p-0.5 dark:border-white/[0.08] dark:bg-white/[0.04]">
                  <button
                    type="button"
                    onClick={() => setQrView("responder")}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors sm:px-3 sm:py-1.5 sm:text-[11.5px] ${
                      qrView === "responder"
                        ? "bg-white text-slate-950 shadow-xs dark:bg-white/[0.12] dark:text-white"
                        : SUB
                    }`}
                  >
                    Responder
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrView("private")}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors sm:px-3 sm:py-1.5 sm:text-[11.5px] ${
                      qrView === "private"
                        ? "bg-white text-slate-950 shadow-xs dark:bg-white/[0.12] dark:text-white"
                        : SUB
                    }`}
                  >
                    Locked PII
                  </button>
                </div>
              </div>

              <h3 className={`mt-4 font-landing-headline text-[19px] font-semibold tracking-[-0.02em] ${INK}`}>
                Privacy-First Opaque QR
              </h3>
              <p className={`mt-1.5 text-[13.5px] leading-[1.6] ${SUB}`}>
                Responders verify blood group and allergies instantly without accessing national IDs
                or home addresses.
              </p>
            </div>

            <div className="lg-inner flex flex-col gap-2.5 rounded-xl p-3.5 text-[12.5px]">
              {qrView === "responder" ? (
                <>
                  <div className="flex items-center justify-between">
                    <span className={SUB}>Blood &amp; Allergies</span>
                    <span className={`inline-flex items-center gap-1 font-medium ${TEAL}`}>
                      <Eye className="h-3.5 w-3.5" /> Visible
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className={SUB}>ICE Guardian Call</span>
                    <span className={`inline-flex items-center gap-1 font-medium ${TEAL}`}>
                      <Eye className="h-3.5 w-3.5" /> Visible
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className={SUB}>NID · DOB · Address</span>
                    <span className={`inline-flex items-center gap-1 font-medium ${ROSE}`}>
                      <EyeOff className="h-3.5 w-3.5" /> Masked
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <span className={SUB}>National ID (NID)</span>
                    <span className={`${MONO} inline-flex items-center gap-1 text-[11.5px] font-medium ${INK}`}>
                      <Lock className="h-3 w-3 text-teal-600 dark:text-teal-400" /> Vault Only
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className={SUB}>Street Address</span>
                    <span className={`${MONO} inline-flex items-center gap-1 text-[11.5px] font-medium ${INK}`}>
                      <Lock className="h-3 w-3 text-teal-600 dark:text-teal-400" /> Vault Only
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className={SUB}>Opaque Token</span>
                    <span className={`${MONO} text-[11.5px] font-medium ${TEAL}`}>
                      1-tap rotate
                    </span>
                  </div>
                </>
              )}
            </div>
          </article>

          {/* ===== Bento 4 (4 cols): Masked Blood Rescue ===== */}
          <article
            onPointerMove={handleGlassMove}
            className={`${cardSurface} flex flex-col justify-between gap-5 lg:col-span-4`}
          >
            <div>
              <div className="flex items-center justify-between">
                <Droplet className={`h-5 w-5 ${ROSE}`} strokeWidth={1.85} />
                <span className={`${MONO} text-[11px] font-medium ${SUB}`}>90-Day Guard</span>
              </div>

              <h3 className={`mt-4 font-landing-headline text-[19px] font-semibold tracking-[-0.02em] ${INK}`}>
                Masked Blood Rescue Network
              </h3>
              <p className={`mt-1.5 text-[13.5px] leading-[1.6] ${SUB}`}>
                Match verified neighborhood donors while keeping phone numbers hidden until an
                audited reveal.
              </p>
            </div>

            <div className="lg-inner flex flex-col gap-3 rounded-xl p-3.5">
              <div className="flex items-center gap-2.5">
                <span className={`${MONO} rounded-lg border border-rose-500/20 bg-rose-500/10 px-2 py-1 text-[12.5px] font-semibold ${ROSE}`}>
                  O+
                </span>
                <div className="min-w-0">
                  <span className={`block truncate text-[13px] font-semibold ${INK}`}>
                    Verified Donor · Dhanmondi
                  </span>
                  <span className={`${MONO} block truncate text-[11px] tabular-nums ${SUB}`}>
                    {donorRevealed ? "+880 1714-882984 · Logged" : "+880 17XX-XXXX84"}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDonorRevealed((v) => !v)}
                className="w-full rounded-full border border-slate-900/10 bg-white py-1.5 text-[12px] font-medium text-slate-900 transition-colors hover:bg-slate-50 dark:border-white/12 dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.1]"
              >
                {donorRevealed ? "Mask Number Again" : "Test Audited Reveal"}
              </button>
            </div>
          </article>

          {/* ===== Bento 5 (4 cols): AI Care Copilot ===== */}
          <article
            onPointerMove={handleGlassMove}
            className={`${cardSurface} flex flex-col justify-between gap-5 lg:col-span-4`}
          >
            <div>
              <div className="flex items-center justify-between">
                <Sparkles className={`h-5 w-5 ${TEAL}`} strokeWidth={1.85} />
                <span className={`${MONO} text-[11px] font-medium ${SUB}`}>Offline Fallback</span>
              </div>

              <h3 className={`mt-4 font-landing-headline text-[19px] font-semibold tracking-[-0.02em] ${INK}`}>
                AI Care Copilot &amp; Rx Safety
              </h3>
              <p className={`mt-1.5 text-[13.5px] leading-[1.6] ${SUB}`}>
                Scan prescriptions into structured dose cards and flag drug-allergy conflicts
                automatically.
              </p>
            </div>

            <div className="lg-inner flex flex-col gap-2.5 rounded-xl p-3.5">
              <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/25 bg-amber-500/[0.08] p-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <div className="min-w-0">
                  <span className={`block text-[12px] font-semibold ${INK}`}>
                    Allergy conflict detected
                  </span>
                  <span className={`block text-[11.5px] leading-[1.45] ${SUB}`}>
                    Amoxicillin conflicts with Penicillin allergy.
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between px-0.5 text-[11.5px]">
                <span className={`inline-flex items-center gap-1.5 ${SUB}`}>
                  <ShieldCheck className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                  Verified before scheduling
                </span>
                <span className={`${MONO} text-[11px] font-medium ${TEAL}`}>⌘K</span>
              </div>
            </div>
          </article>

          {/* ===== Bento 6 (12 cols): Live Care Finder ===== */}
          <article onPointerMove={handleGlassMove} className={`${cardSurface} group lg:col-span-12`}>
            <div className="grid grid-cols-1 items-center gap-5 sm:gap-7 lg:grid-cols-12">
              <div className="relative overflow-hidden rounded-2xl border border-slate-900/[0.08] lg:col-span-5 dark:border-white/[0.08]">
                <Image
                  src="/images/workflow-clinic.jpg"
                  alt="Modern bright medical clinic and 24-hour pharmacy reception"
                  width={960}
                  height={540}
                  sizes="(max-width: 1024px) 100vw, 480px"
                  className="h-52 w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-[1.03] sm:h-64 lg:h-[290px]"
                />
                <div className="absolute bottom-3 left-3 rounded-full border border-white/20 bg-slate-950/65 px-3 py-1 text-[11.5px] font-medium text-white backdrop-blur-md sm:px-3.5 sm:text-[12px]">
                  Hospitals &amp; 24h Pharmacies
                </div>
              </div>

              <div className="flex flex-col gap-4 sm:gap-5 lg:col-span-7">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h3 className={`font-landing-headline text-[20px] leading-[1.2] font-semibold tracking-[-0.025em] sm:text-[23px] ${INK}`}>
                      Real-Time Local Care Finder
                    </h3>
                    <p className={`mt-1.5 max-w-[52ch] text-[13.5px] leading-[1.6] sm:text-[14px] ${SUB}`}>
                      Locate open trauma hospitals, diagnostic labs, and 24-hour pharmacies nearby
                      with live distance and turn-by-turn directions.
                    </p>
                  </div>

                  <div className="inline-flex max-w-full flex-wrap gap-1 rounded-2xl border border-slate-900/[0.08] bg-slate-950/[0.03] p-0.5 sm:rounded-full dark:border-white/[0.08] dark:bg-white/[0.04]">
                    {[
                      { id: "all", label: "All" },
                      { id: "emergency", label: "Emergency ER" },
                      { id: "pharmacy", label: "24h Pharmacy" },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setPlaceFilter(tab.id)}
                        className={`rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors sm:px-3 sm:text-[12px] ${
                          placeFilter === tab.id
                            ? "bg-white text-slate-950 shadow-xs dark:bg-white/[0.12] dark:text-white"
                            : SUB
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {visiblePlaces.map((place) => (
                    <div
                      key={place.name}
                      className="lg-inner flex items-center justify-between gap-3 rounded-xl p-3.5"
                    >
                      <div className="min-w-0">
                        <p className={`truncate text-[13.5px] font-semibold ${INK}`}>{place.name}</p>
                        <p className={`mt-0.5 flex items-center gap-1 truncate text-[12px] ${SUB}`}>
                          <MapPin className="h-3 w-3 shrink-0" />
                          <span>{place.area}</span>
                        </p>
                        <span className={`mt-1 inline-flex items-center gap-1.5 text-[11px] font-medium ${TEAL}`}>
                          <span className="h-1.5 w-1.5 rounded-full bg-teal-500" />
                          {place.badge} · {place.rating} ★
                        </span>
                      </div>
                      <span className={`${MONO} shrink-0 text-[12px] font-semibold tabular-nums ${TEAL}`}>
                        {place.dist}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
