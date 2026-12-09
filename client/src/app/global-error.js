"use client";

import { GOOGLE_TAG_INIT, GOOGLE_TAG_SCRIPT_SRC } from "@/lib/site";

// Catches errors in the root layout itself; must render its own <html>/<body>.
export default function GlobalError({ reset }) {
  return (
    <html lang="en">
      <head>
        <script async src={GOOGLE_TAG_SCRIPT_SRC} />
        <script dangerouslySetInnerHTML={{ __html: GOOGLE_TAG_INIT }} />
      </head>
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          padding: 16,
          boxSizing: "border-box",
          display: "grid",
          placeItems: "center",
          background: "linear-gradient(180deg, #fafafc 0%, #f4f6fa 100%)",
          color: "#0a0d14",
          fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: 440,
            boxSizing: "border-box",
            margin: "0 auto",
            padding: 24,
            borderRadius: 24,
            background: "rgba(255,255,255,0.9)",
            border: "1px solid rgba(10,13,20,0.085)",
            boxShadow: "0 24px 56px -26px rgba(10,13,20,0.16)",
            textAlign: "center",
          }}
        >
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 10,
              marginBottom: 24,
              fontWeight: 600,
              fontSize: 16,
              letterSpacing: "-0.02em",
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/healthore-logo.png"
              alt="HealthORE"
              width={28}
              height={26}
              style={{ objectFit: "contain" }}
            />
            <span>HealthORE</span>
          </div>

          <div
            style={{
              width: 48,
              height: 48,
              margin: "0 auto",
              borderRadius: 16,
              display: "grid",
              placeItems: "center",
              background: "rgba(225, 29, 72, 0.08)",
              border: "1px solid rgba(225, 29, 72, 0.22)",
              color: "#e11d48",
            }}
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
              <path d="M12 9v4" />
              <path d="M12 17h.01" />
            </svg>
          </div>

          <h1 style={{ marginTop: 16, fontSize: 22, fontWeight: 600, letterSpacing: "-0.025em" }}>
            Application error
          </h1>
          <p style={{ marginTop: 8, fontSize: 14, color: "#5a6475", lineHeight: 1.55 }}>
            A critical error occurred. Your saved data is safe — please reload the app.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: 24,
              background: "#0a0d14",
              color: "#ffffff",
              border: 0,
              borderRadius: 9999,
              padding: "10px 24px",
              fontSize: 14,
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            Reload application
          </button>
        </div>
      </body>
    </html>
  );
}
