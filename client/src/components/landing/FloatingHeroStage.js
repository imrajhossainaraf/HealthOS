"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import BrandLogo from "@/components/BrandLogo";
import {
  BadgeCheck,
  CheckCircle2,
  Droplet,
  EyeOff,
  FileText,
  Hospital,
  MapPin,
  QrCode,
  ShieldCheck,
  Siren,
  UsersRound,
} from "lucide-react";

const INK = "text-slate-950 dark:text-slate-50";
const SUB = "text-slate-500 dark:text-slate-400";
const TEAL = "text-teal-700 dark:text-teal-400";
const ROSE = "text-rose-700 dark:text-rose-400";
const MONO = "font-landing-mono";

const SIDEBAR_ITEMS = [
  { id: "medical-id", label: "Medical ID", Icon: QrCode },
  { id: "sos", label: "3-Stage SOS", Icon: Siren },
  { id: "care-finder", label: "Care Finder", Icon: Hospital },
];

const SIDEBAR_SECONDARY = [
  { label: "Family Circle", Icon: UsersRound, meta: "3 members" },
  { label: "Care Vault", Icon: FileText, meta: "Offline-first" },
  { label: "Blood Network", Icon: Droplet, meta: "Masked" },
];

export default function FloatingHeroStage() {
  const [activeTab, setActiveTab] = useState("medical-id");
  const stageRef = useRef(null);
  const frameRef = useRef(null);

  // Subtle Linear/Apple pointer 3D tilt (desktop fine-pointer only, lazy-loads GSAP)
  useEffect(() => {
    const stage = stageRef.current;
    const frame = frameRef.current;
    if (!stage || !frame) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (reduceMotion || !finePointer) return;

    let cancelled = false;
    let cleanup = null;

    import("gsap")
      .then(({ default: gsap }) => {
        if (cancelled) return;
        const rotX = gsap.quickTo(frame, "rotateX", { duration: 0.75, ease: "power3.out" });
        const rotY = gsap.quickTo(frame, "rotateY", { duration: 0.75, ease: "power3.out" });

        const onMove = (e) => {
          const rect = stage.getBoundingClientRect();
          const nx = (e.clientX - rect.left) / rect.width - 0.5;
          const ny = (e.clientY - rect.top) / rect.height - 0.5;
          rotY(nx * 5.5);
          rotX(-ny * 4.5);
        };

        const onLeave = () => {
          rotX(0);
          rotY(0);
        };

        stage.addEventListener("pointermove", onMove);
        stage.addEventListener("pointerleave", onLeave);
        cleanup = () => {
          stage.removeEventListener("pointermove", onMove);
          stage.removeEventListener("pointerleave", onLeave);
        };
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  return (
    <div
      ref={stageRef}
      className="stage-3d-wrap relative mx-auto mt-10 w-full max-w-[1040px] pt-2 pb-6 sm:mt-16 sm:pt-4 sm:pb-10 lg:pb-24"
    >
      {/* Visible Linear-style luminous gradient corona directly behind the top edge of the workspace */}
      <div
        aria-hidden="true"
        className="hero-workspace-corona pointer-events-none absolute -top-14 inset-x-4 z-0 h-64 rounded-full blur-[78px] sm:inset-x-10"
      />

      {/* Scroll-scrubbed 3D workspace chassis */}
      <div className="hero-workspace-tilt relative z-10">
        <div ref={frameRef} className="stage-3d-plane relative">
          {/* ===== Flagship Formal SaaS Desktop Workspace Frame ===== */}
          <div
            className="lg-prism relative z-10 overflow-hidden rounded-[22px] border border-slate-900/[0.09] shadow-[0_40px_100px_-34px_rgba(10,13,20,0.32)] dark:border-white/[0.11] dark:shadow-[0_48px_120px_-28px_rgba(0,0,0,0.95)]"
            style={{ transform: "translateZ(18px)" }}
          >
            {/* Top precision specular edge line */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-teal-500/45 to-transparent dark:via-white/30"
            />

            {/* Window Chrome Bar */}
            <div className="flex flex-col items-center justify-between gap-2.5 border-b border-slate-900/[0.07] bg-white/60 px-3.5 py-3 sm:flex-row sm:flex-wrap sm:gap-3 sm:px-5 dark:border-white/[0.07] dark:bg-white/[0.02]">
              <div className="flex w-full items-center justify-between sm:w-auto sm:justify-start sm:gap-3">
                <div className="flex items-center gap-2.5 sm:gap-3">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-white/15" />
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-white/15" />
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-white/15" />
                  </div>
                  <span className="hidden h-3.5 w-px bg-slate-900/10 sm:block dark:bg-white/10" />
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-slate-600 dark:text-slate-300">
                    <BrandLogo className="h-4.5 w-auto shrink-0 object-contain" />
                    <span>HealthORE Workspace</span>
                  </span>
                </div>
                <span className={`${MONO} inline-flex items-center gap-1 text-[10.5px] font-medium sm:hidden ${SUB}`}>
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Synced
                </span>
              </div>

              {/* Interactive Tab Switcher */}
              <div
                role="tablist"
                aria-label="Interactive workspace views"
                className="grid w-full max-w-full grid-cols-3 items-center gap-0.5 rounded-full border border-slate-900/[0.07] bg-slate-950/[0.03] p-0.5 sm:inline-flex sm:w-auto sm:gap-1 dark:border-white/[0.08] dark:bg-white/[0.04]"
              >
                {SIDEBAR_ITEMS.map((item) => {
                  const selected = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      role="tab"
                      type="button"
                      aria-selected={selected}
                      tabIndex={selected ? 0 : -1}
                      onClick={() => setActiveTab(item.id)}
                      className={`rounded-full px-2 py-1.5 text-center text-[11px] font-medium whitespace-nowrap transition-[background-color,color] duration-150 sm:px-3 sm:py-1 sm:text-[12px] ${
                        selected
                          ? "bg-white text-slate-950 shadow-xs dark:bg-white/[0.12] dark:text-white"
                          : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <span className={`${MONO} hidden items-center gap-1.5 text-[11px] font-medium sm:inline-flex ${SUB}`}>
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Offline-First · Synced
              </span>
            </div>

            {/* 3-Column Linear-style Formal Workspace Body */}
            <div className="grid grid-cols-1 divide-y divide-slate-900/[0.07] md:grid-cols-12 md:divide-x md:divide-y-0 dark:divide-white/[0.07]">
              {/* Left Sidebar (3 cols on md+) */}
              <aside className="hidden flex-col justify-between bg-slate-50/60 p-4 md:col-span-3 md:flex dark:bg-white/[0.015]">
                <div>
                  <div className="mb-3 flex items-center justify-between px-2">
                    <span className={`text-[11px] font-medium ${SUB}`}>Care Context</span>
                    <span className={`${MONO} text-[10.5px] ${TEAL}`}>Active</span>
                  </div>

                  <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-slate-900/[0.07] bg-white/80 p-2.5 dark:border-white/[0.07] dark:bg-white/[0.03]">
                    <Image
                      src="/images/avatar-rahim.jpg"
                      alt="Rahim Chowdhury"
                      width={34}
                      height={34}
                      sizes="34px"
                      className="h-8.5 w-8.5 rounded-full object-cover"
                    />
                    <div className="min-w-0">
                      <p className={`truncate text-[12.5px] font-semibold ${INK}`}>Rahim Chowdhury</p>
                      <p className={`truncate text-[11px] ${SUB}`}>Dhanmondi · O+</p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-0.5">
                    {SIDEBAR_ITEMS.map((item) => {
                      const active = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setActiveTab(item.id)}
                          className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium transition-colors ${
                            active
                              ? "bg-slate-950/[0.06] text-slate-950 dark:bg-white/[0.09] dark:text-white"
                              : "text-slate-600 hover:bg-slate-950/[0.03] hover:text-slate-950 dark:text-slate-400 dark:hover:bg-white/[0.04] dark:hover:text-white"
                          }`}
                        >
                          <item.Icon className={`h-3.5 w-3.5 shrink-0 ${active ? TEAL : ""}`} />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="my-3.5 h-px bg-slate-900/[0.07] dark:bg-white/[0.07]" />

                  <div className="flex flex-col gap-1">
                    {SIDEBAR_SECONDARY.map((item) => (
                      <div
                        key={item.label}
                        className="flex items-center justify-between px-2.5 py-1.5 text-[12px]"
                      >
                        <span className={`inline-flex items-center gap-2 ${SUB}`}>
                          <item.Icon className="h-3.5 w-3.5" />
                          <span>{item.label}</span>
                        </span>
                        <span className={`${MONO} text-[10.5px] text-slate-400 dark:text-slate-500`}>
                          {item.meta}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-4 rounded-xl border border-rose-500/20 bg-rose-500/[0.06] px-3 py-2 text-[11.5px] font-medium text-rose-700 dark:text-rose-300">
                  Direct 999 &amp; Offline First Aid Ready
                </div>
              </aside>

              {/* Center Interactive Clinical Pane (6 cols on lg, 9 on md) */}
              <div
                key={activeTab}
                role="tabpanel"
                className="animate-tab-enter min-h-[310px] p-4 sm:min-h-[330px] sm:p-6 md:col-span-9 lg:col-span-6"
              >
                {activeTab === "medical-id" && <MedicalIdView />}
                {activeTab === "sos" && <SosDispatchView />}
                {activeTab === "care-finder" && <CareFinderView />}
              </div>

              {/* Right Formal Telemetry Properties Column (3 cols on lg+) */}
              <aside className="hidden flex-col justify-between bg-slate-50/40 p-5 lg:col-span-3 lg:flex dark:bg-white/[0.01]">
                <div>
                  <p className={`mb-4 text-[11.5px] font-medium ${SUB}`}>Clinical Properties</p>
                  <dl className="flex flex-col gap-3.5 text-[12.5px]">
                    <PropertyRow label="Blood Group" value="O Positive" mono accent={ROSE} />
                    <PropertyRow label="QR Token" value="Opaque 256-bit" mono accent={TEAL} />
                    <PropertyRow label="PII Visibility" value="Hidden from QR" />
                    <PropertyRow label="Daily Check-In" value="08:15 AM · Okay" mono />
                    <PropertyRow label="Nearest ER" value="Labaid · 0.6 km" mono />
                    <PropertyRow label="Recovery Guard" value="90-Day Shield" />
                  </dl>
                </div>

                <div className="mt-6 border-t border-slate-900/[0.07] pt-4 dark:border-white/[0.07]">
                  <div className="flex items-center justify-between text-[11.5px]">
                    <span className={SUB}>Encrypted Sync</span>
                    <span className={`${MONO} inline-flex items-center gap-1.5 font-medium ${TEAL}`}>
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Active
                    </span>
                  </div>
                </div>
              </aside>
            </div>
          </div>

          {/* ===== Floating 3D Glass Card 1 (Cleanly below bottom-left border, zero overlap) ===== */}
          <div
            className="hero-sat-a pointer-events-none absolute -bottom-16 left-6 z-20 hidden lg:block"
            style={{ transform: "translateZ(56px)" }}
          >
            <div className="float-card-a lg-prism pointer-events-auto flex items-center gap-3 rounded-2xl px-3.5 py-2.5">
              <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-slate-900/10 dark:border-white/15">
                <Image
                  src="/images/workflow-family.jpg"
                  alt="Family care circle check-in"
                  width={72}
                  height={72}
                  sizes="36px"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span className={`text-[12px] font-semibold ${INK}`}>Abbu checked in</span>
                </div>
                <span className={`${MONO} block text-[10.5px] ${SUB}`}>
                  08:15 AM · Morning Rx complete
                </span>
              </div>
            </div>
          </div>

          {/* ===== Floating 3D Glass Card 2 (Cleanly below bottom-right border, zero overlap) ===== */}
          <div
            className="hero-sat-b pointer-events-none absolute right-6 -bottom-16 z-20 hidden lg:block"
            style={{ transform: "translateZ(62px)" }}
          >
            <div className="float-card-b lg-prism pointer-events-auto flex items-center gap-3 rounded-2xl px-3.5 py-2.5">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-500/12 text-rose-600 dark:bg-rose-500/18 dark:text-rose-400">
                <Droplet className="h-4.5 w-4.5" />
              </span>
              <div>
                <span className={`block text-[12px] font-semibold ${INK}`}>
                  3 verified O+ donors nearby
                </span>
                <span className={`${MONO} block text-[10.5px] ${SUB}`}>
                  Dhanmondi · Phone masked until audited
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ==================== Workspace Panes ==================== */

function PropertyRow({ label, value, mono = false, accent = "" }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className={SUB}>{label}</dt>
      <dd className={`font-medium ${mono ? `${MONO} text-[11.5px] tabular-nums` : ""} ${accent || INK}`}>
        {value}
      </dd>
    </div>
  );
}

function MedicalIdView() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2 border-b border-slate-900/[0.07] pb-3.5 dark:border-white/[0.07]">
        <div className="flex items-center gap-2">
          <BadgeCheck className={`h-4 w-4 ${TEAL}`} />
          <span className={`text-[13px] font-semibold ${INK}`}>Emergency Medical ID</span>
        </div>
        <span className={`${MONO} rounded-full border border-teal-500/25 bg-teal-500/10 px-2.5 py-0.5 text-[11px] font-medium ${TEAL}`}>
          QR Active
        </span>
      </div>

      <div className="flex items-center justify-between gap-2.5 sm:gap-4">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3.5">
          <Image
            src="/images/avatar-rahim.jpg"
            alt="Rahim Chowdhury portrait"
            width={52}
            height={52}
            sizes="52px"
            className="h-11 w-11 shrink-0 rounded-2xl border border-slate-900/10 object-cover sm:h-13 sm:w-13 dark:border-white/12"
          />
          <div className="min-w-0">
            <p className={`truncate font-landing-headline text-[16px] font-semibold sm:text-[18px] ${INK}`}>
              Rahim Chowdhury
            </p>
            <p className={`mt-0.5 flex items-center gap-1 text-[12px] sm:text-[12.5px] ${SUB}`}>
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Dhanmondi, Dhaka</span>
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-center rounded-xl border border-rose-500/20 bg-rose-500/[0.07] px-2.5 py-1 sm:px-3 sm:py-1.5">
          <span className={`text-[10px] font-medium ${ROSE}`}>Blood</span>
          <span className={`font-landing-headline text-[18px] leading-tight font-bold tabular-nums sm:text-[19px] ${ROSE}`}>
            O+
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="lg-tile rounded-xl p-3">
          <span className={`block text-[11px] font-medium ${ROSE}`}>Critical Allergies</span>
          <span className={`mt-1 block text-[13.5px] font-semibold ${INK}`}>Penicillin, Sulfa</span>
        </div>
        <div className="lg-tile rounded-xl p-3">
          <span className={`block text-[11px] font-medium ${SUB}`}>NID, DOB &amp; Address</span>
          <span className={`mt-1 flex items-center gap-1.5 text-[13.5px] font-semibold ${TEAL}`}>
            <EyeOff className="h-3.5 w-3.5 shrink-0" />
            Hidden from QR
          </span>
        </div>
      </div>

      <div className="lg-tile flex items-center justify-between gap-4 rounded-xl p-3">
        <div className="min-w-0">
          <span className={`block text-[11px] font-medium ${SUB}`}>ICE Guardian (Spouse)</span>
          <span className={`${MONO} mt-0.5 block truncate text-[12.5px] font-medium tabular-nums ${INK}`}>
            +880 17XX-XXXXXX
          </span>
        </div>
        <div
          role="img"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-900/10 bg-white p-1"
          aria-label="Opaque QR code"
        >
          <MiniQrSvg />
        </div>
      </div>
    </div>
  );
}

function SosDispatchView() {
  const stages = [
    {
      num: "01",
      title: "Family & Primary Guardian",
      desc: "Instant push + email with live GPS coordinates",
      time: "00:03",
      active: true,
    },
    {
      num: "02",
      title: "Emergency Contacts",
      desc: "Auto-escalates if unacknowledged after 45s",
      time: "+45s",
      active: false,
    },
    {
      num: "03",
      title: "Nearby Responders & Org Team",
      desc: "Broadcasts revocable confirmation-gated panic link",
      time: "+90s",
      active: false,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-slate-900/[0.07] pb-3.5 dark:border-white/[0.07]">
        <div className="flex items-center gap-2">
          <Siren className={`h-4 w-4 shrink-0 ${ROSE}`} />
          <span className={`text-[13px] font-semibold ${INK}`}>3-Stage SOS Dispatch</span>
        </div>
        <span className={`${MONO} text-[10.5px] tabular-nums sm:text-[11px] ${SUB}`}>
          23.7461° N · 90.3760° E
        </span>
      </div>

      <div className="flex flex-col gap-2.5">
        {stages.map((stage) => (
          <div
            key={stage.num}
            className={`flex items-start justify-between gap-2.5 rounded-xl border p-3 sm:items-center sm:gap-3 sm:p-3.5 ${
              stage.active
                ? "border-rose-500/30 bg-rose-500/[0.07]"
                : "border-slate-900/[0.07] bg-white/50 dark:border-white/[0.07] dark:bg-white/[0.02]"
            }`}
          >
            <div className="flex min-w-0 items-start gap-2.5 sm:items-center sm:gap-3">
              <span
                className={`${MONO} mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold sm:mt-0 ${
                  stage.active
                    ? "bg-rose-600 text-white"
                    : "bg-slate-950/[0.06] text-slate-600 dark:bg-white/[0.08] dark:text-slate-300"
                }`}
              >
                {stage.num}
              </span>
              <div className="min-w-0">
                <p className={`text-[13px] leading-snug font-semibold sm:truncate sm:text-[13.5px] ${INK}`}>
                  {stage.title}
                </p>
                <p className={`mt-0.5 text-[11.5px] leading-snug sm:truncate sm:text-[12px] ${SUB}`}>
                  {stage.desc}
                </p>
              </div>
            </div>
            <span className={`${MONO} shrink-0 text-[11px] font-medium tabular-nums sm:text-[11.5px] ${stage.active ? ROSE : SUB}`}>
              {stage.time}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function CareFinderView() {
  const places = [
    { name: "Labaid Specialized Hospital", meta: "Road 4, Dhanmondi · Emergency 24h", dist: "0.6 km" },
    { name: "Popular Diagnostic Centre", meta: "Road 2, Dhanmondi · Open Now", dist: "0.9 km" },
    { name: "Tamanna Pharmacy 24h", meta: "Satmasjid Road · 24h Medical Store", dist: "1.1 km" },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/[0.07] pb-3.5 dark:border-white/[0.07]">
        <div className="flex items-center gap-2">
          <Hospital className={`h-4 w-4 shrink-0 ${TEAL}`} />
          <span className={`text-[13px] font-semibold ${INK}`}>Live Nearby Care · Dhanmondi</span>
        </div>
        <span className={`${MONO} inline-flex shrink-0 items-center gap-1.5 text-[11px] font-medium ${TEAL}`}>
          <span className="h-1.5 w-1.5 rounded-full bg-teal-500" />
          Open Now
        </span>
      </div>

      <div className="flex flex-col gap-2.5">
        {places.map((place) => (
          <div
            key={place.name}
            className="lg-tile flex items-center justify-between gap-3 rounded-xl p-3.5"
          >
            <div className="min-w-0">
              <p className={`truncate text-[13.5px] font-semibold ${INK}`}>{place.name}</p>
              <p className={`truncate text-[12px] ${SUB}`}>{place.meta}</p>
            </div>
            <span className={`${MONO} shrink-0 text-[11.5px] font-semibold tabular-nums ${TEAL}`}>
              {place.dist}
            </span>
          </div>
        ))}
      </div>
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
