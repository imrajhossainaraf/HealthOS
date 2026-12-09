"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  LayoutDashboard,
  Siren,
  Hospital,
  FileText,
  IdCard,
  UsersRound,
  Droplet,
  Bell,
  History,
  Sparkles,
  LogOut,
  Menu,
  X,
  Settings,
  LayoutGrid,
  ChevronDown,
  Check,
  Globe,
  User,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useBeaconContext } from "@/lib/beacon";
import { useActiveMember } from "@/lib/activeMember";
import { useCopilot } from "@/lib/copilot";
import { useI18n } from "@/lib/i18n";
import ThemeToggle from "@/components/ThemeToggle";
import NotificationBell, { NotificationPopover } from "@/components/NotificationBell";
import { BrandWordmark, SpecularTopLine } from "@/components/ui/WorkspacePrimitives";

const CopilotDrawer = dynamic(() => import("@/components/CopilotDrawer"), {
  ssr: false,
});

const PRIMARY_NAV = [
  { href: "/dashboard", key: "nav.today", label: "Today", Icon: LayoutDashboard },
  { href: "/emergency", key: "nav.emergency", label: "Emergency", Icon: Siren },
  { href: "/hospitals", key: "nav.careFinder", label: "Care Finder", Icon: Hospital },
  { href: "/docs", key: "nav.careVault", label: "Care Vault", Icon: FileText },
  { href: "/family", key: "nav.family", label: "Family", Icon: UsersRound },
];

const MORE_NAV = [
  {
    href: "/profile",
    key: "nav.healthId",
    label: "Health ID",
    desc: "Opaque QR card & lock-screen",
    Icon: IdCard,
    accent: "text-blue-600 dark:text-blue-400",
  },
  {
    href: "/community",
    key: "nav.blood",
    label: "Blood Network",
    desc: "Urgent requests & masked donors",
    Icon: Droplet,
    accent: "text-rose-600 dark:text-rose-400",
  },
  {
    href: "/alerts",
    key: "nav.liveAlerts",
    label: "Live Alerts",
    desc: "Real-time community SOS feed",
    Icon: Bell,
    accent: "text-violet-600 dark:text-violet-400",
  },
  {
    href: "/emergency-history",
    key: "nav.incidentLog",
    label: "Incident Log",
    desc: "Private timestamped audit log",
    Icon: History,
    accent: "text-zinc-700 dark:text-zinc-300",
  },
  {
    href: "/ai-assistant",
    key: "nav.copilot",
    label: "AI Care Copilot",
    desc: "Full-screen clinical guidance",
    Icon: Sparkles,
    accent: "text-violet-600 dark:text-violet-400",
  },
];

const MOBILE_SHEET_LINKS = [
  { href: "/profile", label: "Health ID", Icon: IdCard, accent: "text-blue-600 dark:text-blue-400" },
  { href: "/family", label: "Family Circle", Icon: UsersRound, accent: "text-violet-600 dark:text-violet-400" },
  { href: "/community", label: "Blood Network", Icon: Droplet, accent: "text-rose-600 dark:text-rose-400" },
  { href: "/alerts", label: "Live Alerts", Icon: Bell, accent: "text-violet-600 dark:text-violet-400" },
  { href: "/emergency-history", label: "Incident Log", Icon: History, accent: "text-zinc-700 dark:text-zinc-300" },
  { href: "/account", label: "Account & Security", Icon: Settings, accent: "text-blue-600 dark:text-blue-400" },
];

function isShellHidden(pathname, status) {
  if (status !== "authed") return true;
  return (
    pathname === "/" ||
    pathname === "/login" ||
    pathname === "/privacy" ||
    pathname === "/terms" ||
    pathname.startsWith("/u/") ||
    pathname.startsWith("/p/") ||
    pathname.startsWith("/doctor/") ||
    pathname.startsWith("/summary/") ||
    pathname.startsWith("/invite/") ||
    pathname.startsWith("/blood/")
  );
}

function getInitials(name, fallback = "H") {
  return (
    (name || fallback)
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || "")
      .join("") || "H"
  );
}

export default function AppShell({ children }) {
  const pathname = usePathname();
  const { user, status, logout } = useAuth();
  const { connected, recentAlerts, refreshNotifications } = useBeaconContext();
  const { members, activeMember, activeMemberId, setActiveMemberId } = useActiveMember();
  const { setOpen: setCopilotOpen } = useCopilot();
  const { lang, setLang, t } = useI18n();

  const [scrolled, setScrolled] = useState(false);
  // Scope popover state to pathname so navigating automatically closes open menus cleanly.
  const [openMenu, setOpenMenu] = useState({ type: null, path: null });
  const navRef = useRef(null);
  const mobileFloatingRef = useRef(null);
  const progressRef = useRef(null);

  const activeMenu = openMenu.path === pathname ? openMenu.type : null;
  const moreOpen = activeMenu === "more";
  const notifOpen = activeMenu === "notifications";
  const profileOpen = activeMenu === "profile";
  const mobileMenuOpen = activeMenu === "mobile";

  const closeMenus = () => setOpenMenu({ type: null, path: null });
  const toggleMenu = (type) =>
    setOpenMenu((cur) =>
      cur.type === type && cur.path === pathname
        ? { type: null, path: null }
        : { type, path: pathname }
    );

  // Subtle elevated scroll state & purple-blue hairline scroll progress (mirrors ElevatedNavbar)
  useEffect(() => {
    if (isShellHidden(pathname, status)) return;
    let rafId = 0;

    const update = () => {
      const y = window.scrollY;
      setScrolled(y > 16);
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = docHeight > 0 ? Math.min(1, Math.max(0, y / docHeight)) : 0;
      if (progressRef.current) {
        progressRef.current.style.transform = `scaleX(${ratio})`;
      }
    };

    const onScroll = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        update();
      });
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [pathname, status]);

  // Dismiss menus on Escape or outside click
  useEffect(() => {
    if (!activeMenu) return;
    const onKey = (e) => {
      if (e.key === "Escape") setOpenMenu({ type: null, path: null });
    };
    const onPointerDown = (e) => {
      if (activeMenu === "mobile") return;
      const inNav = navRef.current?.contains(e.target);
      const inMobileControls = mobileFloatingRef.current?.contains(e.target);
      if (!inNav && !inMobileControls) {
        setOpenMenu({ type: null, path: null });
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, [activeMenu]);

  if (isShellHidden(pathname, status)) {
    if (pathname === "/") {
      return <div className="min-h-dvh flex-1">{children}</div>;
    }
    return <main className="min-h-dvh flex-1">{children}</main>;
  }

  const isActive = (href) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  const isMoreRouteActive = MORE_NAV.some((item) => isActive(item.href));
  const userInitials = getInitials(user?.name || user?.email);

  return (
    <div className="flex min-h-dvh flex-col bg-transparent font-landing-body text-zinc-950 dark:text-white">
      {/* Mobile Fixed Floating Circles (Notification Bell + Theme Toggle, no top navbar) */}
      <div
        ref={mobileFloatingRef}
        className="fixed top-[max(0.75rem,env(safe-area-inset-top))] right-3 z-40 md:hidden"
      >
        <div className="flex items-center gap-2">
          <NotificationBell
            variant="floating"
            open={notifOpen}
            onToggle={() => {
              if (!notifOpen) refreshNotifications();
              toggleMenu("notifications");
            }}
          />
          <ThemeToggle className="app-navbar app-navbar-elevated h-10! w-10!" />
        </div>
        {notifOpen && <NotificationPopover onClose={closeMenus} />}
      </div>

      {/* Tablet & Desktop Elevated Floating Navbar (hidden on mobile phones) */}
      <header
        ref={navRef}
        className="sticky top-[max(0.75rem,env(safe-area-inset-top))] z-40 hidden px-3 sm:px-6 md:block"
      >
        <div className="relative mx-auto max-w-[1280px]">
          <div
            className={`app-navbar relative flex h-[52px] items-center justify-between gap-1.5 overflow-hidden rounded-full px-2.5 sm:h-[56px] sm:gap-2 sm:px-4 ${
              scrolled ? "app-navbar-elevated" : ""
            }`}
          >
            {/* Left: Brand Wordmark */}
            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              <BrandWordmark href="/dashboard" size="responsive" />
            </div>

            {/* Center: Whisper-Clean Horizontal Navigation + More Menu */}
            <nav
              aria-label="Primary navigation"
              className="hidden items-center gap-0.5 lg:flex"
            >
              {PRIMARY_NAV.map((item) => {
                const active = isActive(item.href);
                const showAlertDot = item.href === "/emergency" && recentAlerts.length > 0;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors duration-150 ${
                      active
                        ? "bg-zinc-950/[0.07] text-zinc-950 dark:bg-white/[0.11] dark:text-white"
                        : "text-zinc-600 hover:bg-zinc-950/[0.04] hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-white/[0.05] dark:hover:text-white"
                    }`}
                  >
                    <span>{t(item.key, item.label)}</span>
                    {showAlertDot && (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-rose-500"
                        aria-label="Active alerts"
                      />
                    )}
                  </Link>
                );
              })}

              {/* More Icon Dropdown Trigger */}
              <button
                type="button"
                onClick={() => toggleMenu("more")}
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors duration-150 ${
                  moreOpen || isMoreRouteActive
                    ? "bg-zinc-950/[0.07] text-zinc-950 dark:bg-white/[0.11] dark:text-white"
                    : "text-zinc-600 hover:bg-zinc-950/[0.04] hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-white/[0.05] dark:hover:text-white"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
                <span>More</span>
                {recentAlerts.length > 0 && (
                  <span className="app-mono rounded-full bg-rose-600 px-1.5 py-0.25 text-[10px] font-semibold text-white">
                    {recentAlerts.length}
                  </span>
                )}
                <ChevronDown
                  className={`h-3.5 w-3.5 opacity-65 transition-transform duration-150 ${
                    moreOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
            </nav>

            {/* Right: Copilot, SOS (tablet/desktop; phones have bottom SOS dock), Notifications, Theme, Profile */}
            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              <button
                type="button"
                onClick={() => {
                  closeMenus();
                  setCopilotOpen(true);
                }}
                aria-label="Open AI Care Copilot"
                className="inline-flex h-8.5 w-8.5 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-violet-500/20 bg-violet-500/[0.07] text-[12px] font-medium text-violet-700 transition-colors hover:bg-violet-500/[0.13] sm:w-auto sm:px-3 dark:border-violet-400/25 dark:bg-violet-500/[0.13] dark:text-violet-200 dark:hover:bg-violet-500/[0.2]"
              >
                <Sparkles className="h-3.5 w-3.5 text-violet-600 dark:text-violet-300" />
                <span className="hidden xl:inline">{t("shell.askCopilot", "Copilot")}</span>
                <kbd className="app-mono hidden text-[10px] opacity-75 xl:inline">⌘K</kbd>
              </button>

              <Link
                href="/emergency?sos=1"
                className="app-btn-danger hidden h-8.5 px-3 text-[12px] sm:inline-flex"
              >
                <Siren className="h-3.5 w-3.5" strokeWidth={2} />
                <span>SOS</span>
              </Link>

              <NotificationBell
                open={notifOpen}
                onToggle={() => {
                  if (!notifOpen) refreshNotifications();
                  toggleMenu("notifications");
                }}
              />

              <ThemeToggle className="h-8.5! w-8.5!" />

              {/* Profile Icon Button */}
              <button
                type="button"
                onClick={() => toggleMenu("profile")}
                aria-expanded={profileOpen}
                aria-haspopup="menu"
                aria-label="Profile and Care Context menu"
                title={user?.name || "Profile & Account"}
                className={`relative inline-flex h-8.5 cursor-pointer items-center gap-1.5 rounded-full border p-0.5 transition-colors duration-150 sm:pr-2 ${
                  profileOpen || isActive("/account")
                    ? "border-blue-500/35 bg-blue-500/[0.08] dark:border-violet-400/40 dark:bg-violet-500/[0.14]"
                    : "border-black/[0.09] bg-white/80 hover:border-black/[0.18] dark:border-white/[0.12] dark:bg-white/[0.05] dark:hover:border-white/[0.22]"
                }`}
              >
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-violet-600 text-[11px] font-semibold text-white">
                  {userInitials || <User className="h-3.5 w-3.5" />}
                </span>
                <span
                  className={`absolute bottom-0.5 left-6 h-2 w-2 rounded-full ring-2 ring-white dark:ring-[#0c0d14] ${
                    connected ? "bg-blue-500" : "bg-zinc-400"
                  }`}
                  aria-hidden="true"
                />
                <ChevronDown
                  className={`hidden h-3 w-3 text-zinc-500 transition-transform duration-150 sm:block dark:text-zinc-400 ${
                    profileOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {/* Tablet Menu Trigger (Phones use bottom floating dock's More button) */}
              <button
                type="button"
                onClick={() => toggleMenu("mobile")}
                aria-expanded={mobileMenuOpen}
                aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
                className="hidden h-8.5 w-8.5 shrink-0 cursor-pointer place-items-center rounded-full border border-black/[0.09] text-zinc-800 sm:inline-grid lg:hidden dark:border-white/[0.12] dark:text-zinc-200"
              >
                {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
            </div>

            {/* Razor-thin Blue Scroll Progress Hairline */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-6 bottom-0 h-[1.5px] bg-transparent"
            >
              <div
                ref={progressRef}
                className="h-full w-full origin-left bg-blue-600/80 dark:bg-blue-500/80"
                style={{ transform: "scaleX(0)" }}
              />
            </div>
          </div>

          {/* ===== Elevated Glass "More" Popover Menu ===== */}
          {moreOpen && (
            <div
              role="menu"
              aria-label="More workspaces"
              className="app-panel-elevated animate-enter absolute left-1/2 top-[calc(100%+10px)] z-50 hidden w-[340px] -translate-x-1/2 overflow-hidden p-2 lg:block"
            >
              <SpecularTopLine />
              <div className="space-y-0.5">
                {MORE_NAV.map((item) => {
                  const active = isActive(item.href);
                  const badge =
                    item.href === "/alerts" && recentAlerts.length > 0 ? recentAlerts.length : 0;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      role="menuitem"
                      onClick={closeMenus}
                      className={`flex items-center justify-between gap-3 rounded-2xl px-3 py-2.5 transition-colors duration-150 ${
                        active
                          ? "bg-zinc-950/[0.06] dark:bg-white/[0.09]"
                          : "hover:bg-zinc-950/[0.04] dark:hover:bg-white/[0.055]"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-black/[0.07] bg-black/[0.025] dark:border-white/[0.08] dark:bg-white/[0.04]">
                          <item.Icon className={`h-4 w-4 ${item.accent}`} strokeWidth={1.85} />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-zinc-950 dark:text-white">
                            {t(item.key, item.label)}
                          </p>
                          <p className="truncate text-[11.5px] text-zinc-500 dark:text-zinc-400">
                            {item.desc}
                          </p>
                        </div>
                      </div>
                      {badge > 0 && (
                        <span className="app-mono rounded-full bg-rose-600 px-2 py-0.5 text-[10.5px] font-semibold text-white">
                          {badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          {/* ===== Elevated Glass "Notifications" Popover ===== */}
          {notifOpen && <NotificationPopover onClose={closeMenus} />}

          {/* ===== Elevated Glass "Profile & Care Context" Popover ===== */}
          {profileOpen && (
            <div
              role="menu"
              aria-label="Profile and account options"
              className="app-panel-elevated animate-enter absolute right-0 top-[calc(100%+10px)] z-50 max-h-[calc(100dvh-6rem)] w-[308px] max-w-[calc(100vw-24px)] overflow-y-auto overscroll-contain p-3"
            >
              <SpecularTopLine />

              {/* Signed-In User Header */}
              <div className="flex items-center gap-3 border-b border-black/[0.07] pb-3 dark:border-white/[0.08]">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-violet-600 text-[13px] font-semibold text-white">
                  {userInitials}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-semibold text-zinc-950 dark:text-white">
                    {user?.name || "Account"}
                  </p>
                  <p className="truncate text-[11.5px] text-zinc-500 dark:text-zinc-400">
                    {user?.email}
                  </p>
                </div>
                <span className="app-mono inline-flex items-center gap-1 rounded-full border border-black/[0.08] bg-black/[0.03] px-2 py-0.5 text-[10px] font-medium text-zinc-600 dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-zinc-300">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      connected ? "bg-blue-500" : "bg-zinc-400"
                    }`}
                  />
                  {connected ? t("shell.connected", "Live") : "Offline"}
                </span>
              </div>

              {/* Active Care Context Switcher */}
              <div className="border-b border-black/[0.07] py-3 dark:border-white/[0.08]">
                <div className="mb-2 flex items-center justify-between px-1">
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    {t("shell.careContext", "Care Context")}
                  </span>
                  <Link
                    href="/family"
                    onClick={closeMenus}
                    className="text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                  >
                    {t("shell.manage", "Manage")}
                  </Link>
                </div>
                <div className="space-y-1">
                  {members.map((m) => {
                    const selected = m.id === activeMemberId;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setActiveMemberId(m.id);
                          closeMenus();
                        }}
                        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-[12.5px] transition-colors ${
                          selected
                            ? "bg-blue-500/[0.09] text-zinc-950 dark:bg-violet-500/[0.16] dark:text-white"
                            : "text-zinc-700 hover:bg-black/[0.04] dark:text-zinc-300 dark:hover:bg-white/[0.05]"
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="block truncate font-medium">{m.name}</span>
                          <span className="app-mono block text-[10.5px] text-zinc-500 dark:text-zinc-400">
                            {m.isSelf ? "Primary" : m.relation}
                            {m.bloodGroup ? ` · ${m.bloodGroup}` : ""}
                          </span>
                        </div>
                        {selected && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-violet-300" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Profile & Account Links */}
              <div className="space-y-0.5 border-b border-black/[0.07] py-2 dark:border-white/[0.08]">
                <Link
                  href="/profile"
                  role="menuitem"
                  onClick={closeMenus}
                  className="flex items-center justify-between rounded-xl px-2.5 py-2 text-[13px] font-medium text-zinc-800 transition-colors hover:bg-black/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                >
                  <span className="flex items-center gap-2.5">
                    <IdCard className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    <span>Personal Health ID</span>
                  </span>
                  {activeMember?.bloodGroup && (
                    <span className="app-mono text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                      {activeMember.bloodGroup}
                    </span>
                  )}
                </Link>
                <Link
                  href="/account"
                  role="menuitem"
                  onClick={closeMenus}
                  className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium text-zinc-800 transition-colors hover:bg-black/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                >
                  <Settings className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                  <span>Account &amp; Security</span>
                </Link>
              </div>

              {/* Language & Sign Out */}
              <div className="pt-2.5">
                <div className="mb-2.5 flex items-center justify-between px-2">
                  <span className="inline-flex items-center gap-2 text-[12px] text-zinc-500 dark:text-zinc-400">
                    <Globe className="h-3.5 w-3.5" />
                    <span>Language</span>
                  </span>
                  <div className="app-pill-tabs p-0.5">
                    <button
                      type="button"
                      data-active={lang === "en"}
                      onClick={() => setLang("en")}
                      className="app-pill-tab px-2.5 py-0.5 text-[11px]"
                    >
                      EN
                    </button>
                    <button
                      type="button"
                      data-active={lang === "bn"}
                      onClick={() => setLang("bn")}
                      className="app-pill-tab px-2.5 py-0.5 text-[11px]"
                    >
                      বাংলা
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    closeMenus();
                    logout();
                  }}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium text-zinc-600 transition-colors hover:bg-rose-500/[0.08] hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400"
                >
                  <LogOut className="h-4 w-4" />
                  <span>{t("shell.signOut", "Sign out")}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Main Full-Width Editorial Workspace */}
      <main className="flex-1 pt-[calc(3rem+env(safe-area-inset-top))] pb-[calc(6rem+env(safe-area-inset-bottom))] md:pt-0 lg:pb-12">
        {children}
      </main>

      {/* Minimal Architectural Footer (mirrors Landing.js) */}
      <footer className="hidden border-t border-black/[0.07] lg:block dark:border-white/[0.075]">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between px-6 py-5 text-[12px] text-zinc-500 dark:text-zinc-400">
          <div className="flex items-center gap-2.5">
            <BrandWordmark href="/dashboard" size="sm" />
            <span className="text-zinc-300 dark:text-zinc-700">·</span>
            <span>Family Care &amp; Emergency OS</span>
          </div>
          <p>
            Informational only — always consult a qualified physician ·{" "}
            <a
              href="tel:999"
              className="font-medium text-rose-600 hover:underline dark:text-rose-400"
            >
              Emergency: 999
            </a>
          </p>
        </div>
      </footer>

      {/* Floating Mobile Pill Bottom Dock */}
      <nav
        aria-label="Mobile navigation"
        className="app-navbar app-navbar-elevated fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 grid grid-cols-5 rounded-full px-1.5 py-1.5 lg:hidden"
      >
        <MobileTab
          href="/dashboard"
          label="Today"
          Icon={LayoutDashboard}
          active={isActive("/dashboard")}
        />
        <MobileTab
          href="/hospitals"
          label="Care"
          Icon={Hospital}
          active={isActive("/hospitals")}
        />
        <Link
          href="/emergency"
          className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-rose-600 dark:text-rose-400"
        >
          <span
            className={`grid h-8 w-11 place-items-center rounded-full transition-colors ${
              isActive("/emergency")
                ? "bg-rose-600 text-white"
                : "border border-rose-500/25 bg-rose-500/[0.1] text-rose-600 dark:text-rose-400"
            }`}
          >
            <Siren className="h-4 w-4" strokeWidth={2.1} />
          </span>
          <span>SOS</span>
        </Link>
        <MobileTab href="/docs" label="Vault" Icon={FileText} active={isActive("/docs")} />
        <button
          type="button"
          onClick={() => toggleMenu("mobile")}
          aria-expanded={mobileMenuOpen}
          className={`flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            mobileMenuOpen || isMoreRouteActive
              ? "text-violet-600 dark:text-violet-400"
              : "text-zinc-500 dark:text-zinc-400"
          }`}
        >
          <span className="grid h-8 w-8 place-items-center">
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <LayoutGrid className="h-4 w-4" />}
          </span>
          <span>More</span>
        </button>
      </nav>

      {/* Mobile Elevated Glass Slide-Up Sheet */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            onClick={closeMenus}
            className="fixed inset-0 bg-black/50 backdrop-blur-[4px]"
          />
          <div className="app-panel-elevated relative z-10 max-h-[85dvh] overflow-y-auto overscroll-contain rounded-t-[28px] rounded-b-none border-x-0 border-b-0 px-4 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:px-5">
            <SpecularTopLine />
            <div
              aria-hidden="true"
              className="mx-auto mb-3 h-1 w-10 rounded-full bg-zinc-900/15 dark:bg-white/20"
            />
            <div className="mb-4 flex items-center justify-between border-b border-black/[0.07] pb-3.5 dark:border-white/[0.08]">
              <BrandWordmark size="sm" suffix="Workspaces" />
              <button
                type="button"
                onClick={closeMenus}
                aria-label="Close navigation menu"
                className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border border-black/[0.09] text-zinc-600 hover:text-zinc-950 dark:border-white/[0.12] dark:text-zinc-300 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-4">
              <label className="mb-1.5 block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                Care Context
              </label>
              <select
                value={activeMemberId}
                onChange={(e) => setActiveMemberId(e.target.value)}
                className="app-select sm:text-[13px]"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} {m.isSelf ? "(Myself)" : `(${m.relation})`}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {MOBILE_SHEET_LINKS.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={closeMenus}
                    className={`flex min-h-[44px] items-center gap-2 rounded-2xl border px-3 py-2.5 text-[12.5px] font-medium transition-colors ${
                      active
                        ? "border-blue-500/30 bg-blue-500/[0.08] text-zinc-950 dark:border-violet-400/35 dark:bg-violet-500/[0.14] dark:text-white"
                        : "app-tile text-zinc-800 dark:text-zinc-200"
                    }`}
                  >
                    <item.Icon className={`h-4 w-4 shrink-0 ${item.accent}`} strokeWidth={1.85} />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-black/[0.07] pt-3.5 dark:border-white/[0.08]">
              <span className="inline-flex items-center gap-2 text-[12.5px] text-zinc-500 dark:text-zinc-400">
                <Globe className="h-3.5 w-3.5" />
                <span>Language</span>
              </span>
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
            </div>

            <div className="mt-3.5 grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  closeMenus();
                  setCopilotOpen(true);
                }}
                className="app-btn-accent px-4 py-2.5 text-[13px]"
              >
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>AI Care Copilot</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  closeMenus();
                  logout();
                }}
                className="app-btn-secondary px-4 py-2.5 text-[13px]"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <CopilotDrawer />
    </div>
  );
}

function MobileTab({ href, label, Icon, active }) {
  return (
    <Link
      href={href}
      className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
        active
          ? "text-blue-600 dark:text-blue-400"
          : "text-zinc-500 dark:text-zinc-400"
      }`}
    >
      <span className="grid h-8 w-8 place-items-center">
        <Icon className="h-4 w-4" strokeWidth={active ? 2.15 : 1.75} />
      </span>
      <span>{label}</span>
    </Link>
  );
}
