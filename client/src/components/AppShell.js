"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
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
  UserCheck,
  Settings,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useBeaconContext } from "@/lib/beacon";
import { useActiveMember } from "@/lib/activeMember";
import { useCopilot } from "@/lib/copilot";
import { useI18n } from "@/lib/i18n";
import BrandLogo from "@/components/BrandLogo";
import CopilotDrawer from "@/components/CopilotDrawer";
import ThemeToggle from "@/components/ThemeToggle";

const PRIMARY_NAV = [
  { href: "/dashboard", key: "nav.today", label: "Today", Icon: LayoutDashboard },
  { href: "/emergency", key: "nav.emergency", label: "Emergency", Icon: Siren },
  { href: "/hospitals", key: "nav.careFinder", label: "Care Finder", Icon: Hospital },
  { href: "/docs", key: "nav.careVault", label: "Care Vault", Icon: FileText },
  { href: "/profile", key: "nav.healthId", label: "Health ID", Icon: IdCard },
  { href: "/family", key: "nav.family", label: "Family", Icon: UsersRound },
  { href: "/community", key: "nav.blood", label: "Blood Network", Icon: Droplet },
];

const SECONDARY_NAV = [
  { href: "/alerts", key: "nav.liveAlerts", label: "Live Alerts", Icon: Bell },
  { href: "/emergency-history", key: "nav.incidentLog", label: "Incident Log", Icon: History },
];

const ROUTE_TITLES = [
  { prefix: "/dashboard", title: "Today" },
  { prefix: "/emergency-history", title: "Incident Log" },
  { prefix: "/emergency", title: "Emergency" },
  { prefix: "/hospitals", title: "Care Finder" },
  { prefix: "/docs", title: "Care Vault" },
  { prefix: "/profile", title: "Health ID" },
  { prefix: "/family", title: "Family Care Circle" },
  { prefix: "/community", title: "Blood Network" },
  { prefix: "/alerts", title: "Live Alerts" },
  { prefix: "/ai-assistant", title: "AI Care Copilot" },
  { prefix: "/account", title: "Account & Security" },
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
    pathname.startsWith("/summary/") ||
    pathname.startsWith("/invite/") ||
    pathname.startsWith("/blood/")
  );
}

export default function AppShell({ children }) {
  const pathname = usePathname();
  const { user, status, logout } = useAuth();
  const { connected, recentAlerts } = useBeaconContext();
  const { members, activeMemberId, setActiveMemberId } = useActiveMember();
  const { setOpen: setCopilotOpen } = useCopilot();
  const { lang, toggleLang, t } = useI18n();
  const [menuOpenPath, setMenuOpenPath] = useState(null);

  const mobileMenuOpen = menuOpenPath === pathname;
  const closeMobileMenu = () => setMenuOpenPath(null);
  const toggleMobileMenu = () =>
    setMenuOpenPath((cur) => (cur === pathname ? null : pathname));

  if (isShellHidden(pathname, status)) {
    if (pathname === "/") {
      return <div className="min-h-screen flex-1">{children}</div>;
    }
    return <main className="min-h-screen flex-1">{children}</main>;
  }

  const isActive = (href) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  const pageTitle =
    ROUTE_TITLES.find((r) => pathname.startsWith(r.prefix))?.title || "HealthORE";

  const initials = (user?.name || user?.email || "H")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");

  return (
    <div className="min-h-screen bg-transparent text-text">
      {/* Desktop Left Sidebar */}
      <aside className="glass-sidebar hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex lg:w-64 lg:flex-col">
        {/* Brand */}
        <div className="flex h-14 items-center justify-between border-b border-border px-4">
          <Link href="/dashboard" className="flex items-center gap-2.5 font-display text-base font-bold">
            <BrandLogo className="h-7 w-auto shrink-0 object-contain" />
            <span>
              Health<span className="text-primary">ORE</span>
            </span>
          </Link>
          <span className="rounded-full border border-border bg-base px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
            Free
          </span>
        </div>

        {/* Care Member Switcher */}
        <div className="border-b border-border px-3 py-3">
          <div className="mb-1 flex items-center justify-between px-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">
              {t("shell.careContext", "Care Context")}
            </span>
            <Link href="/family" className="text-[11px] font-medium text-primary hover:underline">
              {t("shell.manage", "Manage")}
            </Link>
          </div>
          <div className="relative">
            <UserCheck className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-primary" />
            <select
              value={activeMemberId}
              onChange={(e) => setActiveMemberId(e.target.value)}
              aria-label="Switch active care member"
              className="w-full rounded-lg border border-border bg-base py-1.5 pl-8 pr-2 text-xs font-medium text-text outline-none focus:border-primary/60"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} {m.isSelf ? "(Myself)" : `(${m.relation})`}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Primary & Secondary Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 py-3">
          <ul className="space-y-0.5">
            {PRIMARY_NAV.map((item) => {
              const active = isActive(item.href);
              const showAlertDot = item.href === "/emergency" && recentAlerts.length > 0;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      active
                        ? "bg-primary/10 text-primary"
                        : "text-muted hover:bg-surface-2 hover:text-text"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <item.Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} />
                      <span>{t(item.key, item.label)}</span>
                    </span>
                    {showAlertDot && (
                      <span className="h-2 w-2 rounded-full bg-emergency" aria-label="Active alerts" />
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="my-3 border-t border-border" />

          <ul className="space-y-0.5">
            {SECONDARY_NAV.map((item) => {
              const active = isActive(item.href);
              const badge = item.href === "/alerts" && recentAlerts.length > 0 ? recentAlerts.length : 0;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      active
                        ? "bg-primary/10 text-primary"
                        : "text-muted hover:bg-surface-2 hover:text-text"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <item.Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} />
                      <span>{t(item.key, item.label)}</span>
                    </span>
                    {badge > 0 && (
                      <span className="rounded-full bg-emergency/10 px-2 py-0.5 text-[11px] font-semibold text-emergency tabular-nums">
                        {badge}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}

            <li>
              <button
                type="button"
                onClick={() => setCopilotOpen(true)}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-muted transition-colors hover:bg-surface-2 hover:text-text"
              >
                <span className="flex items-center gap-2.5">
                  <Sparkles className="h-4 w-4 shrink-0 text-primary" strokeWidth={1.9} />
                  <span>AI Care Copilot</span>
                </span>
                <kbd className="rounded border border-border bg-base px-1.5 py-0.5 text-[10px] font-medium text-muted">
                  ⌘K
                </kbd>
              </button>
            </li>
          </ul>
        </nav>

        {/* Bottom Pinned SOS + User Account */}
        <div className="border-t border-border p-3 space-y-2.5">
          <Link
            href="/emergency?sos=1"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emergency px-3 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-95"
          >
            <Siren className="h-4 w-4" strokeWidth={2.2} />
            Emergency SOS
          </Link>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-base px-2.5 py-2">
            <Link href="/account" className="flex min-w-0 flex-1 items-center gap-2.5">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                {initials}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-semibold text-text">
                  {user?.name || "Account"}
                </span>
                <span className="block truncate text-[10px] text-muted">{user?.email}</span>
              </span>
            </Link>
            <button
              type="button"
              onClick={logout}
              title="Sign out"
              aria-label="Sign out"
              className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface hover:text-emergency"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        {/* Floating Glass Topbar */}
        <div className="sticky top-3 z-30 mx-4 mt-3 sm:mx-6">
          <header className="glass-nav flex h-14 items-center justify-between gap-3 rounded-2xl px-4 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <Link
                href="/dashboard"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg lg:hidden"
                aria-label="HealthORE Home"
              >
                <BrandLogo className="h-6.5 w-auto shrink-0 object-contain" />
              </Link>
              <span className="truncate font-display text-base font-semibold text-text">
                {pageTitle}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <ThemeToggle className="h-8! w-8!" />

              <button
                type="button"
                onClick={toggleLang}
                title="Switch English / বাংলা"
                className="glass-chip inline-flex items-center rounded-lg px-2 py-1 text-[11px] font-semibold text-text"
              >
                {lang === "bn" ? "বাংলা" : "EN"}
              </button>

              <span
                className={`glass-chip hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium sm:inline-flex ${
                  connected ? "text-success" : "text-muted"
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-success" : "bg-muted"}`} />
                {connected ? t("shell.connected", "Live") : "Offline"}
              </span>

              <button
                type="button"
                onClick={() => setCopilotOpen(true)}
                className="glass-chip inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-text transition"
              >
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                <span className="hidden sm:inline">{t("shell.askCopilot", "Ask Copilot")}</span>
              </button>

              <Link
                href="/emergency?sos=1"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emergency px-3 py-1.5 text-xs font-semibold text-white lg:hidden"
              >
                <Siren className="h-3.5 w-3.5" /> SOS
              </Link>
            </div>
          </header>
        </div>

        <main className="flex-1 pb-24 lg:pb-10">{children}</main>

        {/* Minimal Translucent Desktop Footer */}
        <footer className="glass-footer hidden px-6 py-3 text-xs text-muted lg:flex lg:items-center lg:justify-between">
          <span className="inline-flex items-center gap-2">
            <BrandLogo className="h-4 w-auto shrink-0 object-contain" />
            <span>HealthORE · Free Community &amp; Family Care Platform</span>
          </span>
          <span>Informational only — always consult a qualified physician · Emergency: 999</span>
        </footer>
      </div>

      {/* Floating Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="nav-glass fixed inset-x-3 bottom-3 z-40 grid grid-cols-5 rounded-2xl px-1.5 py-1.5 lg:hidden"
      >
        <MobileTab href="/dashboard" label="Today" Icon={LayoutDashboard} active={isActive("/dashboard")} />
        <MobileTab href="/hospitals" label="Care" Icon={Hospital} active={isActive("/hospitals")} />
        <Link
          href="/emergency"
          className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-emergency"
        >
          <span
            className={`grid h-8 w-11 place-items-center rounded-full ${
              isActive("/emergency") ? "bg-emergency text-white" : "bg-emergency/10 text-emergency"
            }`}
          >
            <Siren className="h-4 w-4" strokeWidth={2.2} />
          </span>
          <span>SOS</span>
        </Link>
        <MobileTab href="/docs" label="Vault" Icon={FileText} active={isActive("/docs")} />
        <button
          type="button"
          onClick={toggleMobileMenu}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            mobileMenuOpen ? "text-primary" : "text-muted"
          }`}
        >
          <span className="grid h-8 w-8 place-items-center">
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </span>
          <span>Menu</span>
        </button>
      </nav>

      {/* Mobile Slide-Up Sheet */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            onClick={closeMobileMenu}
            className="fixed inset-0 bg-slate-900/30"
          />
          <div className="relative z-10 rounded-t-3xl border-t border-border bg-surface p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <span className="inline-flex items-center gap-2 font-display text-sm font-bold text-text">
                <BrandLogo className="h-5 w-auto shrink-0 object-contain" />
                <span>HealthORE Workspace</span>
              </span>
              <button
                type="button"
                onClick={closeMobileMenu}
                className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-surface-2"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-4">
              <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-muted">
                Care Context
              </label>
              <select
                value={activeMemberId}
                onChange={(e) => setActiveMemberId(e.target.value)}
                className="w-full rounded-xl border border-border bg-base px-3 py-2 text-xs font-medium"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} {m.isSelf ? "(Myself)" : `(${m.relation})`}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {[
                { href: "/profile", label: "Health ID", Icon: IdCard },
                { href: "/family", label: "Family Circle", Icon: UsersRound },
                { href: "/community", label: "Blood Network", Icon: Droplet },
                { href: "/alerts", label: "Live Alerts", Icon: Bell },
                { href: "/emergency-history", label: "Incident Log", Icon: History },
                { href: "/account", label: "Account", Icon: Settings },
              ].map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={closeMobileMenu}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium ${
                    isActive(item.href)
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "border-border bg-base text-text"
                  }`}
                >
                  <item.Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </Link>
              ))}
            </div>

            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  closeMobileMenu();
                  setCopilotOpen(true);
                }}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-3 py-2.5 text-xs font-semibold text-white"
              >
                <Sparkles className="h-4 w-4" /> AI Care Copilot
              </button>
              <button
                type="button"
                onClick={() => {
                  closeMobileMenu();
                  logout();
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-border px-4 py-2.5 text-xs font-medium text-muted hover:text-emergency"
              >
                <LogOut className="h-4 w-4" /> Sign out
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
      className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
        active ? "text-primary" : "text-muted"
      }`}
    >
      <span className="grid h-8 w-8 place-items-center">
        <Icon className="h-4 w-4" strokeWidth={active ? 2.2 : 1.8} />
      </span>
      <span>{label}</span>
    </Link>
  );
}
