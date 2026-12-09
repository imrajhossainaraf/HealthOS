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
    mobileShort: "3-Stage SOS",
    title: "Staged Emergency SOS Dispatch",
    count: "4 core safeguards",
    summary:
      "A 3-second cancel guard prevents pocket false alarms before escalating GPS coordinates and revocable panic links across family, contacts, and responders.",
    chips: ["3s Cancel Guard", "Live GPS Pin", "Panic Token", "999 Offline Aid"],
    href: "/emergency",
    cta: "Open Emergency Hub",
    Icon: Siren,
    activeBg:
      "radial-gradient(120% 100% at 0% 0%, rgba(244, 63, 94, 0.34) 0%, transparent 55%), radial-gradient(95% 90% at 100% 100%, rgba(99, 102, 241, 0.32) 0%, transparent 58%), linear-gradient(135deg, #270e1e 0%, #17122a 52%, #0f162a 100%)",
    ghostBgLight:
      "linear-gradient(135deg, rgba(255, 241, 244, 0.94) 0%, rgba(238, 240, 255, 0.92) 100%)",
    ghostBgDark:
      "linear-gradient(135deg, rgba(46, 18, 34, 0.9) 0%, rgba(22, 20, 44, 0.88) 100%)",
    hubBg: "linear-gradient(135deg, #e11d48 0%, #7c3aed 100%)",
    connectorBg: "linear-gradient(90deg, rgba(244, 63, 94, 0.85), rgba(129, 140, 248, 0.85))",
    ambientGlow:
      "radial-gradient(circle, rgba(244, 63, 94, 0.28), rgba(99, 102, 241, 0.2) 52%, transparent 74%)",
    accentText: "text-rose-300",
    dotColor: "#f43f5e",
    borderColor: "rgba(251, 113, 133, 0.32)",
    chipClass: "border-rose-300/20 bg-rose-400/12 text-rose-100",
  },
  {
    id: "medical-id",
    short: "Zero-PII Medical ID",
    mobileShort: "Medical ID",
    title: "Privacy-First Opaque Medical ID",
    count: "4 core safeguards",
    summary:
      "Lock-screen and printable QR cards expose only blood group, allergies, and guardian contact while keeping NID, DOB, and home address strictly in your vault.",
    chips: ["Opaque QR", "Blood & Allergies", "Zero-PII Mask", "1-Tap Token Rotate"],
    href: "/login",
    cta: "Create Medical ID",
    Icon: QrCode,
    activeBg:
      "radial-gradient(120% 100% at 0% 0%, rgba(20, 184, 166, 0.36) 0%, transparent 56%), radial-gradient(95% 90% at 100% 100%, rgba(56, 189, 248, 0.3) 0%, transparent 58%), linear-gradient(135deg, #0a292b 0%, #0d1d34 52%, #13162c 100%)",
    ghostBgLight:
      "linear-gradient(135deg, rgba(235, 253, 250, 0.94) 0%, rgba(236, 246, 255, 0.92) 100%)",
    ghostBgDark:
      "linear-gradient(135deg, rgba(13, 44, 46, 0.9) 0%, rgba(16, 30, 54, 0.88) 100%)",
    hubBg: "linear-gradient(135deg, #0d9488 0%, #0284c7 100%)",
    connectorBg: "linear-gradient(90deg, rgba(20, 184, 166, 0.9), rgba(56, 189, 248, 0.85))",
    ambientGlow:
      "radial-gradient(circle, rgba(20, 184, 166, 0.3), rgba(56, 189, 248, 0.2) 52%, transparent 74%)",
    accentText: "text-teal-300",
    dotColor: "#14b8a6",
    borderColor: "rgba(45, 212, 191, 0.32)",
    chipClass: "border-teal-300/20 bg-teal-400/12 text-teal-100",
  },
  {
    id: "family-circle",
    short: "Family Care Circle",
    mobileShort: "Family Circle",
    title: "Multi-Member Family Care Circle",
    count: "4 core safeguards",
    summary:
      "Switch seamlessly between aging parents and family members in one workspace, track daily medication doses, and receive 1-tap 'I'm Okay' check-ins.",
    chips: ["Care Context Switch", "Daily Check-Ins", "Emailable Rx", "Dose Adherence"],
    href: "/login",
    cta: "Set Up Care Circle",
    Icon: UsersRound,
    activeBg:
      "radial-gradient(120% 100% at 0% 0%, rgba(129, 140, 248, 0.38) 0%, transparent 56%), radial-gradient(95% 90% at 100% 100%, rgba(20, 184, 166, 0.28) 0%, transparent 58%), linear-gradient(135deg, #1a1642 0%, #20163b 50%, #0e2030 100%)",
    ghostBgLight:
      "linear-gradient(135deg, rgba(241, 240, 255, 0.94) 0%, rgba(235, 250, 252, 0.92) 100%)",
    ghostBgDark:
      "linear-gradient(135deg, rgba(30, 25, 68, 0.9) 0%, rgba(18, 34, 52, 0.88) 100%)",
    hubBg: "linear-gradient(135deg, #6366f1 0%, #0d9488 100%)",
    connectorBg: "linear-gradient(90deg, rgba(129, 140, 248, 0.9), rgba(45, 212, 191, 0.85))",
    ambientGlow:
      "radial-gradient(circle, rgba(129, 140, 248, 0.3), rgba(20, 184, 166, 0.2) 52%, transparent 74%)",
    accentText: "text-indigo-300",
    dotColor: "#818cf8",
    borderColor: "rgba(165, 180, 252, 0.32)",
    chipClass: "border-indigo-300/20 bg-indigo-400/14 text-indigo-100",
  },
  {
    id: "care-finder",
    short: "Live Care Finder",
    mobileShort: "Care Finder",
    title: "Real-Time Hospitals & 24h Pharmacies",
    count: "4 core safeguards",
    summary:
      "Locate open trauma ERs, diagnostic clinics, and 24-hour medical stores nearby using live Google Places and Google Maps turn-by-turn directions.",
    chips: ["Open Now Filter", "Trauma ERs", "24h Pharmacies", "Turn-by-Turn Maps"],
    href: "/login",
    cta: "Explore Care Finder",
    Icon: Hospital,
    activeBg:
      "radial-gradient(120% 100% at 0% 0%, rgba(56, 189, 248, 0.36) 0%, transparent 56%), radial-gradient(95% 90% at 100% 100%, rgba(16, 185, 129, 0.28) 0%, transparent 58%), linear-gradient(135deg, #0b2342 0%, #0d2b3a 52%, #0e1828 100%)",
    ghostBgLight:
      "linear-gradient(135deg, rgba(235, 247, 255, 0.94) 0%, rgba(236, 253, 246, 0.92) 100%)",
    ghostBgDark:
      "linear-gradient(135deg, rgba(14, 38, 66, 0.9) 0%, rgba(14, 44, 52, 0.88) 100%)",
    hubBg: "linear-gradient(135deg, #0284c7 0%, #10b981 100%)",
    connectorBg: "linear-gradient(90deg, rgba(56, 189, 248, 0.9), rgba(52, 211, 153, 0.85))",
    ambientGlow:
      "radial-gradient(circle, rgba(56, 189, 248, 0.3), rgba(16, 185, 129, 0.18) 52%, transparent 74%)",
    accentText: "text-sky-300",
    dotColor: "#38bdf8",
    borderColor: "rgba(125, 211, 252, 0.32)",
    chipClass: "border-sky-300/20 bg-sky-400/12 text-sky-100",
  },
  {
    id: "blood-network",
    short: "Masked Blood Network",
    mobileShort: "Blood Network",
    title: "Audited Community Blood Rescue",
    count: "4 core safeguards",
    summary:
      "Match verified neighborhood donors by compatible blood group with masked phone numbers, authenticated reveal logs, and a 90-day recovery shield.",
    chips: ["Verified Donors", "Masked Numbers", "Audited Reveal", "90-Day Guard"],
    href: "/login",
    cta: "Join Blood Network",
    Icon: Droplet,
    activeBg:
      "radial-gradient(120% 100% at 0% 0%, rgba(225, 29, 72, 0.36) 0%, transparent 56%), radial-gradient(95% 90% at 100% 100%, rgba(245, 158, 11, 0.24) 0%, transparent 58%), linear-gradient(135deg, #320f1e 0%, #22132e 52%, #131628 100%)",
    ghostBgLight:
      "linear-gradient(135deg, rgba(255, 241, 245, 0.94) 0%, rgba(255, 248, 235, 0.92) 100%)",
    ghostBgDark:
      "linear-gradient(135deg, rgba(54, 18, 34, 0.9) 0%, rgba(34, 21, 48, 0.88) 100%)",
    hubBg: "linear-gradient(135deg, #e11d48 0%, #d97706 100%)",
    connectorBg: "linear-gradient(90deg, rgba(244, 63, 94, 0.9), rgba(251, 191, 36, 0.8))",
    ambientGlow:
      "radial-gradient(circle, rgba(225, 29, 72, 0.28), rgba(245, 158, 11, 0.16) 52%, transparent 74%)",
    accentText: "text-rose-300",
    dotColor: "#fb7185",
    borderColor: "rgba(251, 113, 133, 0.32)",
    chipClass: "border-rose-300/20 bg-rose-400/12 text-rose-100",
  },
  {
    id: "care-vault",
    short: "Care Vault & Copilot",
    mobileShort: "Care Vault",
    title: "Offline Care Vault & AI Rx Safety",
    count: "4 core safeguards",
    summary:
      "Scan prescriptions into structured dose schedules, flag drug-allergy conflicts automatically, and share expiring 24-hour doctor visit summaries.",
    chips: ["Offline-First Vault", "Allergy Conflict Guard", "Rx Scanner", "24h Doctor Summary"],
    href: "/login",
    cta: "Open Care Vault",
    Icon: Sparkles,
    activeBg:
      "radial-gradient(120% 100% at 0% 0%, rgba(16, 185, 129, 0.34) 0%, transparent 56%), radial-gradient(95% 90% at 100% 100%, rgba(139, 92, 246, 0.34) 0%, transparent 58%), linear-gradient(135deg, #0b2d24 0%, #10203a 52%, #1d1439 100%)",
    ghostBgLight:
      "linear-gradient(135deg, rgba(235, 253, 246, 0.94) 0%, rgba(243, 240, 255, 0.92) 100%)",
    ghostBgDark:
      "linear-gradient(135deg, rgba(14, 48, 39, 0.9) 0%, rgba(28, 22, 58, 0.88) 100%)",
    hubBg: "linear-gradient(135deg, #10b981 0%, #7c3aed 100%)",
    connectorBg: "linear-gradient(90deg, rgba(52, 211, 153, 0.9), rgba(167, 139, 250, 0.85))",
    ambientGlow:
      "radial-gradient(circle, rgba(16, 185, 129, 0.28), rgba(139, 92, 246, 0.22) 52%, transparent 74%)",
    accentText: "text-emerald-300",
    dotColor: "#34d399",
    borderColor: "rgba(52, 211, 153, 0.32)",
    chipClass: "border-emerald-300/20 bg-emerald-400/12 text-emerald-100",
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
    const id = window.setInterval(next, 4600);
    return () => window.clearInterval(id);
  }, [paused, hovering, next]);

  const activeModule = MODULES[active];
  const wheelAngle = active * -(360 / MODULES.length);
  const ORBIT_RADIUS = 232;

  return (
    <section id="ecosystem" className="scroll-mt-24 py-14 sm:scroll-mt-28 sm:py-20 lg:py-28">
      <div className="mx-auto max-w-[1160px] px-4 sm:px-6">
        <SectionHeading
          accentLine="One Unified Architecture"
          mainLine="Six clinical systems moving in lockstep"
          description="Select any pillar on the orbital dial to inspect how HealthORE connects daily family routines with real-time emergency dispatch."
        />

        {/* ===== Tall Showcase Vessel: Orbital Arc Wheel + Connector + 3D Depth-Blurred Stack ===== */}
        <div
          onMouseEnter={() => setHovering(true)}
          onMouseLeave={() => setHovering(false)}
          className="gsap-orbit-stage relative mt-8 overflow-hidden rounded-[24px] border border-slate-900/[0.08] bg-white/80 px-3.5 py-5 shadow-[0_32px_80px_-34px_rgba(10,13,20,0.16)] backdrop-blur-2xl sm:mt-14 sm:rounded-[32px] sm:px-8 sm:py-10 lg:px-10 lg:py-12 dark:border-white/[0.09] dark:bg-[#0b0d14]/88 dark:shadow-[0_40px_100px_-32px_rgba(0,0,0,0.92)]"
        >
          {/* Dynamic module-tinted top specular edge */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] opacity-85 transition-opacity duration-500"
            style={{ background: activeModule.connectorBg }}
          />

          {/* Smooth color-shifting ambient orb anchored to the orbital wheel */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-0 h-[260px] w-full max-w-[260px] -translate-y-1/2 rounded-full opacity-70 blur-[90px] transition-[background] duration-700 lg:-left-24 lg:h-[520px] lg:w-[520px] lg:max-w-none lg:blur-[110px] dark:opacity-55"
            style={{ background: activeModule.ambientGlow }}
          />

          {/* Mobile / Tablet Aligned Grid Pillar Selector (< lg) */}
          <div className="relative z-10 mb-5 grid grid-cols-2 gap-1.5 sm:mb-7 sm:grid-cols-3 sm:gap-2 lg:hidden">
            {MODULES.map((mod, idx) => {
              const isSelected = idx === active;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => setActive(idx)}
                  style={isSelected ? { background: mod.hubBg } : undefined}
                  className={`flex min-h-[40px] min-w-0 cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-[11.5px] font-medium transition-[background-color,border-color,color] duration-200 sm:px-3 sm:text-[12px] ${
                    isSelected
                      ? "border-transparent text-white shadow-sm"
                      : "border-slate-900/10 bg-white/75 text-slate-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300"
                  }`}
                >
                  <mod.Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate sm:hidden">{mod.mobileShort}</span>
                  <span className="hidden truncate sm:inline">{mod.short}</span>
                </button>
              );
            })}
          </div>

          {/* Mobile / Tablet Full-Width Active Pillar Card (< lg) — zero clipping or mask fade */}
          <div className="relative z-10 lg:hidden">
            <div
              key={activeModule.id}
              style={{ borderColor: activeModule.borderColor }}
              className="animate-tab-enter relative overflow-hidden rounded-[22px] border text-white shadow-[0_24px_52px_-24px_rgba(7,8,12,0.55)]"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{ background: activeModule.activeBg }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent"
              />
              <div className="relative z-10 p-4.5 sm:p-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className={`${MONO} block text-[11px] font-medium ${activeModule.accentText}`}>
                      {String(active + 1).padStart(2, "0")} / {String(MODULES.length).padStart(2, "0")} ·{" "}
                      {activeModule.count}
                    </span>
                    <h3 className="mt-1.5 font-landing-headline text-[19px] leading-[1.22] font-semibold tracking-[-0.025em] text-white sm:text-[22px]">
                      {activeModule.title}
                    </h3>
                  </div>

                  <span
                    style={{ background: activeModule.hubBg }}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/25 text-white shadow-md sm:h-11 sm:w-11"
                  >
                    <activeModule.Icon className="h-5 w-5" />
                  </span>
                </div>

                <p className="mt-3 text-[13.5px] leading-[1.6] text-slate-200/90 sm:text-[14px]">
                  {activeModule.summary}
                </p>

                <div className="mt-4 flex flex-wrap gap-1.5 sm:mt-5 sm:gap-2">
                  {activeModule.chips.map((chip) => (
                    <span
                      key={chip}
                      className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-[11.5px] font-medium sm:text-[12px] ${activeModule.chipClass}`}
                    >
                      {chip}
                    </span>
                  ))}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/14 pt-3.5 sm:mt-5 sm:pt-4">
                  <Link
                    href={activeModule.href}
                    className={`inline-flex items-center gap-1 text-[13px] font-medium transition-colors ${activeModule.accentText} hover:text-white`}
                  >
                    <span>{activeModule.cta}</span>
                    <ChevronRight className="h-4 w-4" />
                  </Link>

                  <span className={`${MONO} text-[10.5px] text-slate-300/80 sm:text-[11px]`}>
                    HealthORE Core Graph
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="relative hidden grid-cols-1 items-center gap-8 lg:grid lg:grid-cols-12 lg:gap-0">
            {/* ===== Left: True Continuous-Motion Orbital Arc Wheel (Desktop lg+) ===== */}
            <div className="relative hidden h-[620px] items-center lg:col-span-5 lg:flex">
              {/* Large sculptural concentric orbital dial emerging gracefully from left edge */}
              <div className="relative -left-[240px] h-[464px] w-[464px] shrink-0">
                {/* Rotating technical precision ring */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full border border-slate-900/[0.1] transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] dark:border-white/[0.12]"
                  style={{
                    transform: `rotate(${wheelAngle}deg)`,
                    background:
                      "radial-gradient(circle at 50% 50%, transparent 56%, rgba(20, 184, 166, 0.05) 78%, rgba(99, 102, 241, 0.1) 100%)",
                  }}
                >
                  {MODULES.map((mod, idx) => {
                    const deg = idx * (360 / MODULES.length);
                    return (
                      <span
                        key={mod.id}
                        style={{
                          transform: `rotate(${deg}deg) translateX(${ORBIT_RADIUS}px)`,
                          backgroundColor: mod.dotColor,
                        }}
                        className="absolute top-1/2 left-1/2 -mt-1 -ml-1 h-2 w-2 rounded-full opacity-55"
                      />
                    );
                  })}
                </div>

                {/* Inner luminous pearl/obsidian dial face */}
                <div
                  aria-hidden="true"
                  className="absolute inset-[68px] rounded-full border border-slate-900/[0.07] bg-white/95 shadow-[inset_0_0_48px_rgba(15,23,42,0.05)] dark:border-white/[0.09] dark:bg-[#080a10]"
                />

                {/* All 6 Orbital Nodes physically glide along the circular arc */}
                {MODULES.map((mod, idx) => {
                  const offset = getCircularOffset(idx, active, MODULES.length);
                  const abs = Math.abs(offset);
                  const isCenter = offset === 0;
                  const angleDeg = offset * 44;
                  const rad = (angleDeg * Math.PI) / 180;
                  const x = Math.cos(rad) * ORBIT_RADIUS;
                  const y = Math.sin(rad) * ORBIT_RADIUS;

                  const visible = abs <= 1;
                  const nodeOpacity = isCenter ? 1 : abs === 1 ? 0.96 : 0;

                  return (
                    <button
                      key={mod.id}
                      type="button"
                      tabIndex={visible ? 0 : -1}
                      aria-hidden={!visible}
                      aria-label={`Select ${mod.title}`}
                      onClick={() => setActive(idx)}
                      style={{
                        transform: `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${isCenter ? 1 : abs === 1 ? 0.95 : 0.78})`,
                        opacity: nodeOpacity,
                        pointerEvents: visible ? "auto" : "none",
                        zIndex: isCenter ? 30 : abs === 1 ? 20 : 5,
                      }}
                      className="absolute top-1/2 left-1/2 transition-[transform,opacity] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none"
                    >
                      {isCenter ? (
                        <span
                          style={{ background: mod.hubBg }}
                          className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/25 text-white shadow-[0_16px_38px_-10px_rgba(12,140,128,0.65)]"
                        >
                          <mod.Icon className="h-6 w-6" strokeWidth={2.1} />
                        </span>
                      ) : (
                        <span className="inline-flex translate-x-[54%] items-center gap-2 rounded-full border border-slate-900/[0.1] bg-white/95 px-3.5 py-1.5 text-[12px] font-medium whitespace-nowrap text-slate-700 shadow-xs transition-[border-color,color,transform] duration-200 hover:border-slate-900/25 hover:text-slate-950 dark:border-white/[0.12] dark:bg-[#131724] dark:text-slate-200 dark:hover:border-white/25 dark:hover:text-white">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: mod.dotColor }}
                          />
                          <span>{mod.short}</span>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Dynamic Gradient 1px Horizontal Connector Line from Active Orbital Hub to Focal Card */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-[248px] -right-7 z-30 flex -translate-y-1/2 items-center"
              >
                <div
                  className="h-[1.5px] w-full transition-[background] duration-500"
                  style={{ background: activeModule.connectorBg }}
                />
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full shadow-sm transition-colors duration-500"
                  style={{ backgroundColor: activeModule.dotColor }}
                />
              </div>
            </div>

            {/* ===== Right: Tall 3D Vertical Depth-Blurred Card Deck ===== */}
            <div className="relative flex items-center justify-center lg:col-span-7">
              <div
                className="relative h-[540px] w-full max-w-[640px] sm:h-[580px] lg:h-[620px]"
                style={{
                  perspective: "1300px",
                  maskImage:
                    "linear-gradient(to bottom, transparent 0%, #000 10%, #000 90%, transparent 100%)",
                  WebkitMaskImage:
                    "linear-gradient(to bottom, transparent 0%, #000 10%, #000 90%, transparent 100%)",
                }}
              >
                {MODULES.map((mod, idx) => {
                  const offset = getCircularOffset(idx, active, MODULES.length);
                  const abs = Math.abs(offset);
                  const isCenter = offset === 0;
                  const isAdjacent = abs === 1;

                  // Keep center card at Z=0 so perspective never magnifies it past the mask bounds;
                  // push background cards deep into negative Z for true 3D depth with intact rounded corners.
                  const translateY = isCenter
                    ? 0
                    : isAdjacent
                    ? offset * 212
                    : offset * 340;
                  const translateZ = isCenter ? 0 : isAdjacent ? -75 : -170;
                  const rotateX = isCenter ? 0 : isAdjacent ? offset * -9 : offset * -16;
                  const scale = isCenter ? 1 : isAdjacent ? 0.93 : 0.84;
                  const opacity = isCenter ? 1 : isAdjacent ? 0.68 : 0;
                  const blurPx = isCenter ? 0 : isAdjacent ? 2.2 : 6;
                  const zIndex = isCenter ? 30 : isAdjacent ? 20 : 5;

                  return (
                    <div
                      key={mod.id}
                      onClick={() => {
                        if (isAdjacent) setActive(idx);
                      }}
                      aria-hidden={!isCenter}
                      style={{
                        transform: `translate3d(0, ${translateY}px, ${translateZ}px) rotateX(${rotateX}deg) scale(${scale})`,
                        opacity,
                        zIndex,
                        filter: blurPx > 0 ? `blur(${blurPx}px)` : "none",
                        pointerEvents: isCenter || isAdjacent ? "auto" : "none",
                        borderColor: isCenter ? mod.borderColor : undefined,
                      }}
                      className={`absolute inset-x-4 top-1/2 -translate-y-1/2 overflow-hidden rounded-[26px] border transition-[transform,opacity,filter,border-color] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] sm:inset-x-7 ${
                        isCenter
                          ? "text-white shadow-[0_28px_60px_-24px_rgba(7,8,12,0.55)]"
                          : "cursor-pointer border-slate-900/[0.09] text-slate-900 shadow-[0_14px_34px_-18px_rgba(10,13,20,0.14)] dark:border-white/[0.1] dark:text-slate-100"
                      }`}
                    >
                      {/* Multi-tone layered gradient background (distinct per clinical system!) */}
                      {isCenter ? (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0"
                          style={{ background: mod.activeBg }}
                        />
                      ) : (
                        <>
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 dark:hidden"
                            style={{ background: mod.ghostBgLight }}
                          />
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 hidden dark:block"
                            style={{ background: mod.ghostBgDark }}
                          />
                        </>
                      )}

                      {/* Crisp inner specular top highlight */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent"
                      />

                      <div className="relative z-10 p-6 sm:p-7">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <span
                              className={`${MONO} block text-[11px] font-medium ${
                                isCenter
                                  ? mod.accentText
                                  : "text-slate-600 dark:text-slate-300"
                              }`}
                            >
                              {String(idx + 1).padStart(2, "0")} /{" "}
                              {String(MODULES.length).padStart(2, "0")} · {mod.count}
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
                            style={isCenter ? { background: mod.hubBg } : undefined}
                            className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${
                              isCenter
                                ? "border-white/25 text-white shadow-md"
                                : "border-slate-900/10 bg-white/80 text-slate-700 dark:border-white/12 dark:bg-white/[0.08] dark:text-slate-200"
                            }`}
                          >
                            <mod.Icon className="h-5 w-5" />
                          </span>
                        </div>

                        <p
                          className={`mt-3 text-[14px] leading-[1.6] ${
                            isCenter ? "text-slate-200/90" : "text-slate-600 dark:text-slate-300"
                          }`}
                        >
                          {mod.summary}
                        </p>

                        {/* Multi-tone accented capability chips */}
                        <div className="mt-5 flex flex-wrap gap-2">
                          {mod.chips.map((chip) => (
                            <span
                              key={chip}
                              className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-[12px] font-medium ${
                                isCenter
                                  ? mod.chipClass
                                  : "border-slate-900/10 bg-white/75 text-slate-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200"
                              }`}
                            >
                              {chip}
                            </span>
                          ))}
                        </div>

                        <div
                          className={`mt-5 flex items-center justify-between border-t pt-4 ${
                            isCenter
                              ? "border-white/14"
                              : "border-slate-900/[0.08] dark:border-white/10"
                          }`}
                        >
                          <Link
                            href={mod.href}
                            tabIndex={isCenter ? 0 : -1}
                            className={`inline-flex items-center gap-1 text-[13px] font-medium transition-colors ${
                              isCenter
                                ? `${mod.accentText} hover:text-white`
                                : "text-slate-700 dark:text-slate-300"
                            }`}
                          >
                            <span>{mod.cta}</span>
                            <ChevronRight className="h-4 w-4" />
                          </Link>

                          <span
                            className={`${MONO} text-[11px] ${
                              isCenter ? "text-slate-300/80" : "text-slate-500 dark:text-slate-400"
                            }`}
                          >
                            HealthORE Core Graph
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Minimal Bottom Control Bar */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-900/[0.07] pt-4 sm:mt-6 sm:gap-4 sm:pt-5 dark:border-white/[0.07]">
            <div className="flex items-center">
              {MODULES.map((mod, idx) => (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => setActive(idx)}
                  aria-label={`Select ${mod.title}`}
                  aria-current={idx === active ? "true" : undefined}
                  className="group inline-flex h-8 min-w-5 cursor-pointer items-center justify-center rounded-full px-1 sm:min-w-8 sm:px-1.5"
                >
                  <span
                    aria-hidden="true"
                    style={idx === active ? { backgroundColor: mod.dotColor } : undefined}
                    className={`block h-1.5 rounded-full transition-[width,background-color] duration-300 ${
                      idx === active
                        ? "w-6 sm:w-8"
                        : "w-1.5 bg-slate-300 group-hover:bg-slate-500 dark:bg-white/20 dark:group-hover:bg-white/40"
                    }`}
                  />
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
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
