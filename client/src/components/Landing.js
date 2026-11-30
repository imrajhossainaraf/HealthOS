"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  BadgeCheck,
  CheckCircle2,
  ClipboardCheck,
  Droplet,
  EyeOff,
  HeartPulse,
  Hospital,
  Mail,
  MapPin,
  Pill,
  QrCode,
  ShieldCheck,
  Siren,
  Timer,
  Zap,
} from "lucide-react";
import { waitlistApi } from "@/lib/api";
import ThemeToggle from "@/components/ThemeToggle";

const INK = "text-slate-900 dark:text-slate-50";
const SUB = "text-slate-600 dark:text-slate-400";
const TEAL = "text-teal-700 dark:text-teal-400";
const ROSE = "text-rose-700 dark:text-rose-400";
const SKY = "text-sky-700 dark:text-sky-400";
const MONO = "font-landing-mono";

const NAV_LINKS = [
  { href: "#workflows", label: "Workflows" },
  { href: "#for-families", label: "For Families" },
  { href: "#care-finder", label: "Care Finder" },
  { href: "#organizations", label: "Organizations" },
];

const PREVIEW_TABS = [
  { id: "medical-id", label: "Smart Medical ID" },
  { id: "sos", label: "3-Stage SOS" },
  { id: "care-finder", label: "Care Finder" },
];

const CAPABILITIES = [
  {
    tag: "Stage 1–3",
    title: "3-Stage SOS",
    desc: "Escalates from family to contacts to nearby responders.",
    Icon: Siren,
    chip: "bg-rose-500/10 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400",
  },
  {
    tag: "Zero-PII",
    title: "Privacy-First QR",
    desc: "Opaque tokens keep NID, DOB, and home address private.",
    Icon: QrCode,
    chip: "bg-teal-500/10 text-teal-700 dark:bg-teal-500/15 dark:text-teal-400",
  },
  {
    tag: "Live Maps",
    title: "Live Google Places",
    desc: "Real-time hospitals, clinics, and 24h pharmacies nearby.",
    Icon: Pill,
    chip: "bg-sky-500/10 text-sky-700 dark:bg-sky-500/15 dark:text-sky-400",
  },
  {
    tag: "Audited",
    title: "Masked Blood Network",
    desc: "Verified donors with audited on-demand contact reveal.",
    Icon: Droplet,
    chip: "bg-rose-500/10 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400",
  },
];

function handleGlassMove(e) {
  const el = e.currentTarget;
  const r = el.getBoundingClientRect();
  el.style.setProperty("--mx", `${e.clientX - r.left}px`);
  el.style.setProperty("--my", `${e.clientY - r.top}px`);
}

export default function Landing() {
  const [previewTab, setPreviewTab] = useState("medical-id");
  const [scrolled, setScrolled] = useState(false);

  // Workflow 2: interactive 3-second SOS cancel countdown demo
  const [sosPhase, setSosPhase] = useState("idle"); // idle | arming | cancelled | dispatched
  const [tenthsLeft, setTenthsLeft] = useState(30);
  const sosIntervalRef = useRef(null);

  // Workflow 3: audited donor phone reveal demo
  const [donorRevealed, setDonorRevealed] = useState(false);

  // Organizations early-access waitlist form
  const [orgForm, setOrgForm] = useState({ organization: "", orgType: "clinic", email: "" });
  const [orgState, setOrgState] = useState({ busy: false, done: false, error: "" });

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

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

  const handleWaitlist = async (e) => {
    e.preventDefault();
    setOrgState({ busy: true, done: false, error: "" });
    try {
      await waitlistApi.join({
        organization: orgForm.organization.trim(),
        orgType: orgForm.orgType,
        email: orgForm.email.trim(),
      });
      setOrgState({ busy: false, done: true, error: "" });
      setOrgForm({ organization: "", orgType: "clinic", email: "" });
    } catch (err) {
      setOrgState({
        busy: false,
        done: false,
        error: err?.message || "Could not submit request. Please verify details.",
      });
    }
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
    sosPhase === "arming" ? "Cancel SOS" : sosPhase === "dispatched" ? "Reset Demo" : "Test Countdown";

  const inputCls = `w-full rounded-xl border border-slate-200/80 bg-white/75 px-4 py-3 text-[15px] ${INK} placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:outline-none dark:border-white/10 dark:bg-white/[0.04] dark:placeholder:text-slate-500 dark:focus:border-teal-400 dark:focus:bg-[#161c28]`;

  return (
    <div className={`min-h-screen overflow-x-clip font-landing-body ${INK} selection:bg-teal-500/20`}>
      {/* Floating Blurred Navbar (sticky element has NO transform so backdrop-filter works natively) */}
      <header className="sticky top-3 z-50 px-4 sm:px-6">
        <div
          className={`nav-glass mx-auto flex h-[60px] items-center justify-between gap-3 rounded-2xl px-4 transition-[max-width,box-shadow] duration-300 sm:px-5 ${
            scrolled ? "max-w-[1040px]" : "max-w-[1140px]"
          }`}
        >
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-teal-700 text-white shadow-sm">
              <HeartPulse className="h-4 w-4" strokeWidth={2.2} />
            </span>
            <span className={`font-landing-headline text-[18px] font-bold tracking-tight ${INK}`}>
              HealthOS
            </span>
          </Link>

          <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className={`rounded-lg px-3 py-1.5 text-[13.5px] font-medium transition-colors duration-150 hover:bg-slate-900/5 hover:text-teal-700 dark:hover:bg-white/6 dark:hover:text-teal-300 ${SUB}`}
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle />
            <Link
              href="/login"
              className={`lg-btn lg-btn-glass hidden px-3.5 py-2 text-[13.5px] sm:inline-flex ${INK}`}
            >
              Sign in
            </Link>
            <Link href="/login" className="lg-btn lg-btn-primary px-4 py-2 text-[13.5px]">
              Start Free
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* ===== Hero ===== */}
        <section className="pt-12 pb-16 lg:pt-16 lg:pb-24">
          <div className="mx-auto grid max-w-[1140px] grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12">
            {/* Hero Copy */}
            <div className="animate-enter min-w-0 flex flex-col items-start gap-5 lg:col-span-6">
              <div className="lg-tile inline-flex items-center gap-2 rounded-full px-3.5 py-1.5">
                <ShieldCheck className={`h-3.5 w-3.5 ${TEAL}`} />
                <span className={`text-[12px] font-semibold tracking-wide ${TEAL}`}>
                  Free Early Access · Privacy-First
                </span>
              </div>

              <h1
                className={`font-landing-headline text-[34px] leading-[1.12] font-extrabold tracking-[-0.03em] text-balance sm:text-[46px] lg:text-[48px] ${INK}`}
              >
                Your family’s{" "}
                <span className="bg-gradient-to-r from-teal-700 to-teal-500 bg-clip-text text-transparent dark:from-teal-400 dark:to-teal-200">
                  medical memory
                </span>{" "}
                — and lifeline when seconds matter.
              </h1>

              <p className={`max-w-[54ch] text-[17px] leading-[1.65] text-pretty ${SUB}`}>
                Keep prescriptions, blood groups, and emergency contacts organized every day —
                backed by staged SOS dispatch, real-time nearby hospitals and pharmacies, and
                verified blood donors.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link href="/login" className="lg-btn lg-btn-primary px-6 py-3 text-[14px]">
                  Create Free Account
                </Link>
                <Link href="/emergency" className="lg-btn lg-btn-danger px-6 py-3 text-[14px]">
                  <Siren className="h-4 w-4" />
                  Emergency 999 &amp; First Aid
                </Link>
              </div>

              <p className={`flex items-center gap-2 text-[13px] leading-[1.5] ${SUB}`}>
                <Zap className={`h-4 w-4 shrink-0 ${TEAL}`} />
                <span>
                  100% free during launch · No sign-up required to call 999 or read offline First
                  Aid protocols.
                </span>
              </p>
            </div>

            {/* Hero Interactive Preview */}
            <div className="animate-enter-delay-1 min-w-0 lg:col-span-6">
              <div
                onPointerMove={handleGlassMove}
                className="lg-surface lg-glow rounded-3xl p-4 sm:p-5"
              >
                <div className="flex flex-col gap-3.5">
                  {/* Overflow-safe tab bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div
                      role="tablist"
                      aria-label="Interactive preview modes"
                      className="lg-tile inline-flex max-w-full flex-wrap items-center gap-1 rounded-full p-1"
                    >
                      {PREVIEW_TABS.map((tab) => {
                        const selected = previewTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            role="tab"
                            type="button"
                            aria-selected={selected}
                            tabIndex={selected ? 0 : -1}
                            onClick={() => setPreviewTab(tab.id)}
                            className={`rounded-full px-3 py-1.5 text-[12px] font-semibold whitespace-nowrap transition-all duration-200 ${
                              selected
                                ? `bg-white shadow-xs dark:bg-white/12 ${TEAL}`
                                : `${SUB} hover:text-slate-900 dark:hover:text-slate-100`
                            }`}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>

                    <span className={`${MONO} text-[11px] font-medium ${SUB}`}>
                      Interactive preview
                    </span>
                  </div>

                  <div
                    key={previewTab}
                    role="tabpanel"
                    className="lg-inner animate-tab-enter overflow-hidden rounded-2xl"
                  >
                    {previewTab === "medical-id" && <MedicalIdPanel />}
                    {previewTab === "sos" && <SosPanel />}
                    {previewTab === "care-finder" && <CareFinderPanel />}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ===== Capabilities ===== */}
        <section className="py-8">
          <div className="mx-auto max-w-[1140px] px-4 sm:px-6">
            <div className="grid grid-cols-1 items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {CAPABILITIES.map((item, idx) => (
                <Reveal key={item.title} delayMs={idx * 65}>
                  <article
                    onPointerMove={handleGlassMove}
                    className="lg-surface lg-interactive flex h-full flex-col gap-4 rounded-2xl p-5 sm:p-6"
                  >
                    <header className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.chip}`}
                      >
                        <item.Icon className="h-5 w-5" />
                      </span>
                      <span className={`${MONO} text-[11px] font-medium ${SUB}`}>{item.tag}</span>
                    </header>
                    <div className="flex flex-col gap-1">
                      <h2 className={`font-landing-headline text-[16px] leading-[22px] font-bold ${INK}`}>
                        {item.title}
                      </h2>
                      <p className={`text-[13px] leading-[20px] text-pretty ${SUB}`}>{item.desc}</p>
                    </div>
                  </article>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ===== Core Workflows ===== */}
        <section id="workflows" className="py-16 lg:py-20">
          <div className="mx-auto flex max-w-[1140px] flex-col gap-8 px-4 sm:px-6">
            <Reveal>
              <div className="flex max-w-2xl flex-col gap-2">
                <span className={`text-[12px] font-semibold tracking-wider uppercase ${TEAL}`}>
                  Core Workflows
                </span>
                <h2
                  className={`font-landing-headline text-[26px] leading-[1.2] font-bold text-balance sm:text-[34px] ${INK}`}
                >
                  Built for daily family care, ready for emergencies
                </h2>
                <p className={`text-[16.5px] leading-[1.6] text-pretty ${SUB}`}>
                  Every feature works together — no disconnected wellness bloat, no fake demo
                  data.
                </p>
              </div>
            </Reveal>

            {/* Workflow 1 */}
            <Reveal>
              <div
                id="for-families"
                onPointerMove={handleGlassMove}
                className="lg-surface lg-glow grid grid-cols-1 items-center gap-8 rounded-3xl p-6 lg:grid-cols-12 lg:p-8"
              >
                <div className="min-w-0 flex flex-col gap-4 lg:col-span-6">
                  <h3 className={`font-landing-headline text-[23px] leading-[1.25] font-bold ${INK}`}>
                    Peace of Mind From Anywhere
                  </h3>
                  <p className={`max-w-prose text-[15px] leading-[1.65] text-pretty ${SUB}`}>
                    Manage aging parents’ medications, allergies, and risk indicators in one place —
                    whether you live in the same home or abroad.
                  </p>
                  <ul className="flex flex-col gap-2.5 pt-1">
                    <CheckItem tone={TEAL}>Emailable Rx medicine schedules &amp; safety checks</CheckItem>
                    <CheckItem tone={TEAL}>Per-member printable &amp; lock-screen emergency cards</CheckItem>
                    <CheckItem tone={TEAL}>1-tap &ldquo;I&apos;m Okay&rdquo; daily Care Circle check-ins</CheckItem>
                  </ul>
                </div>
                <ImageCard
                  src="/images/workflow-family.jpg"
                  alt="Adult daughter reviewing daily medication schedules with her elderly father"
                  caption="Family Care Circle"
                  Icon={HeartPulse}
                  className="lg:col-span-6"
                />
              </div>
            </Reveal>

            {/* Workflow 2 */}
            <Reveal delayMs={50}>
              <div
                onPointerMove={handleGlassMove}
                className="lg-surface lg-glow grid grid-cols-1 items-center gap-8 rounded-3xl p-6 lg:grid-cols-12 lg:p-8"
              >
                <div className="order-2 min-w-0 lg:order-1 lg:col-span-6">
                  <div className="lg-inner flex flex-col gap-4 rounded-2xl p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-full bg-rose-600 text-white ${
                            sosPhase === "arming" ? "animate-pulse-crimson" : ""
                          }`}
                        >
                          <Timer className="h-4 w-4" />
                        </span>
                        <span className={`text-[15px] font-semibold ${INK}`}>
                          3-Second Cancel Countdown
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleSosDemo}
                        className="lg-btn lg-btn-danger px-3.5 py-2 text-[12px]"
                      >
                        {sosButtonLabel}
                      </button>
                    </div>

                    <div className="lg-tile relative overflow-hidden rounded-xl p-4">
                      <div
                        className="absolute bottom-0 left-0 h-0.5 bg-rose-500 transition-all duration-100"
                        style={{
                          width:
                            sosPhase === "arming"
                              ? `${((30 - tenthsLeft) / 30) * 100}%`
                              : sosPhase === "dispatched"
                              ? "100%"
                              : "0%",
                        }}
                      />
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className={`block text-[11px] font-semibold ${SUB}`}>
                            Incident Timeline
                          </span>
                          <span className={`${MONO} block truncate text-[13px] font-medium tabular-nums ${INK}`}>
                            {sosStatusText}
                          </span>
                        </div>
                        <span
                          className={`font-landing-headline shrink-0 text-[24px] font-bold tabular-nums ${ROSE}`}
                        >
                          {(tenthsLeft / 10).toFixed(1)}s
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-0.5">
                      {[
                        { s: "Stage 1", n: "Family", tone: ROSE, on: sosPhase === "dispatched" },
                        { s: "Stage 2", n: "Contacts", tone: SKY, on: false },
                        { s: "Stage 3", n: "Responders", tone: TEAL, on: false },
                      ].map((st) => (
                        <div
                          key={st.s}
                          className={`rounded-xl border p-2.5 text-center transition-colors duration-300 ${
                            st.on
                              ? "border-rose-500/45 bg-rose-500/10"
                              : "border-slate-200/70 bg-white/60 dark:border-white/10 dark:bg-white/[0.03]"
                          }`}
                        >
                          <span className={`${MONO} block text-[11px] ${st.tone}`}>{st.s}</span>
                          <span className={`text-[11px] font-semibold ${INK}`}>{st.n}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="order-1 min-w-0 flex flex-col gap-4 lg:order-2 lg:col-span-6">
                  <h3 className={`font-landing-headline text-[23px] leading-[1.25] font-bold ${INK}`}>
                    Seconds-Matter SOS Dispatch
                  </h3>
                  <p className={`max-w-prose text-[15px] leading-[1.65] text-pretty ${SUB}`}>
                    A 3-second cancel countdown prevents pocket false alarms before triggering
                    staged alerts with live GPS and revocable panic links.
                  </p>
                  <ul className="flex flex-col gap-2.5 pt-1">
                    <CheckItem tone={ROSE}>Immediate incident timeline logging</CheckItem>
                    <CheckItem tone={ROSE}>Confirmation-gated panic tokens</CheckItem>
                  </ul>
                </div>
              </div>
            </Reveal>

            {/* Workflow 3 */}
            <Reveal delayMs={50}>
              <div
                id="care-finder"
                onPointerMove={handleGlassMove}
                className="lg-surface lg-glow grid grid-cols-1 items-center gap-8 rounded-3xl p-6 lg:grid-cols-12 lg:p-8"
              >
                <div className="min-w-0 flex flex-col gap-4 lg:col-span-6">
                  <h3 className={`font-landing-headline text-[23px] leading-[1.25] font-bold ${INK}`}>
                    Real-Time Local Care &amp; Blood Rescue
                  </h3>
                  <p className={`max-w-prose text-[15px] leading-[1.65] text-pretty ${SUB}`}>
                    Locate live hospitals, clinics, and medical stores anywhere, or connect with
                    blood donors whose phone numbers stay masked until needed.
                  </p>
                  <ul className="flex flex-col gap-2.5 pt-1">
                    <CheckItem tone={SKY}>Open Now, ratings &amp; turn-by-turn maps</CheckItem>
                    <CheckItem tone={SKY}>Audited donor phone reveal &amp; 90-day recovery guard</CheckItem>
                  </ul>

                  <div className="lg-inner mt-1 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`rounded-lg bg-rose-500/12 px-2.5 py-1 font-landing-headline text-[14px] font-bold tabular-nums ${ROSE}`}
                      >
                        O+
                      </span>
                      <div className="min-w-0">
                        <span className={`block truncate text-[14.5px] font-semibold ${INK}`}>
                          Verified Donor · Dhanmondi
                        </span>
                        <span className={`${MONO} block truncate text-[11px] font-medium tabular-nums ${SUB}`}>
                          {donorRevealed ? "+880 1714-882984 (Audit logged)" : "+880 17XX-XXXX84"}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDonorRevealed((v) => !v)}
                      className={`lg-btn lg-btn-glass px-3.5 py-2 text-[12px] ${TEAL}`}
                    >
                      {donorRevealed ? "Mask Number" : "Audited Reveal"}
                    </button>
                  </div>
                </div>

                <ImageCard
                  src="/images/workflow-clinic.jpg"
                  alt="Modern bright medical clinic and 24-hour pharmacy reception"
                  caption="Clinics & 24h Pharmacies"
                  Icon={Hospital}
                  className="lg:col-span-6"
                />
              </div>
            </Reveal>
          </div>
        </section>

        {/* ===== Organizations ===== */}
        <section id="organizations" className="py-16 lg:py-20">
          <div className="mx-auto grid max-w-[1140px] grid-cols-1 items-start gap-8 px-4 sm:px-6 lg:grid-cols-12">
            <Reveal className="min-w-0 flex flex-col gap-4 lg:col-span-6">
              <span className={`text-[12px] font-semibold tracking-wider uppercase ${TEAL}`}>
                HealthOS for Organizations
              </span>
              <h2
                className={`font-landing-headline text-[26px] leading-[1.2] font-bold text-balance sm:text-[34px] ${INK}`}
              >
                Deploy HealthOS for your campus, clinic, or workplace
              </h2>
              <p className={`max-w-prose text-[16.5px] leading-[1.6] text-pretty ${SUB}`}>
                Dedicated workspaces for universities, hospitals, factories, and residential
                communities — routing SOS alerts to your internal medical or security team first,
                with bulk member QR cards and SLA logs.
              </p>
              <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-3">
                {[
                  { Icon: Activity, label: "Internal SOS Routing" },
                  { Icon: BadgeCheck, label: "Bulk QR Cards" },
                  { Icon: ClipboardCheck, label: "Audited SLA Logs" },
                ].map(({ Icon, label }) => (
                  <div
                    key={label}
                    onPointerMove={handleGlassMove}
                    className="lg-surface lg-interactive rounded-2xl p-4"
                  >
                    <Icon className={`mb-1.5 h-5 w-5 ${TEAL}`} />
                    <span className={`block text-[12px] font-semibold ${INK}`}>{label}</span>
                  </div>
                ))}
              </div>
            </Reveal>

            <Reveal delayMs={80} className="min-w-0 lg:col-span-6">
              <form
                onSubmit={handleWaitlist}
                className="lg-surface flex flex-col gap-4 rounded-3xl p-6 lg:p-8"
              >
                <label className="flex flex-col gap-1.5">
                  <span className={`text-[12px] font-semibold ${INK}`}>Organization name</span>
                  <input
                    type="text"
                    required
                    minLength={2}
                    placeholder="e.g. Dhaka Central University"
                    value={orgForm.organization}
                    onChange={(e) => setOrgForm((f) => ({ ...f, organization: e.target.value }))}
                    className={inputCls}
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className={`text-[12px] font-semibold ${INK}`}>Type</span>
                  <select
                    value={orgForm.orgType}
                    onChange={(e) => setOrgForm((f) => ({ ...f, orgType: e.target.value }))}
                    className={inputCls}
                  >
                    <option value="clinic" className="bg-white text-slate-900 dark:bg-[#111620] dark:text-slate-100">
                      Clinic / Diagnostic Center
                    </option>
                    <option value="hospital" className="bg-white text-slate-900 dark:bg-[#111620] dark:text-slate-100">
                      Hospital
                    </option>
                    <option value="campus" className="bg-white text-slate-900 dark:bg-[#111620] dark:text-slate-100">
                      University / Campus
                    </option>
                    <option value="workplace" className="bg-white text-slate-900 dark:bg-[#111620] dark:text-slate-100">
                      Factory / Corporate Office
                    </option>
                    <option value="community" className="bg-white text-slate-900 dark:bg-[#111620] dark:text-slate-100">
                      Gated Community / NGO
                    </option>
                    <option value="other" className="bg-white text-slate-900 dark:bg-[#111620] dark:text-slate-100">
                      Other Organization
                    </option>
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className={`text-[12px] font-semibold ${INK}`}>Work email</span>
                  <div className="relative flex items-center">
                    <Mail className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" />
                    <input
                      type="email"
                      required
                      inputMode="email"
                      placeholder="safety@organization.org"
                      value={orgForm.email}
                      onChange={(e) => setOrgForm((f) => ({ ...f, email: e.target.value }))}
                      className={`${inputCls} pl-10`}
                    />
                  </div>
                </label>

                {orgState.error && (
                  <p className="rounded-xl bg-rose-500/12 px-3 py-2 text-[13px] font-medium text-rose-700 dark:text-rose-400">
                    {orgState.error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={orgState.busy}
                  className="lg-btn lg-btn-primary mt-1 w-full px-6 py-3.5 text-[14px] disabled:opacity-60"
                >
                  {orgState.busy ? "Submitting…" : "Request Organization Early Access"}
                </button>

                {orgState.done && (
                  <p role="status" className={`text-center text-[13px] font-medium ${TEAL}`}>
                    Request received — we saved your workspace interest and will send onboarding
                    details to your work email.
                  </p>
                )}
              </form>
            </Reveal>
          </div>
        </section>
      </main>

      {/* ===== Footer ===== */}
      <footer className="px-4 pb-8 sm:px-6">
        <div className="lg-surface mx-auto flex max-w-[1140px] flex-col items-center justify-between gap-4 rounded-2xl px-6 py-5 sm:flex-row">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-teal-600 to-teal-700 text-white">
              <HeartPulse className="h-4 w-4" strokeWidth={2.2} />
            </span>
            <span className={`font-landing-headline text-[15px] font-bold ${INK}`}>HealthOS</span>
          </div>
          <p className={`text-center text-[13px] sm:text-right ${SUB}`}>
            Informational only — always consult a qualified doctor · Emergency: 999
          </p>
        </div>
      </footer>
    </div>
  );
}

/* ===================== Sub-components ===================== */

function CheckItem({ tone, children }) {
  return (
    <li className={`flex items-center gap-2.5 text-[14.5px] ${INK}`}>
      <CheckCircle2 className={`h-4.5 w-4.5 shrink-0 ${tone}`} />
      <span>{children}</span>
    </li>
  );
}

function ImageCard({ src, alt, caption, Icon, className = "" }) {
  return (
    <div
      className={`group relative min-w-0 overflow-hidden rounded-2xl border border-slate-200/70 shadow-lg dark:border-white/10 ${className}`}
    >
      <Image
        src={src}
        alt={alt}
        width={960}
        height={540}
        className="h-72 w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] md:h-80"
      />
      <div className="nav-glass absolute bottom-3 left-3 flex items-center gap-2 rounded-full px-3.5 py-1.5">
        <Icon className={`h-3.5 w-3.5 ${TEAL}`} />
        <span className={`text-[12px] font-semibold ${INK}`}>{caption}</span>
      </div>
    </div>
  );
}

function MedicalIdPanel() {
  return (
    <>
      <div className="h-1 w-full bg-gradient-to-r from-teal-600 to-teal-400" />
      <div className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 pb-3 dark:border-white/10">
          <div className="flex items-center gap-1.5">
            <BadgeCheck className={`h-4 w-4 ${TEAL}`} />
            <span className={`text-[12px] font-semibold ${TEAL}`}>
              HealthOS · Emergency Medical ID
            </span>
          </div>
          <span className="animate-pulse-teal inline-flex shrink-0 items-center gap-1 rounded-full bg-teal-500/12 px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap text-teal-700 dark:text-teal-300">
            <QrCode className="h-3 w-3" />
            QR Active
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <Image
              src="/images/avatar-rahim.jpg"
              alt="Rahim Chowdhury portrait"
              width={56}
              height={56}
              priority
              className="h-14 w-14 shrink-0 rounded-full border border-slate-200/80 object-cover shadow-xs dark:border-white/15"
            />
            <div className="min-w-0">
              <h2 className={`truncate font-landing-headline text-[19px] leading-[24px] font-bold ${INK}`}>
                Rahim Chowdhury
              </h2>
              <p className={`flex items-center gap-1 text-[13px] ${SUB}`}>
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                Dhanmondi, Dhaka
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-center justify-center rounded-xl bg-rose-500/12 px-3 py-1.5">
            <span className={`text-[10px] font-semibold uppercase ${ROSE}`}>Blood</span>
            <span className={`font-landing-headline text-[20px] leading-[22px] font-extrabold tabular-nums ${ROSE}`}>
              O+
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="lg-tile rounded-xl p-3">
            <span className={`block text-[11px] font-semibold ${ROSE}`}>Critical Allergies</span>
            <span className={`mt-0.5 block text-[14.5px] font-semibold ${INK}`}>Penicillin, Sulfa</span>
          </div>
          <div className="lg-tile rounded-xl p-3">
            <span className={`block text-[11px] font-semibold ${SUB}`}>NID, DOB &amp; Address</span>
            <span className={`mt-0.5 flex items-center gap-1 text-[14.5px] font-semibold ${TEAL}`}>
              <EyeOff className="h-4 w-4 shrink-0" />
              Hidden from QR
            </span>
          </div>
        </div>

        <div className="lg-tile flex items-center justify-between gap-4 rounded-xl p-3">
          <div className="min-w-0">
            <span className={`block text-[11px] font-semibold ${SUB}`}>ICE · Guardian (Spouse)</span>
            <span className={`${MONO} block truncate text-[13px] font-medium tabular-nums ${INK}`}>
              +880 17XX-XXXXXX
            </span>
          </div>
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-white p-1"
            aria-label="Opaque QR preview"
          >
            <MiniQrSvg />
          </div>
        </div>
      </div>
    </>
  );
}

function SosPanel() {
  return (
    <div className="flex flex-col gap-3.5 p-5">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 pb-3 dark:border-white/10">
        <div className="flex items-center gap-1.5">
          <Siren className={`h-4 w-4 ${ROSE}`} />
          <span className={`text-[12px] font-semibold ${ROSE}`}>3-Stage SOS Dispatch</span>
        </div>
        <span className={`${MONO} text-[11px] font-medium tabular-nums ${SUB}`}>GPS · 23.7461° N</span>
      </div>

      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 p-3">
          <div className="flex items-center gap-2.5">
            <span className={`animate-pulse-crimson inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-rose-600 text-[11px] text-white ${MONO}`}>
              1
            </span>
            <div>
              <p className={`text-[14.5px] font-semibold ${INK}`}>Family &amp; Primary Guardian</p>
              <p className={`text-[12.5px] ${SUB}`}>Instant push + email with live GPS</p>
            </div>
          </div>
          <span className={`${MONO} text-[11px] font-medium tabular-nums ${ROSE}`}>00:03</span>
        </div>

        <div className="lg-tile flex items-center justify-between rounded-xl p-3">
          <div className="flex items-center gap-2.5">
            <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-600 text-[11px] text-white ${MONO}`}>
              2
            </span>
            <div>
              <p className={`text-[14.5px] font-semibold ${INK}`}>Emergency Contacts</p>
              <p className={`text-[12.5px] ${SUB}`}>Escalates if unacknowledged after 45s</p>
            </div>
          </div>
          <span className={`${MONO} text-[11px] tabular-nums ${SUB}`}>+45s</span>
        </div>

        <div className="lg-tile flex items-center justify-between rounded-xl p-3">
          <div className="flex items-center gap-2.5">
            <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-600 text-[11px] text-white ${MONO}`}>
              3
            </span>
            <div>
              <p className={`text-[14.5px] font-semibold ${INK}`}>Nearby Responders &amp; Org Team</p>
              <p className={`text-[12.5px] ${SUB}`}>Shares revocable panic token link</p>
            </div>
          </div>
          <span className={`${MONO} text-[11px] tabular-nums ${SUB}`}>+90s</span>
        </div>
      </div>
    </div>
  );
}

function CareFinderPanel() {
  const places = [
    { name: "Labaid Specialized Hospital", meta: "Road 4, Dhanmondi · 4.6 ★ · Emergency 24h", dist: "0.6 km" },
    { name: "Popular Diagnostic Centre", meta: "Road 2, Dhanmondi · 4.5 ★ · Open Now", dist: "0.9 km" },
    { name: "Tamanna Pharmacy 24h", meta: "Satmasjid Road · 4.7 ★ · 24h Medical Store", dist: "1.1 km" },
  ];
  return (
    <div className="flex flex-col gap-3.5 p-5">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 pb-3 dark:border-white/10">
        <div className="flex items-center gap-1.5">
          <Hospital className={`h-4 w-4 ${SKY}`} />
          <span className={`text-[12px] font-semibold ${SKY}`}>Live Google Places · Dhanmondi</span>
        </div>
        <span className={`inline-flex shrink-0 items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap ${TEAL}`}>
          <span className="animate-pulse-teal h-1.5 w-1.5 rounded-full bg-teal-500" />
          Open Now
        </span>
      </div>

      <div className="flex flex-col gap-2.5">
        {places.map((place) => (
          <div key={place.name} className="lg-tile flex items-center justify-between gap-2 rounded-xl p-3">
            <div className="min-w-0">
              <p className={`truncate text-[14.5px] font-semibold ${INK}`}>{place.name}</p>
              <p className={`truncate text-[12.5px] ${SUB}`}>{place.meta}</p>
            </div>
            <span className={`${MONO} shrink-0 text-[11px] font-medium tabular-nums ${TEAL}`}>
              {place.dist}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Reveal({ children, delayMs = 0, className = "" }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      queueMicrotask(() => setVisible(true));
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { threshold: 0.08 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delayMs}ms` }}
      className={`transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        visible ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
      } ${className}`}
    >
      {children}
    </div>
  );
}

function MiniQrSvg() {
  return (
    <svg viewBox="0 0 32 32" className="h-full w-full text-slate-900" fill="currentColor" aria-hidden="true">
      <rect x="2" y="2" width="10" height="10" rx="1.5" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <rect x="5.5" y="5.5" width="3" height="3" />
      <rect x="20" y="2" width="10" height="10" rx="1.5" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <rect x="23.5" y="5.5" width="3" height="3" />
      <rect x="2" y="20" width="10" height="10" rx="1.5" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <rect x="5.5" y="23.5" width="3" height="3" />
      <rect x="15" y="4" width="2.5" height="2.5" />
      <rect x="15" y="9" width="2.5" height="5" />
      <rect x="4" y="15" width="5" height="2.5" />
      <rect x="12" y="15" width="5" height="2.5" />
      <rect x="20" y="15" width="4" height="2.5" />
      <rect x="26" y="15" width="4" height="2.5" />
      <rect x="15" y="20" width="2.5" height="6" />
      <rect x="20" y="21" width="5" height="3" />
      <rect x="27" y="20" width="3" height="5" />
      <rect x="20" y="27" width="4" height="3" />
      <rect x="26" y="27" width="4" height="3" />
    </svg>
  );
}
