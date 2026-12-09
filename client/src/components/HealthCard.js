"use client";

import { useSyncExternalStore } from "react";
import { BadgeCheck, Download, EyeOff, Printer } from "lucide-react";
import QRCode from "qrcode";
import BrandLogo, { BRAND_LOGO_SRC } from "@/components/BrandLogo";
import { SpecularTopLine, StatusBadge } from "@/components/ui/WorkspacePrimitives";

/**
 * Printable emergency medical card. Pass `profile`, `contacts`, and
 * `publicCardToken` (when signed in) so the QR links to `/u/<publicCardToken>`
 * rather than exposing the user's database id.
 */
export default function HealthCard({ profile = {}, contacts = [], publicCardToken = null }) {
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
  const safeContacts = Array.isArray(contacts) ? contacts : [];

  const age = dob ? calcAge(dob) : null;
  const dobText = dob
    ? new Date(dob).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
    : null;
  const hasGuardian = guardianName || guardianPhone || guardianNid;

  const origin = useSyncExternalStore(
    () => () => {},
    () => (typeof window !== "undefined" ? window.location.origin : ""),
    () => ""
  );

  const publicUrl = publicCardToken && origin ? `${origin}/u/${publicCardToken}` : null;
  const qrText =
    publicUrl ||
    [
      `HealthORE Emergency Card`,
      `Name: ${name || "—"}`,
      `Blood: ${bloodGroup || "—"}`,
      allergies.length ? `Allergies: ${allergies.slice(0, 4).join(", ")}` : null,
      safeContacts[0] ? `ICE: ${safeContacts[0].name} ${safeContacts[0].phone}` : null,
    ]
      .filter(Boolean)
      .join("\n")
      .slice(0, 280);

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

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 62px sans-serif";
    ctx.fillText((name || "HealthORE Member").slice(0, 26), 80, 380);

    // Blood group pill
    ctx.fillStyle = "#e11d48";
    ctx.fillRect(80, 520, 340, 140);
    ctx.fillStyle = "#ffffff";
    ctx.font = "24px sans-serif";
    ctx.fillText("BLOOD GROUP", 112, 565);
    ctx.font = "bold 64px sans-serif";
    ctx.fillText(bloodGroup || "Unset", 112, 635);

    // QR box on the right
    try {
      const qrCanvas = document.createElement("canvas");
      await QRCode.toCanvas(qrCanvas, qrText, { width: 320, margin: 2 });
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(660, 520, 340, 380);
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 4;
      ctx.strokeRect(660, 520, 340, 380);
      ctx.drawImage(qrCanvas, 670, 530, 320, 320);
      ctx.fillStyle = "#475569";
      ctx.font = "bold 22px sans-serif";
      ctx.fillText("SCAN FOR EMERGENCY INFO", 680, 882);
    } catch {
      // Ignore QR canvas fallback errors.
    }

    // Allergies, Critical Warnings & Conditions
    let y = 740;
    ctx.fillStyle = "#e11d48";
    ctx.font = "bold 26px sans-serif";
    ctx.fillText("ALLERGIES", 80, y);
    ctx.fillStyle = "#0a0d14";
    ctx.font = "bold 34px sans-serif";
    ctx.fillText(
      (allergies.length ? allergies.join(", ") : "None recorded").slice(0, 32),
      80,
      y + 46
    );

    if (criticalWarnings.length > 0) {
      y += 120;
      ctx.fillStyle = "#b45309";
      ctx.font = "bold 26px sans-serif";
      ctx.fillText("CRITICAL WARNINGS", 80, y);
      ctx.fillStyle = "#78350f";
      ctx.font = "bold 32px sans-serif";
      ctx.fillText(criticalWarnings.join(" · ").slice(0, 44), 80, y + 44);
    }

    y += 130;
    ctx.fillStyle = "#475569";
    ctx.font = "bold 26px sans-serif";
    ctx.fillText("CHRONIC CONDITIONS", 80, y);
    ctx.fillStyle = "#0a0d14";
    ctx.font = "34px sans-serif";
    ctx.fillText(
      (conditions.length ? conditions.join(", ") : "None recorded").slice(0, 44),
      80,
      y + 46
    );

    // Emergency Contacts
    y += 135;
    ctx.fillStyle = "#0b7d73";
    ctx.font = "bold 28px sans-serif";
    ctx.fillText("EMERGENCY CONTACTS (IN CASE OF EMERGENCY)", 80, y);
    y += 55;
    const iceList = [
      ...(guardianPhone ? [{ name: guardianName || "Guardian", phone: guardianPhone }] : []),
      ...safeContacts.slice(0, 3),
    ];
    if (iceList.length === 0) {
      ctx.fillStyle = "#5a6475";
      ctx.font = "30px sans-serif";
      ctx.fillText("Call 999 for National Emergency Dispatch", 80, y);
    } else {
      for (const c of iceList) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(80, y - 34, 920, 74);
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 2;
        ctx.strokeRect(80, y - 34, 920, 74);
        ctx.fillStyle = "#0a0d14";
        ctx.font = "bold 30px sans-serif";
        ctx.fillText((c.name || "Contact").slice(0, 22), 108, y + 14);
        ctx.fillStyle = "#0b7d73";
        ctx.fillText(c.phone || "", 600, y + 14);
        y += 92;
      }
    }

    ctx.fillStyle = "#5a6475";
    ctx.font = "24px sans-serif";
    ctx.fillText(
      "Set this image as your phone Lock Screen so first responders can help fast.",
      80,
      1820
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
            {publicUrl ? "QR Active" : "Offline QR"}
          </StatusBadge>
        </div>

        {/* Identity + Photo + Blood Group + QR */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {photoDataUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={photoDataUrl}
                alt={name || "Member"}
                className="h-11 w-11 shrink-0 rounded-xl border border-black/10 object-cover sm:h-12 sm:w-12 dark:border-white/15"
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

          <div className="flex shrink-0 items-center gap-2">
            <div className="flex flex-col items-center rounded-xl border border-rose-500/22 bg-rose-500/[0.08] px-2.5 py-1.5 sm:px-3">
              <span className="text-[10px] font-medium text-rose-600 dark:text-rose-400">
                Blood
              </span>
              <span className="app-mono font-landing-headline text-[18px] leading-tight font-bold text-rose-600 sm:text-[19px] dark:text-rose-400">
                {bloodGroup || "—"}
              </span>
            </div>

            <div className="flex flex-col items-center gap-1">
              <div className="rounded-xl border border-black/10 bg-white p-1 shadow-2xs dark:border-white/15">
                <QrSvg text={qrText} size={54} />
              </div>
              <span className="app-mono text-[9px] leading-none text-zinc-500 dark:text-zinc-400">
                {publicUrl ? "Scan info" : "Offline"}
              </span>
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
    </div>
  );
}

function QrSvg({ text, size = 56 }) {
  let qr = null;
  for (const errorCorrectionLevel of ["M", "L"]) {
    try {
      qr = QRCode.create(text || " ", { errorCorrectionLevel });
      break;
    } catch {
      /* try lower level */
    }
  }
  if (!qr) return null;
  const count = qr.modules.size;
  const data = qr.modules.data;
  const cell = size / count;
  const rects = [];
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (data[r * count + c]) {
        rects.push(
          <rect
            key={`${r}-${c}`}
            x={c * cell}
            y={r * cell}
            width={cell}
            height={cell}
            fill="#0a0d14"
          />
        );
      }
    }
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="block rounded bg-white"
      role="img"
      aria-label="Emergency info QR code"
    >
      {rects}
    </svg>
  );
}

function calcAge(dob) {
  const d = new Date(dob);
  if (isNaN(d)) return null;
  const diff = Date.now() - d.getTime();
  return Math.max(0, Math.floor(diff / (365.25 * 24 * 3600 * 1000)));
}
