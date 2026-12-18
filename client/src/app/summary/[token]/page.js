import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { getDoctorSummaryByToken } from "@/server/services/publicReads.js";
import PrintSummaryButton from "./PrintSummaryButton";
import {
  PublicCardShell,
  SpecularTopLine,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";

export const dynamic = "force-dynamic";

function formatDateTime(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString("en-GB", {
      timeZone: "Asia/Dhaka",
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return String(iso);
  }
}

export default async function DoctorSummaryPage({ params }) {
  const { token } = await params;
  const result = await getDoctorSummaryByToken(token);

  if (!result.ok || !result.summary) {
    return (
      <PublicCardShell maxWidth="max-w-xl">
        <div className="app-panel-elevated relative overflow-hidden p-8 text-center">
          <SpecularTopLine tone="rose" />
          <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl border border-rose-500/25 bg-rose-500/[0.08] text-rose-700 dark:text-rose-400">
            <ShieldAlert className="h-5 w-5" />
          </span>
          <h1 className="mt-3 font-landing-headline text-[20px] font-semibold text-slate-950 dark:text-white">
            Doctor Summary Unavailable
          </h1>
          <p className="mt-1 text-[13.5px] text-slate-500 dark:text-slate-400">
            {result.error || "This summary link has expired or does not exist."}
          </p>
          <Link href="/" className="app-btn-primary mt-5 px-5 py-2.5 text-[13px]">
            Go to HealthORE
          </Link>
        </div>
      </PublicCardShell>
    );
  }

  const data = result.summary;
  const p = data.profile || {};

  return (
    <PublicCardShell maxWidth="max-w-3xl" headerRight={<PrintSummaryButton />}>
      <article
        id="doctor-summary"
        className="app-panel-elevated relative space-y-5 overflow-hidden p-4.5 sm:space-y-6 sm:p-7"
      >
        <SpecularTopLine />

        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-black/[0.07] pb-5 dark:border-white/[0.08]">
          <div className="flex min-w-0 items-center gap-3.5">
            {p.photoDataUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={p.photoDataUrl}
                alt={data.memberName || p.name || "Patient"}
                className="h-14 w-14 shrink-0 rounded-2xl border border-black/10 object-cover dark:border-white/15"
              />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-landing-headline text-[24px] font-semibold tracking-[-0.03em] text-zinc-950 dark:text-white">
                  {data.memberName || p.name}
                </h1>
                <StatusBadge tone="blue">24h Read-Only Snapshot</StatusBadge>
              </div>
              <p className="app-mono mt-1 text-[12px] text-zinc-500 dark:text-zinc-400">
                {[
                  p.gender,
                  p.dob ? `DOB ${p.dob}` : null,
                  p.heightCm ? `${p.heightCm} cm` : null,
                  p.weightKg ? `${p.weightKg} kg` : null,
                ]
                  .filter(Boolean)
                  .join(" · ") || "Patient record"}
              </p>
            </div>
          </div>
          <div className="flex flex-col items-center rounded-xl border border-rose-500/25 bg-rose-500/[0.08] px-4 py-2">
            <span className="text-[10px] font-medium text-rose-600 dark:text-rose-400">
              Blood Group
            </span>
            <span className="app-mono font-landing-headline text-[24px] leading-tight font-bold text-rose-600 dark:text-rose-400">
              {p.bloodGroup || "—"}
            </span>
          </div>
        </header>

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="app-tile p-3.5 text-[12.5px]">
            <p className="font-semibold text-rose-600 dark:text-rose-400">Allergies</p>
            <p className="mt-1 font-medium text-zinc-950 dark:text-white">
              {p.allergies || "None recorded"}
            </p>
          </div>
          <div className="app-tile p-3.5 text-[12.5px]">
            <p className="font-medium text-zinc-500 dark:text-zinc-400">Chronic Conditions</p>
            <p className="mt-1 text-zinc-950 dark:text-zinc-100">
              {p.conditions || "None recorded"}
            </p>
          </div>
          <div className="app-tile p-3.5 text-[12.5px]">
            <p className="font-medium text-zinc-500 dark:text-zinc-400">Reported Medications</p>
            <p className="mt-1 text-zinc-950 dark:text-zinc-100">
              {p.medications || "None listed"}
            </p>
          </div>
        </section>

        <section>
          <div className="flex items-center justify-between">
            <h2 className="font-landing-headline text-[16px] font-semibold text-slate-950 dark:text-white">
              Recent Vitals
            </h2>
            <span className="app-mono text-[11.5px] text-slate-500 dark:text-slate-400">
              {data.vitals?.length || 0} logged
            </span>
          </div>
          {!data.vitals?.length ? (
            <p className="mt-1.5 text-[12.5px] text-slate-500 dark:text-slate-400">
              No recent vitals recorded.
            </p>
          ) : (
            <div className="app-inset mt-2.5 divide-y divide-slate-200 text-[12.5px] dark:divide-[#263147]">
              {data.vitals.map((v, i) => (
                <div key={i} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <span className="font-medium capitalize text-slate-950 dark:text-white">
                    {v.type === "bp" ? (
                      <>
                        BP{" "}
                        <span className="app-mono font-semibold">
                          {v.systolic}/{v.diastolic} mmHg
                        </span>
                      </>
                    ) : (
                      <>
                        {v.type}:{" "}
                        <span className="app-mono font-semibold">
                          {v.value} {v.unit}
                        </span>
                      </>
                    )}
                  </span>
                  <span className="app-mono text-[11.5px] text-slate-500 dark:text-slate-400">
                    {formatDateTime(v.recordedAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section>
          <div className="flex items-center justify-between">
            <h2 className="font-landing-headline text-[16px] font-semibold text-slate-950 dark:text-white">
              Active Prescriptions
            </h2>
            <span className="app-mono text-[11.5px] text-slate-500 dark:text-slate-400">
              {data.prescriptions?.length || 0} attached
            </span>
          </div>
          {!data.prescriptions?.length ? (
            <p className="mt-1.5 text-[12.5px] text-slate-500 dark:text-slate-400">
              No active prescriptions attached.
            </p>
          ) : (
            <div className="mt-2.5 space-y-2.5">
              {data.prescriptions.map((rx, i) => (
                <div key={i} className="app-inset p-3.5 text-[12.5px]">
                  <p className="font-semibold text-slate-950 dark:text-white">
                    {rx.title}{" "}
                    {rx.date ? (
                      <span className="app-mono font-normal text-slate-500 dark:text-slate-400">
                        ({rx.date})
                      </span>
                    ) : (
                      ""
                    )}
                  </p>
                  {rx.medicines?.length > 0 && (
                    <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-600 dark:text-slate-400">
                      {rx.medicines.map((m, idx) => (
                        <li key={idx}>
                          <strong className="text-slate-950 dark:text-white">{m.name}</strong>{" "}
                          {m.dose && <span className="app-mono">{m.dose}</span>}{" "}
                          {m.when ? `— ${m.when}` : ""} {m.meal ? `(${m.meal})` : ""}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <footer className="app-mono border-t border-slate-200 pt-3.5 text-[11px] text-slate-500 dark:border-[#263147] dark:text-slate-400">
          Generated {formatDateTime(data.createdAt)} · Expires automatically{" "}
          {formatDateTime(data.expiresAt)}
        </footer>
      </article>
    </PublicCardShell>
  );
}
