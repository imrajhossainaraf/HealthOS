"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronRight, Menu, Siren, X } from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import ThemeToggle from "@/components/ThemeToggle";

const NAV_LINKS = [
  { href: "#ecosystem", id: "ecosystem", label: "Architecture" },
  { href: "#bento", id: "bento", label: "Platform" },
  { href: "#moments", id: "moments", label: "Scenarios" },
  { href: "#organizations", id: "organizations", label: "Enterprise" },
];

export default function ElevatedNavbar() {
  const [scrolled, setScrolled] = useState(false);
  const [activeId, setActiveId] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const progressRef = useRef(null);

  useEffect(() => {
    let rafId = 0;

    const updateScroll = () => {
      // Perform all DOM geometry reads before any style writes to prevent forced reflows.
      const y = window.scrollY;
      if (y === 0) {
        if (progressRef.current) {
          progressRef.current.style.transform = "scaleX(0)";
        }
        setScrolled(false);
        setActiveId("");
        return;
      }

      const docHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      const ratio = docHeight > 0 ? Math.min(1, Math.max(0, y / docHeight)) : 0;

      let current = "";
      for (const item of NAV_LINKS) {
        const section = document.getElementById(item.id);
        if (!section) continue;
        const rect = section.getBoundingClientRect();
        if (rect.top <= 200 && rect.bottom > 160) {
          current = item.id;
        }
      }

      if (progressRef.current) {
        progressRef.current.style.transform = `scaleX(${ratio})`;
      }
      setScrolled(y > 20);
      setActiveId(current);
    };

    const onScroll = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        updateScroll();
      });
    };

    if (window.scrollY > 0) {
      updateScroll();
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  return (
    <>
      {/* Sticky wrapper carries NO transform so backdrop-filter remains native */}
      <header className="sticky top-[max(0.75rem,env(safe-area-inset-top))] z-50 px-3 sm:px-6">
        <div
          className={`nav-glass relative mx-auto flex h-[52px] items-center justify-between gap-1.5 overflow-hidden rounded-full px-2.5 sm:h-[56px] sm:gap-2 sm:px-5 ${
            scrolled
              ? "nav-glass-elevated max-w-[960px]"
              : "max-w-[1120px]"
          }`}
        >
          {/* Minimal Formal Brand */}
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full py-1 pr-0.5 sm:gap-2 sm:pr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
          >
            <BrandLogo className="h-6 w-auto shrink-0 object-contain sm:h-7.5" />
            <span className="font-landing-headline text-[14.5px] font-semibold tracking-[-0.02em] text-slate-950 sm:text-[15.5px] dark:text-white">
              HealthORE
            </span>
          </Link>

          {/* Whisper-clean horizontal navigation links (Linear / Apple style) */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-1 md:flex"
          >
            {NAV_LINKS.map((item) => {
              const active = activeId === item.id;
              return (
                <a
                  key={item.href}
                  href={item.href}
                  className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors duration-150 ${
                    active
                      ? "bg-slate-950/[0.06] text-slate-950 dark:bg-white/[0.1] dark:text-white"
                      : "text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          {/* Formal Right Actions */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <ThemeToggle className="h-8! w-8!" />

            <Link
              href="/login"
              className="hidden rounded-full px-3 py-1.5 text-[13px] font-medium text-slate-600 transition-colors hover:text-slate-950 sm:inline-flex dark:text-slate-300 dark:hover:text-white"
            >
              Log in
            </Link>

            <Link
              href="/login"
              className="inline-flex items-center gap-1 rounded-full bg-slate-950 px-3 py-1.5 text-[12px] font-medium whitespace-nowrap text-white shadow-[0_1px_2px_rgba(0,0,0,0.2)] transition-[background-color,transform] duration-150 hover:bg-slate-800 active:scale-[0.97] sm:px-4 sm:text-[13px] dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
            >
              <span>Sign up</span>
              <ChevronRight className="h-3.5 w-3.5 opacity-80" />
            </Link>

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-expanded={mobileOpen}
              aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
              className="inline-grid h-8 w-8 shrink-0 place-items-center rounded-full border border-slate-900/10 text-slate-800 md:hidden dark:border-white/12 dark:text-slate-200"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>

          {/* Hairline bottom scroll progress bar */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-6 bottom-0 h-[1.5px] bg-transparent"
          >
            <div
              ref={progressRef}
              className="h-full w-full origin-left bg-gradient-to-r from-teal-500/80 via-teal-400 to-indigo-400/80"
              style={{ transform: "scaleX(0)" }}
            />
          </div>
        </div>
      </header>

      {/* Mobile Minimal Glass Sheet */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-[4px]"
          />
          <div className="nav-glass nav-glass-elevated relative z-10 mx-3 mt-[calc(4.75rem+env(safe-area-inset-top))] flex max-h-[calc(100dvh-6rem)] flex-col gap-1 overflow-y-auto overscroll-contain rounded-3xl p-4">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center justify-between rounded-xl px-4 py-3 text-[14.5px] font-medium text-slate-900 transition-colors hover:bg-slate-950/[0.05] dark:text-slate-100 dark:hover:bg-white/[0.06]"
              >
                <span>{item.label}</span>
                <ChevronRight className="h-4 w-4 opacity-50" />
              </a>
            ))}
            <div className="my-2 h-px bg-slate-900/8 dark:bg-white/10" />
            <div className="grid grid-cols-1 gap-2 min-[340px]:grid-cols-2">
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-900/10 py-2.5 text-[13.5px] font-medium text-slate-900 dark:border-white/12 dark:text-slate-100"
              >
                Log in
              </Link>
              <Link
                href="/emergency"
                onClick={() => setMobileOpen(false)}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-rose-600 py-2.5 text-[13.5px] font-medium text-white"
              >
                <Siren className="h-3.5 w-3.5" />
                <span>Emergency 999</span>
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
