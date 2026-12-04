import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const alt = "HealthORE — Family Care & Emergency Response OS";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

const PILLS = [
  "3-Stage Emergency SOS",
  "Opaque Medical QR ID",
  "Family Care Vault",
  "Blood Donor Network",
];

export default async function OpenGraphImage() {
  const logoData = await readFile(
    join(process.cwd(), "public/images/healthore-logo.png"),
    "base64"
  );
  const logoSrc = `data:image/png;base64,${logoData}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background:
            "radial-gradient(circle at 85% 15%, rgba(20, 184, 166, 0.24), transparent 45%), radial-gradient(circle at 12% 88%, rgba(225, 29, 72, 0.16), transparent 42%), #090b10",
          color: "#f8fafc",
          fontFamily: "sans-serif",
        }}
      >
        {/* Top brand bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logoSrc}
              width={59}
              height={54}
              alt="HealthORE logo"
              style={{ objectFit: "contain" }}
            />
            <div
              style={{
                display: "flex",
                alignItems: "baseline",
                fontSize: "36px",
                fontWeight: 700,
                letterSpacing: "-0.03em",
              }}
            >
              <span>Health</span>
              <span style={{ color: "#2dd4bf" }}>ORE</span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              padding: "10px 18px",
              borderRadius: "999px",
              border: "1px solid rgba(255, 255, 255, 0.12)",
              background: "rgba(255, 255, 255, 0.04)",
              fontSize: "18px",
              color: "#cbd5e1",
            }}
          >
            <div
              style={{
                width: "10px",
                height: "10px",
                borderRadius: "999px",
                background: "#14b8a6",
              }}
            />
            <span>Family Care &amp; Emergency OS</span>
          </div>
        </div>

        {/* Main headline */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "20px",
            maxWidth: "980px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontSize: "64px",
              fontWeight: 700,
              lineHeight: 1.08,
              letterSpacing: "-0.04em",
            }}
          >
            <span style={{ color: "#ffffff" }}>
              Your family&apos;s medical memory.
            </span>
            <span style={{ color: "#94a3b8" }}>Your lifeline in seconds.</span>
          </div>
          <div
            style={{
              fontSize: "24px",
              lineHeight: 1.45,
              color: "#cbd5e1",
              maxWidth: "860px",
            }}
          >
            Organize prescriptions, privacy-filtered medical QR IDs, 3-stage SOS
            dispatch, blood donor matching, and offline first aid in one
            platform.
          </div>
        </div>

        {/* Bottom capability pills */}
        <div style={{ display: "flex", gap: "14px", flexWrap: "wrap" }}>
          {PILLS.map((label) => (
            <div
              key={label}
              style={{
                display: "flex",
                alignItems: "center",
                padding: "12px 20px",
                borderRadius: "12px",
                border: "1px solid rgba(255, 255, 255, 0.12)",
                background: "rgba(255, 255, 255, 0.05)",
                fontSize: "19px",
                fontWeight: 600,
                color: "#e2e8f0",
              }}
            >
              {label}
            </div>
          ))}
        </div>
      </div>
    ),
    { ...size }
  );
}
