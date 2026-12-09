"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import SectionHeading from "@/components/landing/SectionHeading";

const INK = "text-slate-950 dark:text-white";
const SUB = "text-slate-500 dark:text-slate-400";
const MONO = "font-landing-mono";

const SCENES = [
  {
    id: "responder-qr",
    src: "/images/carousel-responder-qr.jpg",
    alt: "Paramedic holding a smartphone showing a HealthORE Medical QR card outside an ambulance bay",
    category: "Emergency Response",
    title: "Instant Lock-Screen Medical QR",
    description:
      "Paramedics scan an opaque lock-screen token to verify blood type, drug allergies, and guardian contacts in seconds — keeping personal identity hidden.",
    metric: "Scan < 2s",
  },
  {
    id: "family-circle",
    src: "/images/workflow-family.jpg",
    alt: "Adult daughter reviewing daily medication schedules with her elderly father at home",
    category: "Daily Family Care",
    title: "Connected Parent Care From Anywhere",
    description:
      "Coordinate morning and evening doses, review vitals, and receive 1-tap 'I'm Okay' check-ins across Dhaka or overseas time zones.",
    metric: "Daily Check-In",
  },
  {
    id: "night-er",
    src: "/images/carousel-night-er.jpg",
    alt: "Illuminated modern hospital emergency entrance and 24-hour pharmacy at blue hour",
    category: "Live Care Finder",
    title: "2 AM Emergency & 24h Pharmacy Routing",
    description:
      "Eliminate guesswork during late-night emergencies with real-time open status, hospital trauma departments, and verified 24-hour pharmacies nearby.",
    metric: "24/7 Open Now",
  },
  {
    id: "blood-rescue",
    src: "/images/carousel-blood-rescue.jpg",
    alt: "Community blood donor volunteer smiling with a nurse in a sunlit medical wellness center",
    category: "Blood Network",
    title: "Verified Donors With Audited Privacy",
    description:
      "Match compatible blood groups locally while masking donor phone numbers until an authenticated, logged reveal is requested.",
    metric: "90-Day Guard",
  },
  {
    id: "campus-ops",
    src: "/images/carousel-campus-ops.jpg",
    alt: "Campus safety coordinator viewing a live incident routing map in a glass-walled office",
    category: "Enterprise Safety",
    title: "Campus & Workplace Safety Routing",
    description:
      "Route SOS incidents directly to internal clinic or campus security teams first, backed by bulk member QR cards and timestamped SLA logs.",
    metric: "Live SLA Log",
  },
];

function getSignedOffset(index, active, total) {
  let diff = index - active;
  if (diff > total / 2) diff -= total;
  if (diff < -total / 2) diff += total;
  return diff;
}

export default function Carousel3D() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovering, setHovering] = useState(false);
  const dragStartX = useRef(null);

  const next = useCallback(() => {
    setActive((i) => (i + 1) % SCENES.length);
  }, []);

  const prev = useCallback(() => {
    setActive((i) => (i - 1 + SCENES.length) % SCENES.length);
  }, []);

  useEffect(() => {
    if (paused || hovering) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const timer = window.setInterval(next, 5200);
    return () => window.clearInterval(timer);
  }, [paused, hovering, next]);

  const onPointerDown = (e) => {
    dragStartX.current = e.clientX;
  };

  const onPointerUp = (e) => {
    if (dragStartX.current === null) return;
    const delta = e.clientX - dragStartX.current;
    dragStartX.current = null;
    if (Math.abs(delta) > 48) {
      if (delta < 0) next();
      else prev();
    }
  };

  const onKeyDown = (e) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      next();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      prev();
    }
  };

  const activeScene = SCENES[active];

  return (
    <section
      id="moments"
      className="scroll-mt-24 overflow-x-clip py-14 sm:scroll-mt-28 sm:py-20 lg:py-28"
    >
      <div className="mx-auto max-w-[1160px] px-4 sm:px-6">
        <SectionHeading
          accentLine="Real-World Scenarios"
          mainLine="At home, on the road, and at 2 AM"
          description="Swipe or tap any scenario to explore how HealthORE adapts seamlessly from quiet daily care to critical emergency handoffs."
        />

        <div className="gsap-carousel-stage">
        {/* ===== Mobile Edge-Aligned Swipe Card Stage (< sm) — zero edge bleed or overflow ===== */}
        <div
          role="region"
          aria-roledescription="carousel"
          aria-label="Real HealthORE clinical scenarios"
          tabIndex={0}
          onKeyDown={onKeyDown}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            dragStartX.current = null;
          }}
          style={{ touchAction: "pan-y" }}
          className="relative mt-8 h-[390px] w-full select-none focus-visible:outline-none sm:hidden"
        >
          {SCENES.map((scene, idx) => {
            const isCurrent = idx === active;
            return (
              <div
                key={scene.id}
                aria-hidden={!isCurrent}
                className={`absolute inset-0 overflow-hidden rounded-[22px] border border-white/20 bg-slate-950 shadow-[0_28px_64px_-24px_rgba(7,8,12,0.58)] transition-opacity duration-300 ${
                  isCurrent ? "z-10 opacity-100" : "pointer-events-none z-0 opacity-0"
                }`}
              >
                <Image
                  src={scene.src}
                  alt={scene.alt}
                  fill
                  priority={idx === 0}
                  sizes="(max-width: 640px) calc(100vw - 32px), 650px"
                  className="object-cover"
                  draggable={false}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      "linear-gradient(180deg, rgba(7, 8, 12, 0.14) 0%, rgba(7, 8, 12, 0.24) 45%, rgba(7, 8, 12, 0.9) 100%)",
                  }}
                />
                <div className="absolute inset-x-3.5 top-3.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full border border-white/20 bg-slate-950/55 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-md">
                    {scene.category}
                  </span>
                  <span className={`${MONO} rounded-full border border-white/20 bg-slate-950/55 px-3 py-1 text-[10.5px] font-medium text-teal-300 backdrop-blur-md`}>
                    {scene.metric}
                  </span>
                </div>
                <div className="absolute inset-x-3 bottom-3 rounded-2xl border border-white/15 bg-slate-950/65 p-4 text-white backdrop-blur-xl">
                  <h3 className="font-landing-headline text-[18px] leading-snug font-semibold tracking-[-0.02em] text-white">
                    {scene.title}
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-[1.55] text-slate-200/90">
                    {scene.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* ===== Desktop & Tablet 3D Rotating Perspective Card Stage (sm+) ===== */}
        <div
          role="region"
          aria-roledescription="carousel"
          aria-label="Real HealthORE clinical scenarios"
          tabIndex={0}
          onKeyDown={onKeyDown}
          onMouseEnter={() => setHovering(true)}
          onMouseLeave={() => setHovering(false)}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            dragStartX.current = null;
          }}
          style={{ touchAction: "pan-y" }}
          className="carousel-3d-stage relative mx-auto mt-14 hidden h-[460px] w-full cursor-grab select-none focus-visible:outline-none active:cursor-grabbing sm:block"
        >
          <div className="carousel-3d-track relative flex h-full w-full items-center justify-center">
            {SCENES.map((scene, idx) => {
              const offset = getSignedOffset(idx, active, SCENES.length);
              const abs = Math.abs(offset);
              const isCenter = offset === 0;

              const translateXPercent = isCenter ? 0 : abs === 1 ? offset * 55 : offset * 80;
              const translateZPx = isCenter ? 120 : abs === 1 ? -48 : -220;
              const rotateYDeg = offset * -24;
              const scale = isCenter ? 1 : abs === 1 ? 0.87 : 0.72;
              const opacity = isCenter ? 1 : abs === 1 ? 1 : 0.34;
              const zIndex = 30 - abs * 10;

              return (
                <div
                  key={scene.id}
                  onClick={() => {
                    if (!isCenter) setActive(idx);
                  }}
                  aria-hidden={!isCenter}
                  style={{
                    transform: `translate3d(${translateXPercent}%, 0, ${translateZPx}px) rotateY(${rotateYDeg}deg) scale(${scale})`,
                    opacity,
                    zIndex,
                  }}
                  className={`carousel-3d-card absolute h-[430px] w-[76vw] max-w-[650px] overflow-hidden rounded-[26px] border bg-slate-950 shadow-[0_36px_80px_-26px_rgba(7,8,12,0.58)] ${
                    isCenter
                      ? "border-white/30 dark:border-white/18"
                      : abs === 1
                      ? "cursor-pointer border-white/15"
                      : "pointer-events-none border-white/10"
                  }`}
                >
                  <Image
                    src={scene.src}
                    alt={scene.alt}
                    fill
                    sizes="(max-width: 640px) 100vw, 650px"
                    className="object-cover"
                    draggable={false}
                  />

                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background: isCenter
                        ? "linear-gradient(180deg, rgba(7, 8, 12, 0.08) 0%, rgba(7, 8, 12, 0.22) 48%, rgba(7, 8, 12, 0.88) 100%)"
                        : "linear-gradient(180deg, rgba(7, 8, 12, 0.42) 0%, rgba(7, 8, 12, 0.56) 50%, rgba(7, 8, 12, 0.92) 100%)",
                    }}
                  />

                  {/* Minimal Monochrome Frosted Corner Metadata */}
                  {isCenter && (
                    <div className="absolute inset-x-5 top-5 flex items-center justify-between gap-2">
                      <span className="rounded-full border border-white/20 bg-slate-950/50 px-3 py-1 text-[11.5px] font-medium text-white backdrop-blur-md">
                        {scene.category}
                      </span>
                      <span className={`${MONO} rounded-full border border-white/20 bg-slate-950/50 px-3 py-1 text-[11px] font-medium text-teal-300 backdrop-blur-md`}>
                        {scene.metric}
                      </span>
                    </div>
                  )}

                  {/* Minimal Bottom Editorial Caption */}
                  {abs <= 1 && (
                    <div
                      className={`absolute inset-x-5 bottom-5 rounded-2xl border border-white/15 bg-slate-950/60 text-white backdrop-blur-xl ${
                        isCenter ? "p-5" : "p-3.5"
                      }`}
                    >
                      <h3
                        className={`font-landing-headline font-semibold tracking-[-0.02em] text-white ${
                          isCenter ? "text-[22px]" : "text-[16.5px]"
                        }`}
                      >
                        {scene.title}
                      </h3>
                      {isCenter && (
                        <p className="mt-1.5 text-[13.5px] leading-[1.55] text-slate-300">
                          {scene.description}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        </div>

        {/* Minimal Centered Bottom Controls */}
        <div className="mt-6 flex flex-col gap-3 border-t border-slate-900/[0.07] pt-4 sm:mt-8 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:pt-5 dark:border-white/[0.07]">
          <div className="flex items-center justify-between gap-2 sm:contents">
            <div className="flex items-center">
              {SCENES.map((scene, idx) => {
                const isCurrent = idx === active;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => setActive(idx)}
                    aria-label={`View ${scene.title}`}
                    aria-current={isCurrent ? "true" : undefined}
                    className="group inline-flex h-8 min-w-5 cursor-pointer items-center justify-center rounded-full px-1 sm:min-w-8 sm:px-1.5"
                  >
                    <span
                      aria-hidden="true"
                      className={`block h-1.5 rounded-full transition-[width,background-color] duration-300 ${
                        isCurrent
                          ? "w-6 bg-slate-950 sm:w-8 dark:bg-teal-400"
                          : "w-1.5 bg-slate-300 group-hover:bg-slate-500 dark:bg-white/20 dark:group-hover:bg-white/40"
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 sm:order-3 sm:gap-2">
              <button
                type="button"
                onClick={() => setPaused((v) => !v)}
                aria-pressed={paused}
                aria-label={paused ? "Resume automatic carousel rotation" : "Pause automatic carousel rotation"}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-slate-900/10 px-3 text-[12px] font-medium text-slate-600 transition-colors hover:text-slate-950 dark:border-white/10 dark:text-slate-300 dark:hover:text-white"
              >
                {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                <span>{paused ? "Play" : "Auto"}</span>
              </button>
              <button
                type="button"
                onClick={prev}
                aria-label="Previous scene"
                className="inline-grid h-8 w-8 place-items-center rounded-full border border-slate-900/10 text-slate-800 transition-colors hover:bg-slate-950/[0.05] dark:border-white/12 dark:text-slate-100 dark:hover:bg-white/[0.08]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={next}
                aria-label="Next scene"
                className="inline-grid h-8 w-8 place-items-center rounded-full bg-slate-950 text-white transition-colors hover:bg-slate-800 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <p className={`${MONO} text-center text-[11.5px] tabular-nums sm:order-2 ${SUB}`}>
            {String(active + 1).padStart(2, "0")} / {String(SCENES.length).padStart(2, "0")} ·{" "}
            <span className={INK}>{activeScene.category}</span>
          </p>
        </div>
      </div>
    </section>
  );
}
