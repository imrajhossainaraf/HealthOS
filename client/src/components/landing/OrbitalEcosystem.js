"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Droplet,
  Hospital,
  Pause,
  Play,
  QrCode,
  Siren,
  Sparkles,
  UsersRound,
} from "lucide-react";
import SectionHeading from "@/components/landing/SectionHeading";

const MONO = "font-landing-mono";

const MODULES = [
  {
    id: "sos-dispatch",
    short: "3-Stage SOS",
    title: "Staged Emergency SOS Dispatch",
    count: "4 core safeguards",
    summary:
      "A 3-second cancel guard prevents pocket false alarms before escalating GPS coordinates and revocable panic links across family, contacts, and responders.",
    chips: ["3s Cancel Guard", "Live GPS Pin", "Panic Token", "999 Offline Aid"],
    href: "/emergency",
    cta: "Open Emergency Hub",
    Icon: Siren,
  },
  {
    id: "medical-id",
    short: "Zero-PII Medical ID",
    title: "Privacy-First Opaque Medical ID",
    count: "4 core safeguards",
    summary:
      "Lock-screen and printable QR cards expose only blood group, allergies, and guardian contact while keeping NID, DOB, and home address strictly in your vault.",
    chips: ["Opaque QR", "Blood & Allergies", "Zero-PII Mask", "1-Tap Token Rotate"],
    href: "/login",
    cta: "Create Medical ID",
    Icon: QrCode,
  },
  {
    id: "family-circle",
    short: "Family Care Circle",
    title: "Multi-Member Family Care Circle",
    count: "4 core safeguards",
    summary:
      "Switch seamlessly between aging parents and family members in one workspace, track daily medication doses, and receive 1-tap 'I'm Okay' check-ins.",
    chips: ["Care Context Switch", "Daily Check-Ins", "Emailable Rx", "Dose Adherence"],
    href: "/login",
    cta: "Set Up Care Circle",
    Icon: UsersRound,
  },
  {
    id: "care-finder",
    short: "Live Care Finder",
    title: "Real-Time Hospitals & 24h Pharmacies",
    count: "4 core safeguards",
    summary:
      "Locate open trauma ERs, diagnostic clinics, and 24-hour medical stores nearby using live Google Places with automatic OpenStreetMap fallback.",
    chips: ["Open Now Filter", "Trauma ERs", "24h Pharmacies", "Turn-by-Turn Maps"],
    href: "/login",
    cta: "Explore Care Finder",
    Icon: Hospital,
  },
  {
    id: "blood-network",
    short: "Masked Blood Network",
    title: "Audited Community Blood Rescue",
    count: "4 core safeguards",
    summary:
      "Match verified neighborhood donors by compatible blood group with masked phone numbers, authenticated reveal logs, and a 90-day recovery shield.",
    chips: ["Verified Donors", "Masked Numbers", "Audited Reveal", "90-Day Guard"],
    href: "/login",
    cta: "Join Blood Network",
    Icon: Droplet,
  },
  {
    id: "care-vault",
    short: "Care Vault & Copilot",
    title: "Offline Care Vault & AI Rx Safety",
    count: "4 core safeguards",
    summary:
      "Scan prescriptions into structured dose schedules, flag drug-allergy conflicts automatically, and share expiring 24-hour doctor visit summaries.",
    chips: ["Offline-First Vault", "Allergy Conflict Guard", "Rx Scanner", "24h Doctor Summary"],
    href: "/login",
    cta: "Open Care Vault",
    Icon: Sparkles,
  },
];

function getCircularOffset(index, active, total) {
  let diff = index - active;
  if (diff > total / 2) diff -= total;
  if (diff < -total / 2) diff += total;
  return diff;
}

export default function OrbitalEcosystem() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovering, setHovering] = useState(false);

  const next = useCallback(() => {
    setActive((i) => (i + 1) % MODULES.length);
  }, []);

  const prev = useCallback(() => {
    setActive((i) => (i - 1 + MODULES.length) % MODULES.length);
  }, []);

  useEffect(() => {
    if (paused || hovering) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const id = window.setInterval(next, 4800);
    return () => window.clearInterval(id);
  }, [paused, hovering, next]);

  const activeModule = MODULES[active];
  const prevIndex = (active - 1 + MODULES.length) % MODULES.length;
  const nextIndex = (active + 1) % MODULES.length;
  const wheelAngle = active * -(360 / MODULES.length);

  return (
    <section id="ecosystem" className="scroll-mt-28 py-24 lg:py-32">
      <div className="mx-auto max-w-[1160px] px-4 sm:px-6">
        <SectionHeading
          accentLine="One Unified Architecture"
          mainLine="Six clinical systems moving in lockstep"
          description="Select any pillar on the orbital dial to inspect how HealthOS connects daily family routines with real-time emergency dispatch."
        />

        {/* ===== Orbital Arc Wheel + Horizontal Connector + Depth-Blurred Card Stack ===== */}
        <div
          onMouseEnter={() => setHovering(true)}
          onMouseLeave={() => setHovering(false)}
          className="gsap-orbit-stage relative mt-14 overflow-hidden rounded-[32px] border border-slate-900/[0.08] bg-white/75 px-5 py-10 shadow-[0_28px_70px_-34px_rgba(10,13,20,0.16)] backdrop-blur-2xl sm:px-8 lg:min-h-[500px] lg:px-10 lg:py-12 dark:border-white/[0.08] dark:bg-[#0c0e14]/85 dark:shadow-[0_36px_90px_-32px_rgba(0,0,0,0.92)]"
        >
          {/* Subtle architectural top specular hairline */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-teal-500/35 to-transparent dark:via-white/20"
          />

          {/* Subtle ambient radial glow centered on the orbital hub */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 -left-24 h-[440px] w-[440px] -translate-y-1/2 rounded-full opacity-55 blur-[100px] dark:opacity-35"
            style={{
              background:
                "radial-gradient(circle, rgba(20, 184, 166, 0.24), rgba(99, 102, 241, 0.14) 52%, transparent 74%)",
            }}
          />

          {/* Mobile / Tablet Compact Pillar Selector (< lg) */}
          <div className="mb-8 flex flex-wrap items-center justify-center gap-1.5 lg:hidden">
            {MODULES.map((mod, idx) => {
              const isSelected = idx === active;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => setActive(idx)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors ${
                    isSelected
                      ? "border-slate-950 bg-slate-950 text-white dark:border-teal-400/50 dark:bg-teal-500 dark:text-slate-950"
                      : "border-slate-900/10 bg-white/70 text-slate-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300"
                  }`}
                >
                  <mod.Icon className="h-3.5 w-3.5" />
                  <span>{mod.short}</span>
                </button>
              );
            })}
          </div>

          <div className="relative grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-0">
            {/* ===== Left: Sculptural Half-Orbital Arc Wheel (Desktop lg+) ===== */}
            <div className="relative hidden h-[410px] items-center lg:col-span-5 lg:flex">
              {/* Outer rotating concentric orbital dial emerging gracefully from the left edge */}
              <div className="relative -left-44 h-[380px] w-[380px] shrink-0">
                {/* Rotating subtle dashed technical ring */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full border border-slate-900/[0.09] transition-transform duration-700 ease-[cubic-bezier(0.23,1,0.32,1)] dark:border-white/[0.1]"
                  style={{
                    transform: `rotate(${wheelAngle}deg)`,
                    background:
                      "radial-gradient(circle at 50% 50%, transparent 56%, rgba(20, 184, 166, 0.05) 78%, rgba(20, 184, 166, 0.11) 100%)",
                  }}
                >
                  {/* 6 crisp orbital tick dots distributed symmetrically around the rotating ring */}
                  {MODULES.map((mod, idx) => {
                    const deg = idx * (360 / MODULES.length);
                    return (
                      <span
                        key={mod.id}
                        style={{
                          transform: `rotate(${deg}deg) translateX(190px)`,
                        }}
                        className="absolute top-1/2 left-1/2 -mt-1 -ml-1 h-2 w-2 rounded-full bg-teal-600/35 dark:bg-teal-400/40"
                      />
                    );
                  })}
                </div>

                {/* Inner luminous pearl/obsidian disc */}
                <div
                  aria-hidden="true"
                  className="absolute inset-[56px] rounded-full border border-slate-900/[0.07] bg-white/90 shadow-[inset_0_0_40px_rgba(15,23,42,0.04)] dark:border-white/[0.08] dark:bg-[#090b10]"
                />

                {/* Previous Orbital Rim Pill (Top of Arc) */}
                <button
                  type="button"
                  onClick={() => setActive(prevIndex)}
                  className="group absolute top-4 left-[236px] z-20 inline-flex items-center gap-2 rounded-full border border-slate-900/[0.09] bg-white/90 px-3.5 py-1.5 text-[12px] font-medium whitespace-nowrap text-slate-600 shadow-xs transition-[transform,border-color,color] duration-200 hover:-translate-y-0.5 hover:border-teal-600/40 hover:text-slate-950 dark:border-white/[0.1] dark:bg-[#131722] dark:text-slate-300 dark:hover:border-teal-400/40 dark:hover:text-white"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-slate-400 transition-colors group-hover:bg-teal-500" />
                  <span>{MODULES[prevIndex].short}</span>
                </button>

                {/* Active Orbital Meridian Hub (Locked on the horizontal connector) */}
                <div className="absolute top-1/2 right-[-26px] z-30 flex -translate-y-1/2 items-center">
                  <div className="relative flex h-13 w-13 items-center justify-center rounded-2xl border border-teal-500/35 bg-slate-950 text-white shadow-[0_12px_30px_-8px_rgba(12,140,128,0.55)] dark:border-teal-400/40 dark:bg-teal-500 dark:text-slate-950">
                    <activeModule.Icon className="h-5.5 w-5.5" strokeWidth={2.1} />
                  </div>
                </div>

                {/* Next Orbital Rim Pill (Bottom of Arc) */}
                <button
                  type="button"
                  onClick={() => setActive(nextIndex)}
                  className="group absolute bottom-4 left-[236px] z-20 inline-flex items-center gap-2 rounded-full border border-slate-900/[0.09] bg-white/90 px-3.5 py-1.5 text-[12px] font-medium whitespace-nowrap text-slate-600 shadow-xs transition-[transform,border-color,color] duration-200 hover:translate-y-0.5 hover:border-teal-600/40 hover:text-slate-950 dark:border-white/[0.1] dark:bg-[#131722] dark:text-slate-300 dark:hover:border-teal-400/40 dark:hover:text-white"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-slate-400 transition-colors group-hover:bg-teal-500" />
                  <span>{MODULES[nextIndex].short}</span>
                </button>
              </div>

              {/* Crisp 1px Horizontal Connector Line from Active Orbital Hub to Focal Card */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-[230px] right-0 z-10 flex -translate-y-1/2 items-center"
              >
                <div className="h-px w-full bg-gradient-to-r from-teal-600/65 via-teal-500/40 to-teal-500/65 dark:from-teal-400/75 dark:via-teal-400/35 dark:to-teal-400/75" />
                <span className="h-2 w-2 shrink-0 rounded-full bg-teal-600 dark:bg-teal-400" />
              </div>
            </div>

            {/* ===== Right: 3D Depth-Stacked Vertical Card Deck (prev blurred above, active sharp center, next blurred below) ===== */}
            <div className="relative flex min-h-[340px] items-center justify-center lg:col-span-7 lg:min-h-[410px]">
              <div className="relative h-[320px] w-full max-w-[560px] sm:h-[300px] lg:h-[380px]">
                {MODULES.map((mod, idx) => {
                  const offset = getCircularOffset(idx, active, MODULES.length);
                  const abs = Math.abs(offset);
                  const isCenter = offset === 0;

                  // Only render prev (-1), active (0), and next (+1) for ultra-clean depth stack
                  if (abs > 1) return null;

                  const translateY = isCenter ? 0 : offset * 124;
                  const scale = isCenter ? 1 : 0.91;
                  const opacity = isCenter ? 1 : 0.34;
                  const zIndex = isCenter ? 30 : 10;

                  return (
                    <div
                      key={mod.id}
                      onClick={() => {
                        if (!isCenter) setActive(idx);
                      }}
                      style={{
                        transform: `translate3d(0, ${translateY}px, 0) scale(${scale})`,
                        opacity,
                        zIndex,
                        filter: isCenter ? "none" : "blur(2.5px)",
                      }}
                      className={`absolute inset-x-0 top-1/2 -translate-y-1/2 rounded-[24px] border p-6 transition-[transform,opacity,filter,border-color] duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] sm:p-7 ${
                        isCenter
                          ? "border-slate-900/[0.12] bg-slate-950 text-white shadow-[0_28px_70px_-24px_rgba(10,13,20,0.45)] dark:border-teal-400/25 dark:bg-[#131724] dark:shadow-[0_32px_80px_-22px_rgba(0,0,0,0.92)]"
                          : "cursor-pointer border-slate-900/[0.08] bg-white/90 text-slate-900 dark:border-white/[0.08] dark:bg-[#10131d] dark:text-slate-100"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <span
                            className={`${MONO} block text-[11px] font-medium ${
                              isCenter
                                ? "text-teal-300 dark:text-teal-400"
                                : "text-slate-500 dark:text-slate-400"
                            }`}
                          >
                            {String(idx + 1).padStart(2, "0")} / {String(MODULES.length).padStart(2, "0")} · {mod.count}
                          </span>
                          <h3
                            className={`mt-1.5 font-landing-headline text-[21px] leading-[1.2] font-semibold tracking-[-0.025em] sm:text-[24px] ${
                              isCenter ? "text-white" : "text-slate-900 dark:text-white"
                            }`}
                          >
                            {mod.title}
                          </h3>
                        </div>

                        <span
                          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                            isCenter
                              ? "border-white/15 bg-white/[0.08] text-teal-300"
                              : "border-slate-900/10 bg-slate-100 text-slate-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300"
                          }`}
                        >
                          <mod.Icon className="h-4.5 w-4.5" />
                        </span>
                      </div>

                      <p
                        className={`mt-3 text-[14px] leading-[1.6] ${
                          isCenter ? "text-slate-300" : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {mod.summary}
                      </p>

                      {/* Crisp capability tag grid (inspired by Image 3's clean pill rows) */}
                      <div className="mt-5 flex flex-wrap gap-2">
                        {mod.chips.map((chip) => (
                          <span
                            key={chip}
                            className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-[12px] font-medium ${
                              isCenter
                                ? "border-white/12 bg-white/[0.07] text-slate-100"
                                : "border-slate-900/8 bg-slate-100 text-slate-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300"
                            }`}
                          >
                            {chip}
                          </span>
                        ))}
                      </div>

                      {isCenter && (
                        <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4">
                          <Link
                            href={mod.href}
                            className="inline-flex items-center gap-1 text-[13px] font-medium text-teal-300 transition-colors hover:text-teal-200"
                          >
                            <span>{mod.cta}</span>
                            <ChevronRight className="h-4 w-4" />
                          </Link>

                          <span className={`${MONO} text-[11px] text-slate-400`}>
                            HealthOS Core Graph
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Minimal Bottom Control Bar */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-slate-900/[0.07] pt-5 dark:border-white/[0.07]">
            <div className="flex items-center gap-1.5">
              {MODULES.map((mod, idx) => (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => setActive(idx)}
                  aria-label={`Select ${mod.title}`}
                  aria-current={idx === active ? "true" : undefined}
                  className={`h-1.5 rounded-full transition-[width,background-color] duration-300 ${
                    idx === active
                      ? "w-8 bg-slate-950 dark:bg-teal-400"
                      : "w-1.5 bg-slate-300 hover:bg-slate-500 dark:bg-white/20 dark:hover:bg-white/40"
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPaused((v) => !v)}
                aria-pressed={paused}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-slate-900/10 px-3 text-[12px] font-medium text-slate-600 transition-colors hover:text-slate-950 dark:border-white/10 dark:text-slate-300 dark:hover:text-white"
              >
                {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                <span>{paused ? "Play" : "Auto"}</span>
              </button>
              <button
                type="button"
                onClick={prev}
                aria-label="Previous module"
                className="inline-grid h-8 w-8 place-items-center rounded-full border border-slate-900/10 text-slate-700 transition-colors hover:bg-slate-950/[0.05] dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.07]"
              >
                <ChevronUp className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={next}
                aria-label="Next module"
                className="inline-grid h-8 w-8 place-items-center rounded-full border border-slate-900/10 text-slate-700 transition-colors hover:bg-slate-950/[0.05] dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.07]"
              >
                <ChevronDown className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
