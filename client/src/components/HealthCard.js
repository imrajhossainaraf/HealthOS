"use client";

import { useSyncExternalStore } from "react";
import { Download, Printer } from "lucide-react";
import QRCode from "qrcode";
import BrandLogo, { BRAND_LOGO_SRC } from "@/components/BrandLogo";

/**
 * Printable emergency medical card. Pass `profile`, `contacts`, and
 * `publicCardToken` (when signed in) so the QR links to `/u/<publicCardToken>`
 * rather than exposing the user's database id.
 */
export default function HealthCard({ profile = {}, contacts = [], publicCardToken = null }) {
  const {
    name,
    bloodGroup,
    dob,
    gender,
    phone,
    address,
    nid,
    guardianName,
    guardianPhone,
    guardianNid,
    allergies = [],
    conditions = [],
    medications = [],
  } = profile;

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
      contacts[0] ? `ICE: ${contacts[0].name} ${contacts[0].phone}` : null,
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

    // Clean clinical dark header + crisp white card body
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, 1080, 1920);
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, 1080, 460);

    // Top spacer for lock-screen clock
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

    // Allergies & Conditions
    let y = 740;
    ctx.fillStyle = "#e11d48";
    ctx.font = "bold 26px sans-serif";
    ctx.fillText("ALLERGIES", 80, y);
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 36px sans-serif";
    ctx.fillText((allergies.length ? allergies.join(", ") : "None recorded").slice(0, 36), 80, y + 48);

    y += 140;
    ctx.fillStyle = "#475569";
    ctx.font = "bold 26px sans-serif";
    ctx.fillText("CHRONIC CONDITIONS", 80, y);
    ctx.fillStyle = "#0f172a";
    ctx.font = "34px sans-serif";
    ctx.fillText((conditions.length ? conditions.join(", ") : "None recorded").slice(0, 44), 80, y + 48);

    // Emergency Contacts
    y += 150;
    ctx.fillStyle = "#0d9488";
    ctx.font = "bold 28px sans-serif";
    ctx.fillText("EMERGENCY CONTACTS (IN CASE OF EMERGENCY)", 80, y);
    y += 55;
    const iceList = [
      ...(guardianPhone ? [{ name: guardianName || "Guardian", phone: guardianPhone }] : []),
      ...contacts.slice(0, 3),
    ];
    if (iceList.length === 0) {
      ctx.fillStyle = "#64748b";
      ctx.font = "30px sans-serif";
      ctx.fillText("Call 999 for National Emergency Dispatch", 80, y);
    } else {
      for (const c of iceList) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(80, y - 34, 920, 74);
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 2;
        ctx.strokeRect(80, y - 34, 920, 74);
        ctx.fillStyle = "#0f172a";
        ctx.font = "bold 30px sans-serif";
        ctx.fillText((c.name || "Contact").slice(0, 22), 108, y + 14);
        ctx.fillStyle = "#0d9488";
        ctx.fillText(c.phone || "", 600, y + 14);
        y += 92;
      }
    }

    ctx.fillStyle = "#64748b";
    ctx.font = "24px sans-serif";
    ctx.fillText("Set this image as your phone Lock Screen so first responders can help fast.", 80, 1820);

    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `healthore-lockscreen-${(name || "id").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
    a.click();
  };

  return (
    <div className="space-y-3">
      <div
        id="health-card"
        className="printable rounded-2xl border border-primary/40 bg-surface p-5 text-sm"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
          <div>
            <p className="inline-flex items-center gap-1.5 font-display text-xs uppercase tracking-widest text-primary">
              <BrandLogo className="h-4 w-auto shrink-0 object-contain" />
              <span>HealthORE · Emergency Medical Card</span>
            </p>
            <h3 className="mt-1 font-display text-xl font-bold">
              {name || "Unnamed"}
            </h3>
            <p className="text-muted">
              {[gender, age != null ? `${age} yrs` : null].filter(Boolean).join(" · ") || "—"}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-xs text-muted">Blood Group</p>
              <p className="font-display text-2xl font-extrabold text-emergency">
                {bloodGroup || "—"}
              </p>
            </div>
            <div className="flex flex-col items-center gap-0.5">
              <QrSvg text={qrText} />
              <span className="text-[8px] leading-none text-muted">
                {publicUrl ? "Scan for info" : "Scan card"}
              </span>
            </div>
          </div>
        </div>

        {(dobText || phone || address || nid) && (
          <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-border pt-3">
            {dobText && <InfoCell label="Date of birth" value={dobText} />}
            {phone && <InfoCell label="Phone" value={phone} />}
            {nid && <InfoCell label="National ID" value={nid} />}
            {address && <InfoCell label="Address" value={address} full />}
          </div>
        )}

        <CardRow label="Allergies" items={allergies} empty="None recorded" danger />
        <CardRow label="Conditions" items={conditions} empty="None recorded" />
        <CardRow label="Medications" items={medications} empty="None recorded" />

        {hasGuardian && (
          <div className="mt-3 border-t border-border pt-3">
            <p className="text-xs uppercase tracking-wide text-muted">Parent / Guardian</p>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span className="font-medium">{guardianName || "Guardian"}</span>
              {guardianPhone && <span className="text-primary">{guardianPhone}</span>}
            </div>
            {guardianNid && <p className="text-xs text-muted">NID: {guardianNid}</p>}
          </div>
        )}

        <div className="mt-3 border-t border-border pt-3">
          <p className="text-xs uppercase tracking-wide text-muted">Emergency Contacts</p>
          {contacts.length === 0 ? (
            <p className="mt-1 text-muted">None added</p>
          ) : (
            <ul className="mt-1 space-y-1">
              {contacts.map((c, i) => (
                <li key={i} className="flex justify-between gap-2">
                  <span>
                    {c.name}
                    {c.relation ? <span className="text-muted"> ({c.relation})</span> : null}
                  </span>
                  <span className="font-medium text-primary">{c.phone}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <p className="mt-4 text-[10px] leading-snug text-muted">
          In an emergency, call local emergency services. This card is informational and self-reported.
        </p>
      </div>

      <div className="no-print flex flex-wrap gap-2">
        <button
          type="button"
          onClick={print}
          className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface-2 px-4 py-2 text-sm font-medium hover:border-primary/50"
        >
          <Printer className="h-4 w-4 text-primary" />
          Print Health Card
        </button>
        <button
          type="button"
          onClick={downloadLockScreen}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:opacity-95"
        >
          <Download className="h-4 w-4" />
          Lock-Screen PNG
        </button>
      </div>
    </div>
  );
}

function InfoCell({ label, value, full }) {
  return (
    <div className={full ? "col-span-2" : ""}>
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-0.5 font-medium wrap-break-word">{value}</p>
    </div>
  );
}

function CardRow({ label, items, empty, danger }) {
  return (
    <div className="mt-3">
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      {items.length === 0 ? (
        <p className="mt-0.5 text-muted">{empty}</p>
      ) : (
        <p className={`mt-0.5 ${danger ? "font-medium text-emergency" : ""}`}>
          {items.join(", ")}
        </p>
      )}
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
          <rect key={`${r}-${c}`} x={c * cell} y={r * cell} width={cell} height={cell} fill="#0d1117" />
        );
      }
    }
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="rounded bg-white p-0.5"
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
