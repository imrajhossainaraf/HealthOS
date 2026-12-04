"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { Printer, ShieldAlert } from "lucide-react";
import { summaryApi } from "@/lib/api";
import BrandLogo from "@/components/BrandLogo";

export default function DoctorSummaryPage({ params }) {
  const { token } = use(params);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    summaryApi
      .getByToken(token)
      .then((res) => {
        if (!cancelled) setData(res.summary);
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || "This summary link has expired or does not exist.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (loading) {
    return <div className="mx-auto max-w-3xl px-4 py-16 text-sm text-muted">Loading clinical summary…</div>;
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-border bg-surface p-8">
          <ShieldAlert className="mx-auto h-10 w-10 text-emergency" />
          <h1 className="mt-3 font-display text-xl font-bold">Doctor Summary Unavailable</h1>
          <p className="mt-1 text-sm text-muted">{error}</p>
          <Link href="/" className="mt-5 inline-block rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white">
            Go to HealthORE
          </Link>
        </div>
      </div>
    );
  }

  const p = data.profile || {};

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link href="/" className="inline-flex items-center gap-2 font-display text-sm font-bold text-text">
          <BrandLogo className="h-6 w-auto shrink-0 object-contain" />
          <span>
            Health<span className="text-primary">ORE</span> · 24h Doctor Visit Summary
          </span>
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white"
        >
          <Printer className="h-4 w-4" /> Print Summary
        </button>
      </div>

      <article className="space-y-6 rounded-2xl border border-border bg-surface p-6">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">Read-Only Clinical Snapshot</p>
            <h1 className="mt-1 font-display text-2xl font-bold text-text">{data.memberName || p.name}</h1>
            <p className="text-xs text-muted">
              {[p.gender, p.dob ? `DOB ${p.dob}` : null, p.heightCm ? `${p.heightCm} cm` : null, p.weightKg ? `${p.weightKg} kg` : null]
                .filter(Boolean)
                .join(" · ") || "Patient record"}
            </p>
          </div>
          <div className="rounded-xl border border-emergency/30 bg-emergency/5 px-4 py-2 text-center">
            <p className="text-[10px] font-semibold uppercase text-muted">Blood Group</p>
            <p className="font-display text-2xl font-extrabold text-emergency">{p.bloodGroup || "—"}</p>
          </div>
        </header>

        <section className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-emergency/30 bg-emergency/5 p-3.5 text-xs">
            <p className="font-semibold uppercase text-emergency">Allergies</p>
            <p className="mt-1 font-medium text-text">{p.allergies || "None recorded"}</p>
          </div>
          <div className="rounded-xl border border-border bg-base p-3.5 text-xs">
            <p className="font-semibold uppercase text-muted">Chronic Conditions</p>
            <p className="mt-1 text-text">{p.conditions || "None recorded"}</p>
          </div>
          <div className="rounded-xl border border-border bg-base p-3.5 text-xs">
            <p className="font-semibold uppercase text-muted">Reported Medications</p>
            <p className="mt-1 text-text">{p.medications || "None listed"}</p>
          </div>
        </section>

        <section>
          <h2 className="font-display text-base font-semibold">Recent Vitals ({data.vitals?.length || 0})</h2>
          {!data.vitals?.length ? (
            <p className="mt-1 text-xs text-muted">No recent vitals recorded.</p>
          ) : (
            <div className="mt-2 divide-y divide-border rounded-xl border border-border bg-base text-xs">
              {data.vitals.map((v, i) => (
                <div key={i} className="flex items-center justify-between gap-3 px-3.5 py-2">
                  <span className="font-medium capitalize">
                    {v.type === "bp" ? `BP ${v.systolic}/${v.diastolic} mmHg` : `${v.type}: ${v.value} ${v.unit}`}
                  </span>
                  <span className="text-muted">{new Date(v.recordedAt).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section>
          <h2 className="font-display text-base font-semibold">Active Prescriptions ({data.prescriptions?.length || 0})</h2>
          {!data.prescriptions?.length ? (
            <p className="mt-1 text-xs text-muted">No active prescriptions attached.</p>
          ) : (
            <div className="mt-2 space-y-2.5">
              {data.prescriptions.map((rx, i) => (
                <div key={i} className="rounded-xl border border-border bg-base p-3.5 text-xs">
                  <p className="font-semibold text-text">
                    {rx.title} {rx.date ? `(${rx.date})` : ""}
                  </p>
                  {rx.medicines?.length > 0 && (
                    <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-muted">
                      {rx.medicines.map((m, idx) => (
                        <li key={idx}>
                          <b className="text-text">{m.name}</b> {m.dose} {m.when ? `— ${m.when}` : ""} {m.meal ? `(${m.meal})` : ""}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <footer className="border-t border-border pt-3 text-[11px] text-muted">
          Generated {new Date(data.createdAt).toLocaleString()} · Expires automatically {new Date(data.expiresAt).toLocaleString()}
        </footer>
      </article>
    </div>
  );
}
