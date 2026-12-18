"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Activity,
  Bell,
  CalendarCheck,
  Check,
  CheckCheck,
  Droplet,
  FileText,
  Pill,
  ShieldCheck,
  Siren,
  Trash2,
  UsersRound,
} from "lucide-react";
import { useBeaconContext } from "@/lib/beacon";
import { vitalsApi } from "@/lib/api";
import { useToast } from "@/lib/toast";
import { SpecularTopLine } from "@/components/ui/WorkspacePrimitives";

const FILTER_TABS = [
  { id: "all", label: "All" },
  { id: "emergency", label: "Emergency" },
  { id: "medicine", label: "Medicine" },
  { id: "family", label: "Family" },
  { id: "records", label: "Records" },
];

const CATEGORY_STYLE = {
  emergency: {
    Icon: Siren,
    chip: "border-rose-500/25 bg-rose-500/[0.1] text-rose-600 dark:text-rose-400",
  },
  medicine: {
    Icon: Pill,
    chip: "border-blue-500/25 bg-blue-500/[0.1] text-blue-600 dark:text-blue-400",
  },
  family: {
    Icon: UsersRound,
    chip: "border-violet-500/25 bg-violet-500/[0.1] text-violet-600 dark:text-violet-400",
  },
  vital: {
    Icon: Activity,
    chip: "border-amber-500/25 bg-amber-500/[0.1] text-amber-600 dark:text-amber-400",
  },
  prescription: {
    Icon: FileText,
    chip: "border-emerald-500/25 bg-emerald-500/[0.1] text-emerald-600 dark:text-emerald-400",
  },
  blood: {
    Icon: Droplet,
    chip: "border-rose-500/25 bg-rose-500/[0.1] text-rose-600 dark:text-rose-400",
  },
  security: {
    Icon: ShieldCheck,
    chip: "border-zinc-500/20 bg-zinc-500/[0.08] text-zinc-600 dark:text-zinc-300",
  },
  appointment: {
    Icon: CalendarCheck,
    chip: "border-emerald-500/25 bg-emerald-500/[0.1] text-emerald-600 dark:text-emerald-400",
  },
};

function matchesFilter(notification, filter) {
  if (filter === "all") return true;
  if (filter === "records") {
    return ["vital", "prescription", "security", "blood", "appointment"].includes(
      notification.category
    );
  }
  return notification.category === filter;
}

function localDateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function relativeTime(iso) {
  if (!iso) return "";
  const sec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (sec < 60) return "just now";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}

/**
 * Navbar Notification Bell trigger button with live unread count badge.
 * Pair with `<NotificationPopover />` rendered outside the `overflow-hidden`
 * `.app-navbar` pill so the dropdown is never clipped.
 */
export default function NotificationBell({ open, onToggle, variant = "navbar", className = "" }) {
  const { unreadCount, unreadUrgentCount } = useBeaconContext();
  const badgeText = unreadCount > 9 ? "9+" : String(unreadCount);

  const surfaceCls =
    variant === "floating"
      ? `app-navbar app-navbar-elevated h-10 w-10 ${
          open
            ? "ring-2 ring-blue-500/40 text-blue-600 dark:ring-violet-400/45 dark:text-violet-300"
            : "text-zinc-700 dark:text-zinc-200"
        }`
      : `h-8.5 w-8.5 border ${
          open
            ? "border-blue-500/35 bg-blue-500/[0.1] text-blue-600 dark:border-violet-400/40 dark:bg-violet-500/[0.16] dark:text-violet-300"
            : "border-black/[0.09] bg-white/80 text-zinc-700 hover:border-black/[0.18] hover:text-zinc-950 dark:border-white/[0.12] dark:bg-white/[0.05] dark:text-zinc-300 dark:hover:border-white/[0.22] dark:hover:text-white"
        }`;

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-haspopup="menu"
      aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
      className={`relative grid cursor-pointer place-items-center rounded-full transition-colors duration-150 active:scale-95 ${surfaceCls} ${className}`}
    >
      <Bell className="h-4 w-4" strokeWidth={1.9} />
      {unreadCount > 0 && (
        <span
          className={`app-mono absolute -top-1 -right-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1 text-[10px] leading-none font-bold text-white ring-2 ring-white dark:ring-[#0c0d14] ${
            unreadUrgentCount > 0 ? "bg-rose-600" : "bg-violet-600"
          }`}
        >
          {badgeText}
        </span>
      )}
    </button>
  );
}

/**
 * Elevated glass Notification Center popover rendered as a sibling of `.app-navbar`
 * (outside its `overflow-hidden` pill container).
 * Shows Emergency SOS, Medicine Reminders (with inline Mark Taken), Family Check-ins,
 * High-Risk Vitals, Doctor Prescriptions, Blood Alerts, and QR Scan events.
 */
export function NotificationPopover({ onClose }) {
  const {
    notifications,
    unreadCount,
    unreadUrgentCount,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
  } = useBeaconContext();
  const { push } = useToast();
  const [filter, setFilter] = useState("all");
  const [takingId, setTakingId] = useState(null);

  const visible = notifications.filter((n) => matchesFilter(n, filter));

  const handleMarkTaken = async (e, notif) => {
    e.preventDefault();
    e.stopPropagation();
    const meta = notif.meta || {};
    if (!meta.medicineKey) return;
    setTakingId(notif.id);
    try {
      const dateKey = meta.dateKey || localDateKey();
      await vitalsApi.logDose({
        dateKey,
        medicineKey: meta.medicineKey,
        medicineName: meta.medicineName || notif.title,
        dose: meta.dose || "",
        taken: true,
        ...(meta.memberId ? { memberId: meta.memberId } : {}),
      });
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("healthos:dose-updated", {
            detail: { dateKey, medicineKey: meta.medicineKey, taken: true },
          })
        );
      }
      await markNotificationRead(notif.id);
      push({
        variant: "success",
        title: "Dose marked taken",
        body: `${meta.medicineName || "Medicine"} logged for today.`,
      });
    } catch {
      push({ variant: "emergency", title: "Could not log dose", body: "Please try again." });
    } finally {
      setTakingId(null);
    }
  };

  return (
    <div
      role="menu"
      aria-label="Notification Center"
      className="app-panel-elevated animate-enter absolute right-0 top-[calc(100%+10px)] z-50 flex max-h-[calc(100dvh-6rem)] w-[360px] max-w-[calc(100vw-24px)] flex-col overflow-hidden p-3"
    >
      <SpecularTopLine tone={unreadUrgentCount > 0 ? "rose" : "blue"} />

      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-black/[0.07] pb-2.5 dark:border-white/[0.08]">
        <div className="flex items-center gap-2">
          <h3 className="font-landing-headline text-[14px] font-semibold text-zinc-950 dark:text-white">
            Notifications
          </h3>
          {unreadCount > 0 && (
            <span className="app-mono rounded-full bg-rose-600/12 px-2 py-0.5 text-[10.5px] font-semibold text-rose-600 dark:text-rose-300">
              {unreadCount} new
            </span>
          )}
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={markAllNotificationsRead}
            className="inline-flex cursor-pointer items-center gap-1 text-[11.5px] font-medium text-blue-600 hover:underline dark:text-blue-400"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            <span>Mark all read</span>
          </button>
        )}
      </div>

      {/* Category Filter Pills */}
      <div className="mt-2.5 flex flex-wrap gap-1">
        {FILTER_TABS.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                active
                  ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                  : "bg-black/[0.04] text-zinc-600 hover:text-zinc-950 dark:bg-white/[0.05] dark:text-zinc-400 dark:hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Feed */}
      <div className="mt-2.5 min-h-0 flex-1 max-h-[360px] space-y-1.5 overflow-y-auto overscroll-contain pr-0.5">
        {visible.length === 0 ? (
          <div className="py-8 text-center text-[12.5px] text-zinc-500 dark:text-zinc-400">
            <Bell className="mx-auto mb-2 h-5 w-5 opacity-45" />
            <p>No notifications in this view.</p>
          </div>
        ) : (
          visible.map((n) => {
            const style = CATEGORY_STYLE[n.category] || CATEGORY_STYLE.family;
            const Icon = style.Icon;
            const isMedicine = n.category === "medicine" && n.meta?.medicineKey && !n.read;
            return (
              <div
                key={n.id}
                className={`group relative rounded-xl border p-2.5 transition-colors ${
                  n.read
                    ? "border-transparent bg-black/[0.02] hover:bg-black/[0.04] dark:bg-white/[0.02] dark:hover:bg-white/[0.05]"
                    : n.urgent || n.category === "emergency"
                    ? "border-rose-500/25 bg-rose-500/[0.06] dark:border-rose-400/25 dark:bg-rose-500/[0.1]"
                    : "border-blue-500/20 bg-blue-500/[0.05] dark:border-violet-400/25 dark:bg-violet-500/[0.09]"
                }`}
              >
                <Link
                  href={n.url || "/dashboard"}
                  onClick={() => {
                    if (!n.read) markNotificationRead(n.id);
                    onClose?.();
                  }}
                  className="flex items-start gap-2.5"
                >
                  <span
                    className={`mt-0.5 grid h-7.5 w-7.5 shrink-0 place-items-center rounded-lg border ${style.chip}`}
                  >
                    <Icon className="h-3.5 w-3.5" strokeWidth={2} />
                  </span>
                  <div className="min-w-0 flex-1 pr-5">
                    <div className="flex items-center gap-1.5">
                      {!n.read && (
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            n.urgent || n.category === "emergency"
                              ? "bg-rose-500"
                              : "bg-blue-600 dark:bg-violet-400"
                          }`}
                        />
                      )}
                      <p className="truncate text-[12.5px] font-semibold text-zinc-950 dark:text-white">
                        {n.title}
                      </p>
                    </div>
                    {n.body && (
                      <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-zinc-600 dark:text-zinc-300">
                        {n.body}
                      </p>
                    )}
                    <p className="app-mono mt-1 text-[10px] text-zinc-400">
                      {relativeTime(n.createdAt)}
                    </p>
                  </div>
                </Link>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteNotification(n.id);
                  }}
                  aria-label="Delete notification"
                  className="absolute top-2 right-2 grid h-6 w-6 cursor-pointer place-items-center rounded-md text-zinc-400 opacity-70 transition-opacity hover:bg-black/[0.06] hover:text-rose-600 focus:opacity-100 sm:opacity-0 sm:group-hover:opacity-100 dark:hover:bg-white/[0.08]"
                >
                  <Trash2 className="h-3 w-3" />
                </button>

                {isMedicine && (
                  <div className="mt-2 pl-10">
                    <button
                      type="button"
                      disabled={takingId === n.id}
                      onClick={(e) => handleMarkTaken(e, n)}
                      className="app-btn-blue px-2.5 py-1 text-[11px]"
                    >
                      <Check className="h-3 w-3" />
                      <span>{takingId === n.id ? "Saving…" : "Mark Taken"}</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Footer */}
      <div className="mt-2.5 flex items-center justify-between border-t border-black/[0.07] pt-2.5 text-[11.5px] dark:border-white/[0.08]">
        <Link
          href="/alerts"
          onClick={onClose}
          className="font-medium text-blue-600 hover:underline dark:text-blue-400"
        >
          Live SOS Feed
        </Link>
        <Link
          href="/docs"
          onClick={onClose}
          className="font-medium text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
        >
          Manage Medicine Alerts
        </Link>
      </div>
    </div>
  );
}
