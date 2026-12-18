"use client";

import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import { HeartPulse, QrCode, WifiOff } from "lucide-react";
import { parseAnyQrPayload } from "@/lib/offlineQr";
import OfflineHealthCardView from "@/components/OfflineHealthCardView";
import { SpecularTopLine } from "@/components/ui/WorkspacePrimitives";

function subscribeLocation(callback) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("hashchange", callback);
  window.addEventListener("popstate", callback);
  return () => {
    window.removeEventListener("hashchange", callback);
    window.removeEventListener("popstate", callback);
  };
}

function getLocationSnapshot() {
  return typeof window !== "undefined" ? window.location.href : "";
}

function getServerSnapshot() {
  return "";
}

/**
 * Decodes Smart Hybrid HealthORE QR hash data (`#h=...`) purely client-side
 * without network calls — shared by `/u/offline` and `/offline-card`.
 */
export default function OfflineCardHashClient() {
  const href = useSyncExternalStore(
    subscribeLocation,
    getLocationSnapshot,
    getServerSnapshot
  );

  const parsed = useMemo(() => {
    if (!href) return null;
    return parseAnyQrPayload(href);
  }, [href]);

  if (!href) {
    return (
      <div className="app-panel-elevated relative overflow-hidden p-6">
        <SpecularTopLine />
        <div className="h-7 w-48 animate-pulse rounded-xl bg-black/[0.06] dark:bg-white/[0.08]" />
        <div className="mt-4 h-36 animate-pulse rounded-2xl bg-black/[0.04] dark:bg-white/[0.05]" />
      </div>
    );
  }

  if (parsed?.ok && parsed.snapshot) {
    return (
      <OfflineHealthCardView
        snapshot={parsed.snapshot}
        token={parsed.token}
        sourceKind={parsed.kind}
      />
    );
  }

  return (
    <div className="app-panel-elevated relative overflow-hidden p-6 text-center">
      <SpecularTopLine tone="rose" />
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-blue-500/25 bg-blue-500/[0.08] text-blue-600 dark:text-blue-400">
        <WifiOff className="h-5 w-5" />
      </span>
      <h1 className="mt-3 font-landing-headline text-[20px] font-semibold text-zinc-950 dark:text-white">
        {parsed?.kind === "online_only_url"
          ? "Online-Only Health QR Scanned While Offline"
          : "No Offline Health Data Embedded"}
      </h1>
      <p className="mx-auto mt-1.5 max-w-md text-[13.5px] leading-relaxed text-zinc-500 dark:text-zinc-400">
        {parsed?.kind === "online_only_url"
          ? "This older QR links to a live HealthORE profile without an embedded offline snapshot. Reconnect to the internet or scan a newer Smart Hybrid Health Card QR."
          : "Open the built-in Offline QR Scanner to scan a HealthORE Health Card QR or Lock-Screen PNG directly with your camera."}
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
        <Link href="/scan" className="app-btn-primary px-4 py-2.5 text-[13px]">
          <QrCode className="h-4 w-4" />
          <span>Open Offline QR Scanner</span>
        </Link>
        <Link href="/first-aid" className="app-btn-secondary px-4 py-2.5 text-[13px]">
          <HeartPulse className="h-4 w-4 text-rose-600 dark:text-rose-400" />
          <span>Offline First-Aid Guide</span>
        </Link>
      </div>
    </div>
  );
}
