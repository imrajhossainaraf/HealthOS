"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  BadgeCheck,
  ChevronDown,
  Download,
  EyeOff,
  Maximize2,
  Printer,
  QrCode,
  WifiOff,
  X,
} from "lucide-react";
import QRCode from "qrcode";
import BrandLogo, { BRAND_LOGO_SRC } from "@/components/BrandLogo";
import { buildOfflineSnapshot, buildSmartQrPayload } from "@/lib/offlineQr";
import { SpecularTopLine, StatusBadge } from "@/components/ui/WorkspacePrimitives";

/**
 * Printable emergency medical card. Pass `profile`, `contacts`,
 * `publicCardToken`, `cardPrivacy`, `latestVitals`, `memberRelation`, and
 * `emergencyNotes`. Encodes ONE unified Smart Hybrid QR (`<origin>/u/<token|offline>#h=...`)
 * that opens the live portal when online and decodes embedded medical data offline.
 */
export default function HealthCard({
  profile = {},
  contacts = [],
  publicCardToken = null,
  cardPrivacy = null,
  latestVitals = [],
  memberRelation = "",
  emergencyNotes = "",
}) {
  const {
    name,
    photoDataUrl,
    bloodGroup,
    dob,
    gender,
    phone,
    address,
    nid,
    guardianName,
    guardianPhone,
    guardianNid,
    allergies: rawAllergies,
    criticalWarnings: rawWarnings,
    conditions: rawConditions,
    medications: rawMedications,
  } = profile || {};
  const allergies = Array.isArray(rawAllergies) ? rawAllergies : [];
  const criticalWarnings = Array.isArray(rawWarnings) ? rawWarnings : [];
  const conditions = Array.isArray(rawConditions) ? rawConditions : [];
  const medications = Array.isArray(rawMedications) ? rawMedications : [];
  const safeContacts = useMemo(() => (Array.isArray(contacts) ? contacts : []), [contacts]);

  const age = dob ? calcAge(dob) : null;
  const dobText = dob
    ? new Date(dob).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
    : null;
  const hasGuardian = guardianName || guardianPhone || guardianNid;

  const [qrMode, setQrMode] = useState("hybrid");
  const [showInspect, setShowInspect] = useState(false);
  const [qrExpanded, setQrExpanded] = useState(false);

  useEffect(() => {
    if (!qrExpanded) return;
    const onKey = (e) => {
      if (e.key === "Escape") setQrExpanded(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [qrExpanded]);

  const origin = useSyncExternalStore(
    () => () => {},
    () => (typeof window !== "undefined" ? window.location.origin : ""),
    () => ""
  );

  const snapshot = useMemo(
    () =>
      buildOfflineSnapshot({
        profile,
        contacts: safeContacts,
        cardPrivacy,
        latestVitals,
        memberRelation,
        emergencyNotes,
      }),
    [profile, safeContacts, cardPrivacy, latestVitals, memberRelation, emergencyNotes]
  );

  const qrBundle = useMemo(
    () =>
      buildSmartQrPayload({
        origin,
        publicCardToken,
        snapshot,
        mode: qrMode,
      }),
    [origin, publicCardToken, snapshot, qrMode]
  );

  const qrText = qrBundle.text;
  const densityLabel =
    qrBundle.byteLength <= 420 ? "Optimal" : qrBundle.byteLength <= 620 ? "Good" : "Compact";

  const print = () => {
    if (typeof window !== "undefined") window.print();
  };

  const downloadLockScreen = async () => {
    if (typeof document === "undefined") return;
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Clean clinical dark header + crisp alabaster card body
    ctx.fillStyle = "#fafafc";
    ctx.fillRect(0, 0, 1080, 1920);
    ctx.fillStyle = "#0a0d14";
    ctx.fillRect(0, 0, 1080, 460);

    let headerTextX = 80;
    try {
      const logoImg = await new Promise((resolve, reject) => {
        const img = new window.Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = BRAND_LOGO_SRC;
      });
      const logoH = 44;
      const logoW = Math.round((logoImg.naturalWidth / logoImg.naturalHeight) * logoH) || 48;
      ctx.drawImage(logoImg, 80, 255, logoW, logoH);
      headerTextX = 80 + logoW + 18;
    } catch {
      // Fallback to text-only header if logo image fails to load.
    }

    ctx.fillStyle = "#14b8a6";
    ctx.font = "bold 30px sans-serif";
    ctx.fillText("HEALTHORE · EMERGENCY HEALTH ID", headerTextX, 290);

    let nameMaxW = 920;
    if (photoDataUrl) {
      try {
        const avatarImg = await new Promise((resolve, reject) => {
          const img = new window.Image();
          img.onload = () => resolve(img);
          img.onerror = reject;
          img.src = photoDataUrl;
        });
        const ax = 850;
        const ay = 240;
        const asize = 150;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(ax, ay, asize, asize, 28);
        ctx.clip();
        ctx.drawImage(avatarImg, ax, ay, asize, asize);
        ctx.restore();
        ctx.strokeStyle = "rgba(255,255,255,0.28)";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.roundRect(ax, ay, asize, asize, 28);
        ctx.stroke();
        nameMaxW = 730;
      } catch {
        // Ignore avatar draw errors cleanly.
      }
    }

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 62px sans-serif";
    ctx.fillText((name || "HealthORE Member").slice(0, 26), 80, 380, nameMaxW);

    // Left Column (maxWidth 420px so it never overlaps the right-side QR box at x=540)
    // Blood group pill
    ctx.fillStyle = "#e11d48";
    ctx.fillRect(80, 500, 420, 145);
    ctx.fillStyle = "#ffffff";
    ctx.font = "24px sans-serif";
    ctx.fillText("BLOOD GROUP", 112, 548);
    ctx.font = "bold 64px sans-serif";
    ctx.fillText(bloodGroup || "Unset", 112, 620, 360);

    // Right Column: Crisp scannable QR card (x: 540..1000, y: 500..995)
    try {
      const qrCanvas = document.createElement("canvas");
      await QRCode.toCanvas(qrCanvas, qrText, {
        width: 440,
        margin: 4,
        errorCorrectionLevel: "L",
        color: { dark: "#000000", light: "#ffffff" },
      });
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(540, 500, 460, 495);
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 4;
      ctx.strokeRect(540, 500, 460, 495);
      ctx.drawImage(qrCanvas, 550, 505, 440, 440);
      ctx.fillStyle = "#334155";
      ctx.font = "bold 20px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("SCAN ONLINE OR OFFLINE", 770, 975, 440);
      ctx.textAlign = "left";
    } catch {
      // Ignore QR canvas fallback errors.
    }

    // Left Column under Blood Group: Allergies & Critical Warnings (bounded to maxWidth 420)
    ctx.fillStyle = "#e11d48";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText("ALLERGIES", 80, 710, 420);
    ctx.fillStyle = "#0a0d14";
    ctx.font = "bold 32px sans-serif";
    ctx.fillText(
      (allergies.length ? allergies.join(", ") : "None recorded").slice(0, 34),
      80,
      754,
      420
    );

    if (criticalWarnings.length > 0) {
      ctx.fillStyle = "#b45309";
      ctx.font = "bold 24px sans-serif";
      ctx.fillText("CRITICAL WARNINGS", 80, 835, 420);
      ctx.fillStyle = "#78350f";
      ctx.font = "bold 30px sans-serif";
      ctx.fillText(criticalWarnings.join(" · ").slice(0, 38), 80, 878, 420);
    }

    // Full-Width Sections Below QR (y >= 1065)
    let y = 1065;
    ctx.fillStyle = "#475569";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText("CHRONIC CONDITIONS", 80, y, 920);
    ctx.fillStyle = "#0a0d14";
    ctx.font = "32px sans-serif";
    ctx.fillText(
      (conditions.length ? conditions.join(", ") : "None recorded").slice(0, 56),
      80,
      y + 44,
      920
    );

    y = 1190;
    ctx.fillStyle = "#475569";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText("CURRENT MEDICATIONS", 80, y, 920);
    ctx.fillStyle = "#0a0d14";
    ctx.font = "32px sans-serif";
    ctx.fillText(
      (medications.length ? medications.join(", ") : "None recorded").slice(0, 56),
      80,
      y + 44,
      920
    );

    // Emergency Contacts
    y = 1320;
    ctx.fillStyle = "#0b7d73";
    ctx.font = "bold 26px sans-serif";
    ctx.fillText("EMERGENCY CONTACTS (IN CASE OF EMERGENCY)", 80, y, 920);
    y += 55;
    const iceList = [
      ...(guardianPhone ? [{ name: guardianName || "Guardian", phone: guardianPhone }] : []),
      ...safeContacts.slice(0, 3),
    ];
    if (iceList.length === 0) {
      ctx.fillStyle = "#5a6475";
      ctx.font = "30px sans-serif";
      ctx.fillText("Call 999 for National Emergency Dispatch", 80, y, 920);
    } else {
      for (const c of iceList) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(80, y - 34, 920, 72);
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 2;
        ctx.strokeRect(80, y - 34, 920, 72);
        ctx.fillStyle = "#0a0d14";
        ctx.font = "bold 29px sans-serif";
        ctx.fillText((c.name || "Contact").slice(0, 24), 108, y + 12, 440);
        ctx.fillStyle = "#0b7d73";
        ctx.fillText(c.phone || "", 580, y + 12, 390);
        y += 88;
      }
    }

    ctx.fillStyle = "#5a6475";
    ctx.font = "24px sans-serif";
    ctx.fillText(
      "Set this image as your phone Lock Screen so first responders can help fast.",
      80,
      1835,
      920
    );

    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `healthore-lockscreen-${(name || "id").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
    a.click();
  };

  return (
    <div className="space-y-3">
      <div
        id="health-card"
        className="printable app-panel-elevated relative overflow-hidden p-4 text-[13.5px] sm:p-5"
      >
        <SpecularTopLine />

        {/* Minimal Flagship Header (mirrors FloatingHeroStage MedicalIdView) */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.07] pb-3.5 dark:border-white/[0.08]">
          <div className="flex items-center gap-2">
            <BrandLogo className="h-4.5 w-auto shrink-0 object-contain" />
            <BadgeCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <span className="text-[13px] font-semibold tracking-[-0.01em] text-zinc-950 dark:text-white">
              Emergency Medical ID
            </span>
          </div>
          <StatusBadge tone="blue" dot mono>
            {qrMode === "plaintext"
              ? "Offline Text QR"
              : qrBundle.hasLiveToken
              ? "Online + Offline QR"
              : "Offline Hybrid QR"}
          </StatusBadge>
        </div>

        {/* Identity + Photo + Blood Group */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {photoDataUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={photoDataUrl}
                alt={name || "Member"}
                className="h-12 w-12 shrink-0 rounded-xl border border-black/10 object-cover sm:h-13 sm:w-13 dark:border-white/15"
              />
            )}
            <div className="min-w-0">
              <h3 className="truncate font-landing-headline text-[17.5px] font-semibold tracking-[-0.025em] text-zinc-950 sm:text-[19px] dark:text-white">
                {name || "Unnamed Member"}
              </h3>
              <p className="mt-0.5 text-[12px] text-zinc-500 sm:text-[12.5px] dark:text-zinc-400">
                {[gender, age != null ? `${age} yrs` : null].filter(Boolean).join(" · ") ||
                  "Complete your profile details"}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-center rounded-xl border border-rose-500/22 bg-rose-500/[0.08] px-3 py-1.5 sm:px-3.5">
            <span className="text-[10px] font-medium text-rose-600 dark:text-rose-400">
              Blood
            </span>
            <span className="app-mono font-landing-headline text-[19px] leading-tight font-bold text-rose-600 sm:text-[20px] dark:text-rose-400">
              {bloodGroup || "—"}
            </span>
          </div>
        </div>

        {/* Dedicated Scannable QR Block (large module size + ISO 4-module quiet zone) */}
        <div className="app-inset mt-4 flex flex-col items-center gap-3.5 p-3.5 sm:flex-row sm:items-center sm:p-4">
          <button
            type="button"
            onClick={() => setQrExpanded(true)}
            className="shrink-0 cursor-pointer rounded-2xl border border-black/10 bg-white p-2 shadow-2xs transition-transform hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-white/15"
            aria-label="Enlarge Emergency QR code for easier scanning"
            title="Tap to enlarge QR code"
          >
            <QrSvg text={qrText} size={168} className="h-[168px] w-[168px]" />
          </button>

          <div className="min-w-0 flex-1 text-center sm:text-left">
            <p className="text-[11.5px] font-semibold uppercase tracking-wide text-blue-600 dark:text-blue-400">
              {qrMode === "plaintext"
                ? "Offline Plain-Text QR"
                : qrBundle.hasLiveToken
                ? "Online + Offline Smart QR"
                : "Offline Hybrid Emergency QR"}
            </p>
            <p className="mt-1 text-[12.5px] leading-snug text-zinc-700 dark:text-zinc-200">
              Scan with any phone camera to open the live Health ID online, or scan offline inside
              HealthORE&apos;s <span className="font-semibold">/scan</span> tool or installed PWA.
            </p>
            <div className="no-print mt-2.5 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <button
                type="button"
                onClick={() => setQrExpanded(true)}
                className="app-btn-secondary px-3 py-1.5 text-[11.5px]"
              >
                <Maximize2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                <span>Enlarge QR to Scan</span>
              </button>
              <Link
                href="/scan"
                className="app-btn-secondary px-3 py-1.5 text-[11.5px]"
              >
                <QrCode className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                <span>Open Scanner</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Critical Medical Warnings */}
        {criticalWarnings.length > 0 && (
          <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/[0.09] px-3 py-2">
            <span className="block text-[10.5px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
              Critical Medical Warnings
            </span>
            <span className="mt-0.5 block text-[12.5px] font-semibold text-amber-950 dark:text-amber-100">
              {criticalWarnings.join(" · ")}
            </span>
          </div>
        )}

        {/* Allergies & Privacy Tiles */}
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="app-tile p-3">
            <span className="block text-[11px] font-medium text-rose-600 dark:text-rose-400">
              Critical Allergies
            </span>
            <span className="mt-1 block text-[13px] font-semibold text-zinc-950 dark:text-white">
              {allergies.length ? allergies.join(", ") : "None recorded"}
            </span>
          </div>
          <div className="app-tile p-3">
            <span className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              NID, DOB &amp; Address
            </span>
            <span className="mt-1 flex items-center gap-1.5 text-[13px] font-semibold text-blue-600 dark:text-blue-400">
              <EyeOff className="h-3.5 w-3.5 shrink-0" />
              Hidden from public QR
            </span>
          </div>
        </div>

        {/* Conditions & Medications */}
        <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="app-tile p-3">
            <span className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Chronic Conditions
            </span>
            <span className="mt-1 block text-[12.5px] font-medium text-zinc-900 dark:text-zinc-100">
              {conditions.length ? conditions.join(", ") : "None recorded"}
            </span>
          </div>
          <div className="app-tile p-3">
            <span className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Current Medications
            </span>
            <span className="mt-1 block text-[12.5px] font-medium text-zinc-900 dark:text-zinc-100">
              {medications.length ? medications.join(", ") : "None recorded"}
            </span>
          </div>
        </div>

        {/* Vault / Printed Private Fields */}
        {(dobText || phone || address || nid) && (
          <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-black/[0.07] pt-3 dark:border-white/[0.08]">
            {dobText && <InfoCell label="Date of birth" value={dobText} mono />}
            {phone && <InfoCell label="Phone" value={phone} mono />}
            {nid && <InfoCell label="National ID" value={nid} mono />}
            {address && <InfoCell label="Address" value={address} full />}
          </div>
        )}

        {/* Guardian */}
        {hasGuardian && (
          <div className="mt-3 border-t border-black/[0.07] pt-3 dark:border-white/[0.08]">
            <p className="text-[11px] font-medium text-violet-600 dark:text-violet-400">
              Parent / Guardian
            </p>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-zinc-950 dark:text-white">
                {guardianName || "Guardian"}
              </span>
              {guardianPhone && (
                <span className="app-mono text-[12.5px] font-semibold text-blue-600 dark:text-blue-400">
                  {guardianPhone}
                </span>
              )}
            </div>
            {guardianNid && (
              <p className="app-mono mt-0.5 text-[11.5px] text-zinc-500 dark:text-zinc-400">
                NID: {guardianNid}
              </p>
            )}
          </div>
        )}

        {/* Emergency Contacts */}
        <div className="mt-3 border-t border-black/[0.07] pt-3 dark:border-white/[0.08]">
          <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Emergency Contacts (ICE)
          </p>
          {safeContacts.length === 0 ? (
            <p className="mt-1 text-[12.5px] text-zinc-500 dark:text-zinc-400">None added</p>
          ) : (
            <ul className="mt-1.5 space-y-1.5">
              {safeContacts.map((c, i) => (
                <li key={i} className="flex items-center justify-between gap-2 text-[12.5px]">
                  <span className="truncate text-zinc-900 dark:text-zinc-100">
                    {c.name}
                    {c.relation ? (
                      <span className="text-zinc-500 dark:text-zinc-400"> ({c.relation})</span>
                    ) : null}
                  </span>
                  <span className="app-mono shrink-0 text-[12px] font-semibold text-blue-600 dark:text-blue-400">
                    {c.phone}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <p className="mt-4 border-t border-black/[0.07] pt-3 text-[11px] leading-snug text-zinc-500 dark:border-white/[0.08] dark:text-zinc-400">
          In an emergency, call local emergency services (999). Self-reported clinical reference.
        </p>
      </div>

      <div className="no-print grid grid-cols-1 gap-2 min-[380px]:grid-cols-2">
        <button
          type="button"
          onClick={print}
          className="app-btn-secondary w-full px-4 py-2.5 text-[13px]"
        >
          <Printer className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
          <span>Print Health Card</span>
        </button>
        <button
          type="button"
          onClick={downloadLockScreen}
          className="app-btn-primary w-full px-4 py-2.5 text-[13px]"
        >
          <Download className="h-4 w-4 shrink-0" />
          <span>Lock-Screen PNG</span>
        </button>
      </div>

      {/* Offline QR Controls & Payload Inspector (never printed) */}
      <div className="no-print app-inset space-y-2.5 px-3.5 py-2.5 text-[12px]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="app-pill-tabs p-0.5">
            <button
              type="button"
              data-active={qrMode === "hybrid"}
              onClick={() => setQrMode("hybrid")}
              className="app-pill-tab px-2.5 py-1 text-[11px]"
            >
              Smart Hybrid (1 QR)
            </button>
            <button
              type="button"
              data-active={qrMode === "plaintext"}
              onClick={() => setQrMode("plaintext")}
              className="app-pill-tab px-2.5 py-1 text-[11px]"
            >
              Plain-Text (Zero-App)
            </button>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowInspect((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-1 font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
            >
              <WifiOff className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <span>Inspect Offline QR</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${showInspect ? "rotate-180" : ""}`}
              />
            </button>
            <Link
              href="/scan"
              className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline dark:text-blue-400"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>Test Scanner</span>
            </Link>
          </div>
        </div>

        {showInspect && (
          <div className="space-y-1.5 border-t border-black/[0.07] pt-2 text-[11.5px] text-zinc-600 dark:border-white/[0.08] dark:text-zinc-300">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="app-mono">
                Payload: {qrBundle.byteLength} chars · Scan density:{" "}
                <strong className="text-zinc-950 dark:text-white">{densityLabel}</strong>
              </span>
              <span className="font-medium text-blue-600 dark:text-blue-400">
                NID, DOB &amp; Street Address excluded
              </span>
            </div>
            {qrBundle.truncated && (
              <p className="text-amber-700 dark:text-amber-300">
                Lower-priority notes/lists were shortened so the QR stays fast to scan offline.
              </p>
            )}
            <p className="leading-relaxed text-zinc-500 dark:text-zinc-400">
              {qrMode === "hybrid"
                ? "Online scans open the full live portal. Offline PWA cameras or /scan decode the #h= clinical snapshot directly."
                : "Zero-app camera text format displays medical details directly in any phone camera without internet or apps."}
            </p>
          </div>
        )}
      </div>
      {qrExpanded && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Enlarged Emergency QR Code"
          className="no-print fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <button
            type="button"
            aria-label="Close QR dialog"
            onClick={() => setQrExpanded(false)}
            className="fixed inset-0 bg-black/65 backdrop-blur-[4px]"
          />
          <div className="app-panel-elevated relative z-10 w-full max-w-sm p-5 text-center sm:p-6">
            <SpecularTopLine />
            <div className="flex items-center justify-between gap-2 pb-3">
              <span className="text-[13px] font-semibold text-zinc-950 dark:text-white">
                {name || "Emergency Health ID"}
              </span>
              <button
                type="button"
                onClick={() => setQrExpanded(false)}
                aria-label="Close enlarged QR"
                className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border border-black/[0.09] text-zinc-500 hover:text-zinc-950 dark:border-white/[0.12] dark:text-zinc-300 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mx-auto inline-block rounded-3xl border border-black/10 bg-white p-3 shadow-xs">
              <QrSvg text={qrText} size={288} className="h-auto w-[min(288px,72vw)]" />
            </div>
            <p className="mt-3 text-[12px] text-zinc-500 dark:text-zinc-400">
              Hold camera 15–25 cm away. Pure high-contrast QR with full quiet zone for fast focus.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function InfoCell({ label, value, full = false, mono = false }) {
  return (
    <div className={full ? "col-span-2" : ""}>
      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <p
        className={`mt-0.5 text-[12.5px] font-medium text-slate-950 wrap-break-word dark:text-slate-100 ${
          mono ? "app-mono text-[12px]" : ""
        }`}
      >
        {value}
      </p>
      {qrExpanded && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Enlarged Emergency QR Code"
          className="no-print fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <button
            type="button"
            aria-label="Close QR dialog"
            onClick={() => setQrExpanded(false)}
            className="fixed inset-0 bg-black/65 backdrop-blur-[4px]"
          />
          <div className="app-panel-elevated relative z-10 w-full max-w-sm p-5 text-center sm:p-6">
            <SpecularTopLine />
            <div className="flex items-center justify-between gap-2 pb-3">
              <span className="text-[13px] font-semibold text-zinc-950 dark:text-white">
                {name || "Emergency Health ID"}
              </span>
              <button
                type="button"
                onClick={() => setQrExpanded(false)}
                aria-label="Close enlarged QR"
                className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border border-black/[0.09] text-zinc-500 hover:text-zinc-950 dark:border-white/[0.12] dark:text-zinc-300 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mx-auto inline-block rounded-3xl border border-black/10 bg-white p-3 shadow-xs">
              <QrSvg text={qrText} size={288} className="h-auto w-[min(288px,72vw)]" />
            </div>
            <p className="mt-3 text-[12px] text-zinc-500 dark:text-zinc-400">
              Hold camera 15–25 cm away. Pure high-contrast QR with full quiet zone for fast focus.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function QrSvg({ text, size = 168, className = "" }) {
  let qr = null;
  try {
    qr = QRCode.create(text || " ", { errorCorrectionLevel: "L" });
  } catch {
    return null;
  }
  const count = qr.modules.size;
  const data = qr.modules.data;
  const quiet = 4;
  const total = count + quiet * 2;
  const pathParts = [];

  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (data[r * count + c]) {
        pathParts.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
      }
    }
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${total} ${total}`}
      shapeRendering="crispEdges"
      className={`block bg-white ${className}`}
      role="img"
      aria-label="Emergency info QR code"
    >
      <rect x="0" y="0" width={total} height={total} fill="#ffffff" />
      <path d={pathParts.join("")} fill="#000000" />
    </svg>
  );
}

function calcAge(dob) {
  const d = new Date(dob);
  if (isNaN(d)) return null;
  const diff = Date.now() - d.getTime();
  return Math.max(0, Math.floor(diff / (365.25 * 24 * 3600 * 1000)));
}
