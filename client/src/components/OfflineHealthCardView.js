"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Activity,
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  EyeOff,
  HeartPulse,
  MapPin,
  Phone,
  Pill,
  QrCode,
  ShieldAlert,
  Stethoscope,
  WifiOff,
} from "lucide-react";
import { VITAL_LABELS, formatPlainTextEmergencyQr } from "@/lib/offlineQr";
import { SpecularTopLine, StatusBadge } from "@/components/ui/WorkspacePrimitives";

/**
 * High-contrast clinical Emergency Medical Card renderer for offline-decoded
 * Smart Hybrid (#h=...) and Plain-Text HealthORE QR payloads.
 */
export default function OfflineHealthCardView({
  snapshot,
  token = null,
  sourceKind = "hybrid",
  onScanAnother = null,
}) {
  const [copied, setCopied] = useState(false);

  if (!snapshot || typeof snapshot !== "object") return null;

  if (snapshot.disabled) {
    return (
      <div className="app-panel-elevated relative overflow-hidden p-6 text-center">
        <SpecularTopLine tone="rose" />
        <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl border border-rose-500/25 bg-rose-500/[0.08] text-rose-700 dark:text-rose-400">
          <ShieldAlert className="h-5 w-5" />
        </span>
        <h1 className="mt-3 font-landing-headline text-[19px] font-semibold text-zinc-950 dark:text-white">
          Public QR Card Disabled
        </h1>
        <p className="mt-1 text-[13.5px] text-zinc-500 dark:text-zinc-400">
          The owner of this Health ID disabled public QR sharing before generating this code.
        </p>
        {onScanAnother && (
          <button
            type="button"
            onClick={onScanAnother}
            className="app-btn-secondary mt-4 px-4 py-2 text-[12.5px]"
          >
            <QrCode className="h-4 w-4" />
            <span>Scan Another QR</span>
          </button>
        )}
      </div>
    );
  }

  const initials = (snapshot.n || "H")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("") || "H";

  const hasGuardian = Boolean(snapshot.gd && (snapshot.gd.n || snapshot.gd.p));
  const contacts = Array.isArray(snapshot.ic) ? snapshot.ic : [];
  const vitals = Array.isArray(snapshot.vt) ? snapshot.vt : [];

  const copySummary = async () => {
    try {
      await navigator.clipboard?.writeText(formatPlainTextEmergencyQr(snapshot));
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      /* ignore clipboard failures */
    }
  };

  return (
    <div className="space-y-4">
      {/* PRIMARY OFFLINE DIGITAL MEDICAL IDENTITY HEADER */}
      <article className="app-panel-elevated relative overflow-hidden border-rose-500/25 p-4.5 sm:p-6">
        <SpecularTopLine tone="rose" />

        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] pb-3 dark:border-white/[0.07]">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone="blue" dot>
              <WifiOff className="h-3 w-3" />
              {sourceKind === "plaintext"
                ? "Offline Text QR"
                : "Offline Emergency Snapshot"}
            </StatusBadge>
            {snapshot.rel && (
              <StatusBadge tone="purple">{snapshot.rel}</StatusBadge>
            )}
          </div>
          {snapshot.ts && (
            <span className="app-mono text-[11px] text-zinc-500 dark:text-zinc-400">
              Snapshot {snapshot.ts}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-black/[0.07] pb-4 sm:gap-4 dark:border-white/[0.08]">
          <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-3.5">
            <span className="grid h-15 w-15 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-rose-500 to-violet-600 font-landing-headline text-[21px] font-bold text-white sm:h-16 sm:w-16">
              {initials}
            </span>
            <div className="min-w-0">
              <h1 className="truncate font-landing-headline text-[21px] font-semibold tracking-[-0.025em] text-zinc-950 sm:text-[23px] dark:text-white">
                {snapshot.n || "HealthORE Member"}
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[12.5px] text-zinc-500 dark:text-zinc-400">
                <StatusBadge tone="rose" dot>
                  Emergency Medical ID
                </StatusBadge>
                {snapshot.a != null && (
                  <span className="app-mono font-medium">{snapshot.a} yrs</span>
                )}
                {snapshot.g && <span>· {snapshot.g}</span>}
                {snapshot.ar && (
                  <span className="inline-flex items-center gap-1">
                    · <MapPin className="h-3 w-3" /> {snapshot.ar}
                  </span>
                )}
              </div>
              {snapshot.ph && (
                <div className="mt-1.5 text-[12.5px]">
                  <a
                    href={`tel:${snapshot.ph.replace(/\s/g, "")}`}
                    className="app-mono inline-flex items-center gap-1.5 font-semibold text-blue-600 hover:underline dark:text-blue-400"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    <span>{snapshot.ph}</span>
                  </a>
                </div>
              )}
            </div>
          </div>

          {snapshot.b && (
            <div className="flex shrink-0 flex-col items-center rounded-2xl border border-rose-500/30 bg-rose-600 px-4 py-2 text-white shadow-sm">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-rose-100">
                Blood Group
              </span>
              <span className="app-mono font-landing-headline text-[24px] leading-tight font-bold text-white">
                {snapshot.b}
              </span>
            </div>
          )}
        </div>

        {/* COMPACT SNAPSHOT NOTICE */}
        {snapshot.tr === 1 && (
          <div className="mt-3.5 rounded-xl border border-blue-500/25 bg-blue-500/[0.07] px-3.5 py-2.5 text-[12px] text-blue-900 dark:text-blue-200">
            Compact offline QR snapshot — lower-priority fields were shortened so the QR scans reliably offline. Connect online for full prescriptions &amp; documents.
          </div>
        )}

        {/* CRITICAL WARNINGS BANNER */}
        {snapshot.w?.length > 0 && (
          <div className="mt-4 rounded-2xl border border-amber-500/35 bg-amber-500/[0.1] p-4">
            <p className="flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4" />
              <span>Critical Medical Warnings</span>
            </p>
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13.5px] font-semibold text-amber-950 dark:text-amber-100">
              {snapshot.w.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        {/* ALLERGIES + VAULT PRIVACY + CONDITIONS + MEDS */}
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="app-tile border-rose-500/20 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-rose-600 dark:text-rose-400">
              Allergies
            </p>
            <p className="mt-1 text-[13.5px] font-semibold text-zinc-950 dark:text-white">
              {snapshot.al?.length ? snapshot.al.join(", ") : "None disclosed"}
            </p>
          </div>
          <div className="app-tile p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              Private Vault Protection
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-[13px] font-semibold text-blue-600 dark:text-blue-400">
              <EyeOff className="h-3.5 w-3.5 shrink-0" />
              NID &amp; Street Address Never Embedded
            </p>
          </div>
          <div className="app-tile p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              Chronic Conditions
            </p>
            <p className="mt-1 text-[13.5px] font-medium text-zinc-950 dark:text-zinc-100">
              {snapshot.c?.length ? snapshot.c.join(", ") : "None recorded"}
            </p>
          </div>
          <div className="app-tile p-3.5">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              <Pill className="h-3 w-3" />
              <span>Current Medications</span>
            </p>
            <p className="mt-1 text-[13.5px] font-medium text-zinc-950 dark:text-zinc-100">
              {snapshot.m?.length ? snapshot.m.join(", ") : "None recorded"}
            </p>
          </div>
        </div>

        {/* EMERGENCY NOTES */}
        {snapshot.nt && (
          <div className="app-inset mt-3 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              Emergency Care Notes
            </p>
            <p className="mt-1 text-[13px] text-zinc-900 dark:text-zinc-100">{snapshot.nt}</p>
          </div>
        )}

        {/* ACTION STRIP */}
        <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <a
            href="tel:999"
            className="app-btn-danger w-full px-4 py-3 text-[13px] sm:px-5 sm:text-[13.5px]"
          >
            <Phone className="h-4 w-4 shrink-0" />
            <span>Call National Emergency (999)</span>
          </a>
          <Link
            href="/first-aid"
            className="app-btn-secondary w-full px-4 py-3 text-[13px] sm:px-5 sm:text-[13.5px]"
          >
            <HeartPulse className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>Offline First-Aid Playbooks</span>
          </Link>
        </div>

        {token && (
          <div className="mt-2.5">
            <a
              href={`/u/${encodeURIComponent(token)}`}
              className="app-btn-accent w-full px-4 py-2.5 text-[13px]"
            >
              <Stethoscope className="h-4 w-4 shrink-0" />
              <span>Open Live Online Portal (Rx, Docs &amp; Doctor Access)</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            </a>
          </div>
        )}
      </article>

      {/* LATEST VITALS */}
      {vitals.length > 0 && (
        <section className="app-panel p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-landing-headline text-[15.5px] font-semibold text-zinc-950 dark:text-white">
              <Activity className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <span>Recorded Vital Snapshot</span>
            </h2>
            <StatusBadge tone="blue" mono>
              {vitals.length} readings
            </StatusBadge>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {vitals.map(([type, val, risk], i) => (
              <div key={`${type}-${i}`} className="app-inset p-3">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    {VITAL_LABELS[type] || type.toUpperCase()}
                  </span>
                  <StatusBadge
                    tone={
                      risk === "high"
                        ? "rose"
                        : risk === "elevated"
                        ? "amber"
                        : "emerald"
                    }
                  >
                    {risk || "normal"}
                  </StatusBadge>
                </div>
                <p className="app-mono mt-1.5 text-[15.5px] font-bold text-zinc-950 dark:text-white">
                  {val}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* EMERGENCY CONTACTS & GUARDIAN */}
      <section className="app-panel p-5">
        <h2 className="flex items-center gap-2 font-landing-headline text-[15.5px] font-semibold text-zinc-950 dark:text-white">
          <Phone className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          <span>Emergency Contacts &amp; Guardian</span>
        </h2>
        <div className="mt-3 space-y-2 text-[13.5px]">
          {hasGuardian && (
            <div className="app-inset flex items-center justify-between gap-2 px-3.5 py-2.5">
              <span className="font-medium text-zinc-950 dark:text-white">
                {snapshot.gd.n || "Guardian"}{" "}
                <span className="text-[12px] text-violet-600 dark:text-violet-400">
                  (Guardian)
                </span>
              </span>
              {snapshot.gd.p && (
                <a
                  href={`tel:${snapshot.gd.p.replace(/\s/g, "")}`}
                  className="app-mono font-semibold text-blue-600 hover:underline dark:text-blue-400"
                >
                  {snapshot.gd.p}
                </a>
              )}
            </div>
          )}
          {contacts.length === 0 && !hasGuardian ? (
            <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
              No emergency contacts embedded in this QR snapshot.
            </p>
          ) : (
            contacts.map((c, i) => (
              <div
                key={i}
                className="app-inset flex items-center justify-between gap-2 px-3.5 py-2.5"
              >
                <span className="text-zinc-950 dark:text-white">
                  {c.n || "ICE Contact"}
                  {c.r && (
                    <span className="text-[12px] text-zinc-500 dark:text-zinc-400">
                      {" "}
                      ({c.r})
                    </span>
                  )}
                </span>
                {c.p && (
                  <a
                    href={`tel:${c.p.replace(/\s/g, "")}`}
                    className="app-mono font-semibold text-blue-600 hover:underline dark:text-blue-400"
                  >
                    {c.p}
                  </a>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      {/* UTILITY ACTIONS */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={copySummary}
          className="app-btn-secondary px-4 py-2 text-[12.5px]"
        >
          {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
          <span>{copied ? "Emergency Summary Copied" : "Copy Text Summary"}</span>
        </button>

        {onScanAnother && (
          <button
            type="button"
            onClick={onScanAnother}
            className="app-btn-primary px-4 py-2 text-[12.5px]"
          >
            <QrCode className="h-4 w-4" />
            <span>Scan Another Health QR</span>
          </button>
        )}
      </div>
    </div>
  );
}
