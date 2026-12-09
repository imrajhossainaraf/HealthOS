"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { ChevronRight } from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import LandingBackdrop from "@/components/landing/LandingBackdrop";
import ElevatedNavbar from "@/components/landing/ElevatedNavbar";
import FloatingHeroStage from "@/components/landing/FloatingHeroStage";
import OrbitalEcosystem from "@/components/landing/OrbitalEcosystem";
import BentoShowcase from "@/components/landing/BentoShowcase";
import Carousel3D from "@/components/landing/Carousel3D";
import OrganizationsSection from "@/components/landing/OrganizationsSection";

const INK = "text-slate-950 dark:text-white";
const SUB = "text-slate-600 dark:text-slate-400";

export default function Landing() {
  const rootRef = useRef(null);

  // Lazy-load GSAP after initial paint so hero SSR text (LCP) stays permanently
  // visible at opacity: 1 and scroll-only choreography never blocks hydration.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let cancelled = false;
    let ctx = null;
    let rafId = 0;

    rafId = window.requestAnimationFrame(() => {
      Promise.all([import("gsap"), import("gsap/ScrollTrigger")])
        .then(([{ default: gsap }, { ScrollTrigger }]) => {
          if (cancelled || !rootRef.current) return;
          gsap.registerPlugin(ScrollTrigger);
          ScrollTrigger.config({ ignoreMobileResize: true });

          const vh = window.innerHeight;
          const isBelowFold = (el) => el && el.getBoundingClientRect().top > vh * 0.92;

          // Batch all layout reads up front to avoid read-write-read forced reflows.
          const revealEls = Array.from(root.querySelectorAll(".gsap-reveal")).filter(isBelowFold);
          const underlinePaths = Array.from(root.querySelectorAll(".gsap-underline path")).filter(
            isBelowFold
          );
          const underlineLengths = underlinePaths.map((path) =>
            typeof path.getTotalLength === "function" ? path.getTotalLength() : 420
          );
          const orbitStage = root.querySelector(".gsap-orbit-stage");
          const shouldRevealOrbit = isBelowFold(orbitStage);
          const bentoCards = Array.from(root.querySelectorAll(".bento-card")).filter(isBelowFold);
          const carouselStage = root.querySelector(".gsap-carousel-stage");
          const shouldRevealCarousel = isBelowFold(carouselStage);
          const orgCard = root.querySelector(".gsap-org-card");
          const shouldRevealOrg = isBelowFold(orgCard);

          ctx = gsap.context(() => {
            // 1. Scroll-scrubbed 3D straightening on the Flagship Hero Workspace
            // (never touches hero text opacity so SSR LCP stays locked at initial paint)
            gsap.fromTo(
              ".hero-workspace-tilt",
              { rotateX: 7, scale: 0.975, transformPerspective: 1500 },
              {
                rotateX: 0,
                scale: 1,
                ease: "none",
                scrollTrigger: {
                  trigger: "#hero-section",
                  start: "top top",
                  end: "bottom 40%",
                  scrub: 0.9,
                },
              }
            );

            // 2. Subtle depth parallax on backdrop aurora & flanking hero cards
            gsap.to(".backdrop-orb-a", {
              yPercent: 18,
              ease: "none",
              scrollTrigger: {
                trigger: root,
                start: "top top",
                end: "bottom bottom",
                scrub: 1.4,
              },
            });

            gsap.to(".hero-sat-a", {
              y: -22,
              ease: "none",
              scrollTrigger: {
                trigger: "#hero-section",
                start: "top top",
                end: "bottom top",
                scrub: 0.85,
              },
            });

            gsap.to(".hero-sat-b", {
              y: -30,
              ease: "none",
              scrollTrigger: {
                trigger: "#hero-section",
                start: "top top",
                end: "bottom top",
                scrub: 1.05,
              },
            });

            // 3. Section headings + smooth vector underline stroke draw (below fold only)
            revealEls.forEach((el) => {
              gsap.from(el, {
                y: 22,
                opacity: 0,
                duration: 0.65,
                ease: "power3.out",
                scrollTrigger: {
                  trigger: el,
                  start: "top 90%",
                  once: true,
                },
              });
            });

            underlinePaths.forEach((path, idx) => {
              const len = underlineLengths[idx];
              gsap.set(path, { strokeDasharray: len, strokeDashoffset: len });
              gsap.to(path, {
                strokeDashoffset: 0,
                duration: 0.85,
                ease: "power2.out",
                scrollTrigger: {
                  trigger: path,
                  start: "top 90%",
                  once: true,
                },
              });
            });

            // 4. Orbital Arc Wheel Stage Entrance
            if (shouldRevealOrbit && orbitStage) {
              gsap.from(orbitStage, {
                y: 24,
                scale: 0.98,
                opacity: 0,
                duration: 0.72,
                ease: "power3.out",
                scrollTrigger: {
                  trigger: orbitStage,
                  start: "top 88%",
                  once: true,
                },
              });
            }

            // 5. Batched Bento Grid Stagger Reveals
            if (bentoCards.length > 0) {
              gsap.set(bentoCards, { y: 24, scale: 0.975, opacity: 0 });
              ScrollTrigger.batch(bentoCards, {
                start: "top 96%",
                once: true,
                onEnter: (batch) => {
                  gsap.to(batch, {
                    y: 0,
                    scale: 1,
                    opacity: 1,
                    duration: 0.62,
                    ease: "power3.out",
                    stagger: { amount: 0.18, from: "start" },
                    clearProps: "transform",
                  });
                },
              });
            }

            // 6. 3D Carousel & Organizations Entrance
            if (shouldRevealCarousel && carouselStage) {
              gsap.from(carouselStage, {
                y: 26,
                scale: 0.975,
                opacity: 0,
                duration: 0.72,
                ease: "power3.out",
                scrollTrigger: {
                  trigger: carouselStage,
                  start: "top 90%",
                  once: true,
                },
              });
            }

            if (shouldRevealOrg && orgCard) {
              gsap.from(orgCard, {
                y: 24,
                scale: 0.98,
                opacity: 0,
                duration: 0.7,
                ease: "power3.out",
                scrollTrigger: {
                  trigger: orgCard,
                  start: "top 90%",
                  once: true,
                },
              });
            }
          }, root);

          if (document.fonts && document.fonts.status !== "loaded") {
            document.fonts.ready.then(() => {
              if (!cancelled) {
                window.requestAnimationFrame(() => {
                  if (!cancelled) ScrollTrigger.refresh();
                });
              }
            });
          }
        })
        .catch(() => {});
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      ctx?.revert();
    };
  }, []);

  return (
    <div
      ref={rootRef}
      className={`relative min-h-dvh overflow-x-clip font-landing-body ${INK}`}
    >
      <LandingBackdrop />
      <ElevatedNavbar />

      <main>
        {/* ===== Monumental Centered Linear / Apple Formal Hero ===== */}
        <section
          id="hero-section"
          className="relative overflow-x-clip pt-8 pb-10 sm:pt-18 sm:pb-16 lg:pt-24 lg:pb-20"
        >
          {/* Dedicated Hero Banner (Head) Gradient Glow Layer */}
          <div
            aria-hidden="true"
            className="hero-banner-glow pointer-events-none absolute -top-24 inset-x-0 z-0 h-[680px] sm:h-[780px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-28 left-1/2 z-0 h-[360px] w-[min(92vw,920px)] -translate-x-1/2 rounded-full opacity-90 blur-[96px] dark:opacity-100"
            style={{
              background:
                "linear-gradient(120deg, rgba(20, 184, 166, 0.34) 0%, rgba(56, 189, 248, 0.28) 48%, rgba(99, 102, 241, 0.34) 100%)",
            }}
          />

          <div className="relative z-10 mx-auto max-w-[1160px] px-4 sm:px-6">
            <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
              {/* Whisper-thin centered release pill (Linear style) */}
              <Link
                href="/login"
                className="hero-pill group inline-flex max-w-full items-center gap-1.5 rounded-full border border-slate-900/[0.09] bg-white/80 px-3 py-1 text-[11.5px] font-medium text-slate-600 shadow-xs backdrop-blur-md transition-[border-color,color] duration-150 hover:border-slate-900/20 hover:text-slate-950 sm:gap-2 sm:px-3.5 sm:text-[12px] dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-300 dark:hover:border-white/20 dark:hover:text-white"
              >
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-teal-500" />
                <span className="truncate">HealthORE Early Access · Zero-PII Family OS</span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60 transition-transform duration-150 group-hover:translate-x-0.5" />
              </Link>

              {/* Monumental 2-line formal display headline */}
              <h1 className="hero-lead mt-5 font-landing-headline text-[32px] leading-[1.08] font-semibold tracking-[-0.04em] text-balance min-[375px]:text-[36px] sm:mt-7 sm:text-[56px] sm:leading-[1.06] lg:text-[66px]">
                <span className="block text-slate-950 dark:text-white">
                  Your family&apos;s medical memory.
                </span>
                <span className="mt-1 block text-slate-500 dark:text-slate-400">
                  Your lifeline in seconds.
                </span>
              </h1>

              {/* Restrained 2-line centered subtitle */}
              <p
                className={`hero-support mt-4 max-w-[54ch] text-[15px] leading-[1.62] text-pretty sm:mt-6 sm:text-[18px] sm:leading-[1.65] ${SUB}`}
              >
                Meet the new standard for family health and emergency response. Organize daily
                prescriptions, opaque medical QR cards, 3-stage SOS dispatch, and live local care.
              </p>

              {/* Clean Formal CTA Row (Linear primary pill + Apple-style quiet link) */}
              <div className="hero-support mt-6 flex w-full max-w-[290px] flex-col items-stretch justify-center gap-3 sm:mt-8 sm:w-auto sm:max-w-none sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
                <Link
                  href="/login"
                  className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-full bg-slate-950 px-6 py-3 text-[14px] font-medium text-white shadow-[0_14px_34px_-12px_rgba(10,13,20,0.45)] transition-[background-color,transform,box-shadow] duration-150 hover:-translate-y-0.5 hover:bg-slate-800 active:scale-[0.97] dark:bg-teal-500 dark:text-slate-950 dark:shadow-[0_12px_36px_-8px_rgba(20,184,166,0.55)] dark:hover:bg-teal-400"
                >
                  <span>Get started free</span>
                  <ChevronRight className="h-4 w-4" />
                </Link>

                <Link
                  href="/emergency"
                  className="group inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full border border-slate-900/[0.1] bg-white/75 px-5 py-3 text-[14px] font-medium text-slate-800 backdrop-blur-md transition-[border-color,background-color,color] duration-150 hover:border-rose-500/35 hover:text-rose-700 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-200 dark:hover:border-rose-400/40 dark:hover:text-rose-300"
                >
                  <span className="h-2 w-2 shrink-0 rounded-full bg-rose-500" />
                  <span>Emergency 999 &amp; First Aid</span>
                  <ChevronRight className="h-4 w-4 shrink-0 opacity-60 transition-transform duration-150 group-hover:translate-x-0.5" />
                </Link>
              </div>

              <p className={`hero-support mt-4 text-[12px] leading-relaxed sm:text-[12.5px] ${SUB}`}>
                Free during early access · No account required for 999 dialing or offline First Aid
              </p>
            </div>

            {/* Flagship 3D Floating Desktop Workspace Showcase */}
            <div className="hero-stage-in">
              <FloatingHeroStage />
            </div>
          </div>
        </section>

        {/* ===== Orbital Arc Wheel + Depth-Blurred Stack ===== */}
        <OrbitalEcosystem />

        {/* ===== Minimal Formal 12-Column Interactive Bento Grid ===== */}
        <BentoShowcase />

        {/* ===== 3D Rotating Card Carousel ===== */}
        <Carousel3D />

        {/* ===== Formal Enterprise Organizations Section ===== */}
        <OrganizationsSection />
      </main>

      {/* ===== Ultra-Minimal Architectural Footer ===== */}
      <footer className="border-t border-slate-900/[0.08] py-9 dark:border-white/[0.08]">
        <div className="mx-auto max-w-[1160px] px-4 sm:px-6">
          <div className="flex flex-col items-center justify-between gap-5 md:flex-row">
            <div className="flex shrink-0 items-center gap-2.5">
              <BrandLogo className="h-6.5 w-auto shrink-0 object-contain" />
              <span className={`font-landing-headline text-[14.5px] font-semibold ${INK}`}>
                HealthORE
              </span>
              <span className="hidden text-slate-300 lg:inline dark:text-slate-700">·</span>
              <span className={`hidden text-[12.5px] lg:inline ${SUB}`}>
                Family Care &amp; Emergency OS
              </span>
            </div>

            <nav
              aria-label="Footer navigation"
              className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2.5 text-[13px] font-medium md:justify-end lg:gap-x-6"
            >
              <a
                href="#ecosystem"
                className={`${SUB} whitespace-nowrap transition-colors hover:text-slate-950 dark:hover:text-white`}
              >
                Architecture
              </a>
              <a
                href="#bento"
                className={`${SUB} whitespace-nowrap transition-colors hover:text-slate-950 dark:hover:text-white`}
              >
                Platform
              </a>
              <a
                href="#moments"
                className={`${SUB} whitespace-nowrap transition-colors hover:text-slate-950 dark:hover:text-white`}
              >
                Scenarios
              </a>
              <Link
                href="/emergency"
                className="whitespace-nowrap text-rose-700 transition-colors hover:underline dark:text-rose-400"
              >
                Emergency 999
              </Link>
              <Link
                href="/privacy"
                className={`${SUB} whitespace-nowrap transition-colors hover:text-slate-950 dark:hover:text-white`}
              >
                Privacy
              </Link>
              <Link
                href="/terms"
                className={`${SUB} whitespace-nowrap transition-colors hover:text-slate-950 dark:hover:text-white`}
              >
                Terms
              </Link>
              <Link
                href="/login"
                className={`${INK} whitespace-nowrap transition-colors hover:underline`}
              >
                Log in
              </Link>
            </nav>
          </div>

          <div
            className={`mt-6 flex flex-col items-center justify-between gap-2.5 border-t border-slate-900/[0.06] pt-5 text-[12px] sm:flex-row dark:border-white/[0.06] ${SUB}`}
          >
            <p className="text-center sm:text-left">
              © 2026 HealthORE. Family Care &amp; Emergency OS.
            </p>
            <p className="text-center sm:text-right">
              Informational only — always consult a doctor ·{" "}
              <a
                href="tel:999"
                className="whitespace-nowrap font-medium text-rose-700 hover:underline dark:text-rose-400"
              >
                Emergency: 999
              </a>
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
