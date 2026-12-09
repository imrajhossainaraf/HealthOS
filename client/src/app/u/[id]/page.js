import Link from "next/link";
import { headers } from "next/headers";
import { after } from "next/server";
import {
  Activity,
  AlertTriangle,
  ClipboardList,
  ExternalLink,
  EyeOff,
  FileText,
  HeartPulse,
  MapPin,
  Phone,
  Pill,
  ShieldAlert,
  Stethoscope,
  Syringe,
  UserCheck,
} from "lucide-react";
import {
  getPublicCardByToken,
  recordCardScanAndNotify,
} from "@/server/services/publicReads.js";
import {
  PublicCardShell,
  SpecularTopLine,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";

export const dynamic = "force-dynamic";

const VITAL_LABELS = {
  bp: "Blood Pressure",
  sugar: "Blood Sugar",
  spo2: "Oxygen (SpO2)",
  temp: "Temperature",
  hr: "Heart Rate",
  weight: "Weight",
};

function formatVitalReading(v) {
  if (!v) return "—";
  if (v.type === "bp") return `${v.systolic}/${v.diastolic} ${v.unit || "mmHg"}`;
  return `${v.value} ${v.unit || ""}`.trim();
}

/**
 * Advanced QR Digital Medical Identity — Server Component SSR destination of
 * the patient's revocable QR Health Card (/u/[token]).
 * Immediately exposes all authorized medical records on scan so community
 * emergencies and clinicians can act fast, with direct entry to the password-
 * authorized Doctor Portal (/doctor/[token]).
 */
export default async function PublicUserPage({ params }) {
  const { id } = await params;
  const hdrs = await headers();
  const xff = hdrs.get("x-forwarded-for");
  const ip = xff ? xff.split(",")[0]?.trim() : hdrs.get("x-real-ip")?.trim() || "";

  const result = await getPublicCardByToken(id);

  if (!result.ok) {
    return (
      <PublicCardShell maxWidth="max-w-lg">
        <div className="app-panel-elevated relative overflow-hidden p-6 text-center">
          <SpecularTopLine tone="rose" />
          <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl border border-rose-500/25 bg-rose-500/[0.08] text-rose-700 dark:text-rose-400">
            <ShieldAlert className="h-5 w-5" />
          </span>
          <h1 className="mt-3 font-landing-headline text-[19px] font-semibold text-slate-950 dark:text-white">
            Health ID not available
          </h1>
          <p className="mt-1 text-[13.5px] text-slate-500 dark:text-slate-400">
            {result.error || "This emergency QR card is disabled or has been rotated."}
          </p>
        </div>
      </PublicCardShell>
    );
  }

  after(async () => {
    await recordCardScanAndNotify(result.userId, ip, result.notifyOnScan);
  });

  const u = result.card;
  const latestVitalsList = Object.values(u.latestVitals || {});

  return (
    <PublicCardShell maxWidth="max-w-3xl">
      <div className="space-y-4">
        {/* PRIMARY DIGITAL MEDICAL IDENTITY HEADER */}
        <article className="app-panel-elevated relative overflow-hidden border-rose-500/25 p-4.5 sm:p-6">
          <SpecularTopLine tone="rose" />

          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-black/[0.07] pb-4 sm:gap-4 dark:border-white/[0.08]">
            <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-3.5">
              {u.photoDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={u.photoDataUrl}
                  alt={u.name || "HealthORE Member"}
                  className="h-16 w-16 shrink-0 rounded-2xl border border-black/10 object-cover dark:border-white/15"
                />
              ) : (
                <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-rose-500 to-violet-600 font-landing-headline text-[22px] font-bold text-white">
                  {(u.name || "H").slice(0, 2).toUpperCase()}
                </span>
              )}
              <div className="min-w-0">
                <h1 className="truncate font-landing-headline text-[22px] font-semibold tracking-[-0.025em] text-zinc-950 dark:text-white">
                  {u.name || "HealthORE Member"}
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[12.5px] text-zinc-500 dark:text-zinc-400">
                  <StatusBadge tone="rose" dot>
                    Digital Medical ID
                  </StatusBadge>
                  {u.age != null && <span className="app-mono font-medium">{u.age} yrs</span>}
                  {u.gender && <span>· {u.gender}</span>}
                  {u.area && (
                    <span className="inline-flex items-center gap-1">
                      · <MapPin className="h-3 w-3" /> {u.area}
                    </span>
                  )}
                </div>
                {(u.phone || u.bmi) && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[12px] text-zinc-600 dark:text-zinc-300">
                    {u.phone && (
                      <a
                        href={`tel:${u.phone.replace(/\s/g, "")}`}
                        className="app-mono font-semibold text-blue-600 hover:underline dark:text-blue-400"
                      >
                        {u.phone}
                      </a>
                    )}
                    {u.bmi && (
                      <span className="app-mono text-zinc-500 dark:text-zinc-400">
                        {u.heightCm} cm · {u.weightKg} kg · BMI {u.bmi.value} ({u.bmi.category})
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {u.bloodGroup && (
              <div className="flex shrink-0 flex-col items-center rounded-2xl border border-rose-500/30 bg-rose-600 px-4 py-2 text-white shadow-sm">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-rose-100">
                  Blood Group
                </span>
                <span className="app-mono font-landing-headline text-[24px] leading-tight font-bold text-white">
                  {u.bloodGroup}
                </span>
              </div>
            )}
          </div>

          {/* CRITICAL WARNINGS BANNER */}
          {u.criticalWarnings?.length > 0 && (
            <div className="mt-4 rounded-2xl border border-amber-500/35 bg-amber-500/[0.1] p-4">
              <p className="flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                <AlertTriangle className="h-4 w-4" />
                <span>Critical Medical Warnings</span>
              </p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13.5px] font-semibold text-amber-950 dark:text-amber-100">
                {u.criticalWarnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* ALLERGIES + PRIVACY + CONDITIONS + CURRENT MEDS */}
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="app-tile border-rose-500/20 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-rose-600 dark:text-rose-400">
                Allergies
              </p>
              <p className="mt-1 text-[13.5px] font-semibold text-zinc-950 dark:text-white">
                {u.allergies?.length ? u.allergies.join(", ") : "None disclosed"}
              </p>
            </div>
            <div className="app-tile p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                Private Vault Protection
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-[13px] font-semibold text-blue-600 dark:text-blue-400">
                <EyeOff className="h-3.5 w-3.5 shrink-0" />
                NID &amp; Street Address Locked
              </p>
            </div>
            <div className="app-tile p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                Chronic Conditions
              </p>
              <p className="mt-1 text-[13.5px] font-medium text-zinc-950 dark:text-zinc-100">
                {u.conditions?.length ? u.conditions.join(", ") : "None recorded"}
              </p>
            </div>
            <div className="app-tile p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                Current Medications
              </p>
              <p className="mt-1 text-[13.5px] font-medium text-zinc-950 dark:text-zinc-100">
                {u.medications?.length ? u.medications.join(", ") : "None recorded"}
              </p>
            </div>
          </div>

          {/* ACTION STRIP: CALL 999 + DOCTOR PORTAL */}
          <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <a href="tel:999" className="app-btn-danger w-full px-4 py-3 text-[13px] sm:px-5 sm:text-[13.5px]">
              <Phone className="h-4 w-4 shrink-0" />
              <span>Call National Emergency (999)</span>
            </a>
            <Link
              href={`/doctor/${encodeURIComponent(id)}`}
              className="app-btn-accent w-full px-4 py-3 text-[13px] sm:px-5 sm:text-[13.5px]"
            >
              <Stethoscope className="h-4 w-4 shrink-0" />
              <span>
                {u.hasDoctorPortal
                  ? "Doctor Portal · Write Prescription"
                  : "Doctor Direct Portal"}
              </span>
            </Link>
          </div>
        </article>

        {/* EMERGENCY CONTACTS & GUARDIAN */}
        <section className="app-panel p-5">
          <h2 className="flex items-center gap-2 font-landing-headline text-[15.5px] font-semibold text-zinc-950 dark:text-white">
            <Phone className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            <span>Emergency Contacts &amp; Guardian</span>
          </h2>
          <div className="mt-3 space-y-2 text-[13.5px]">
            {u.guardian && (u.guardian.name || u.guardian.phone) && (
              <div className="app-inset flex items-center justify-between gap-2 px-3.5 py-2.5">
                <span className="font-medium text-zinc-950 dark:text-white">
                  {u.guardian.name || "Guardian"}{" "}
                  <span className="text-[12px] text-violet-600 dark:text-violet-400">
                    (Guardian)
                  </span>
                </span>
                {u.guardian.phone && (
                  <a
                    href={`tel:${u.guardian.phone.replace(/\s/g, "")}`}
                    className="app-mono font-semibold text-teal-700 hover:underline dark:text-teal-400"
                  >
                    {u.guardian.phone}
                  </a>
                )}
              </div>
            )}
            {(!u.contacts || u.contacts.length === 0) && !u.guardian ? (
              <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
                No emergency contacts disclosed.
              </p>
            ) : (
              (u.contacts || []).map((c, i) => (
                <div
                  key={i}
                  className="app-inset flex items-center justify-between gap-2 px-3.5 py-2.5"
                >
                  <span className="text-zinc-950 dark:text-white">
                    {c.name}
                    {c.relation && (
                      <span className="text-[12px] text-zinc-500 dark:text-zinc-400">
                        {" "}
                        ({c.relation})
                      </span>
                    )}
                  </span>
                  {c.phone && (
                    <a
                      href={`tel:${c.phone.replace(/\s/g, "")}`}
                      className="app-mono font-semibold text-teal-700 hover:underline dark:text-teal-400"
                    >
                      {c.phone}
                    </a>
                  )}
                </div>
              ))
            )}
          </div>
        </section>

        {/* VITAL RECORDS */}
        {latestVitalsList.length > 0 && (
          <section className="app-panel p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-landing-headline text-[15.5px] font-semibold text-zinc-950 dark:text-white">
                <Activity className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <span>Latest Vital Records</span>
              </h2>
              <StatusBadge tone="blue" mono>
                {u.vitals?.length || 0} logged
              </StatusBadge>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {latestVitalsList.map((v) => (
                <div key={v.type} className="app-inset p-3">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                      {VITAL_LABELS[v.type] || v.type}
                    </span>
                    <StatusBadge
                      tone={v.risk === "high" ? "rose" : v.risk === "elevated" ? "amber" : "emerald"}
                    >
                      {v.risk || "normal"}
                    </StatusBadge>
                  </div>
                  <p className="app-mono mt-1.5 text-[16px] font-bold text-zinc-950 dark:text-white">
                    {formatVitalReading(v)}
                  </p>
                  <p className="app-mono mt-0.5 text-[10.5px] text-zinc-500 dark:text-zinc-400">
                    {v.recordedAt ? new Date(v.recordedAt).toLocaleDateString() : ""}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* PRESCRIPTIONS (INCLUDING DOCTOR-PORTAL PRESCRIPTIONS) */}
        <section className="app-panel p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-landing-headline text-[15.5px] font-semibold text-zinc-950 dark:text-white">
              <Pill className="h-4 w-4 text-violet-600 dark:text-violet-400" />
              <span>Prescriptions</span>
            </h2>
            <StatusBadge tone="purple" mono>
              {u.prescriptions?.length || 0} on file
            </StatusBadge>
          </div>
          {!u.prescriptions?.length ? (
            <p className="mt-3 text-[13px] text-zinc-500 dark:text-zinc-400">
              No prescriptions recorded yet.
            </p>
          ) : (
            <div className="mt-3 space-y-3">
              {u.prescriptions.map((rx, idx) => (
                <div key={rx.id || idx} className="app-inset p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-zinc-950 dark:text-white">{rx.title}</p>
                        {rx.source === "doctor_portal" && (
                          <StatusBadge tone="blue">
                            <UserCheck className="h-3 w-3" /> Doctor Written
                          </StatusBadge>
                        )}
                      </div>
                      {rx.prescribedBy?.name && (
                        <p className="mt-0.5 text-[12px] text-blue-700 dark:text-blue-300">
                          Dr. {rx.prescribedBy.name}
                          {rx.prescribedBy.specialty ? ` · ${rx.prescribedBy.specialty}` : ""}
                          {rx.prescribedBy.clinic ? ` · ${rx.prescribedBy.clinic}` : ""}
                          {rx.prescribedBy.regNo ? ` (Reg: ${rx.prescribedBy.regNo})` : ""}
                        </p>
                      )}
                      {rx.diagnosis && (
                        <p className="mt-0.5 text-[12px] text-zinc-600 dark:text-zinc-300">
                          Diagnosis: {rx.diagnosis}
                        </p>
                      )}
                    </div>
                    <span className="app-mono text-[11.5px] text-zinc-500 dark:text-zinc-400">
                      {rx.date || (rx.createdAt ? new Date(rx.createdAt).toLocaleDateString() : "")}
                    </span>
                  </div>

                  {rx.medicines?.length > 0 && (
                    <ul className="mt-2.5 divide-y divide-black/[0.06] rounded-xl border border-black/[0.06] bg-white/70 px-3 dark:divide-white/[0.07] dark:border-white/[0.07] dark:bg-white/[0.03]">
                      {rx.medicines.map((m, mi) => (
                        <li
                          key={m.id || mi}
                          className="flex flex-wrap items-center justify-between gap-2 py-2 text-[12.5px]"
                        >
                          <span className="font-semibold text-zinc-950 dark:text-white">
                            {m.name}
                            {m.dose && (
                              <span className="app-mono ml-1.5 font-normal text-zinc-500 dark:text-zinc-400">
                                {m.dose}
                              </span>
                            )}
                          </span>
                          <span className="text-[11.5px] text-zinc-500 dark:text-zinc-400">
                            {[m.when, m.meal, m.duration, m.times?.join(", ") || m.time]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {rx.notes && (
                    <p className="mt-2 text-[12px] text-zinc-600 dark:text-zinc-400">
                      Notes: {rx.notes}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* MEDICAL HISTORY, VACCINATIONS & FAMILY HISTORY */}
        {(u.medHistory?.length > 0 || u.vaccinations?.length > 0 || u.familyHistory) && (
          <section className="app-panel p-5">
            <h2 className="flex items-center gap-2 font-landing-headline text-[15.5px] font-semibold text-zinc-950 dark:text-white">
              <ClipboardList className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <span>Medical History &amp; Previous Records</span>
            </h2>

            {u.familyHistory && (
              <div className="app-inset mt-3 p-3.5 text-[12.5px]">
                <p className="font-semibold text-zinc-700 dark:text-zinc-300">
                  Family Medical History
                </p>
                <p className="mt-1 text-zinc-600 dark:text-zinc-400">{u.familyHistory}</p>
              </div>
            )}

            {u.medHistory?.length > 0 && (
              <ul className="mt-3 space-y-2.5">
                {u.medHistory.map((h, i) => (
                  <li key={h.id || i} className="app-inset p-3.5 text-[13px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-zinc-950 dark:text-white">
                        {h.problems || "Clinical Visit"}
                      </span>
                      <span className="app-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                        {h.date}
                      </span>
                    </div>
                    {h.solutions && (
                      <p className="mt-1 text-[12.5px] text-zinc-600 dark:text-zinc-300">
                        {h.solutions}
                      </p>
                    )}
                    {h.doctor && (
                      <p className="mt-0.5 text-[11.5px] text-blue-600 dark:text-blue-400">
                        Clinician: {h.doctor}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {u.vaccinations?.length > 0 && (
              <div className="mt-3 border-t border-black/[0.06] pt-3 dark:border-white/[0.07]">
                <p className="flex items-center gap-1.5 text-[12px] font-semibold text-zinc-600 dark:text-zinc-300">
                  <Syringe className="h-3.5 w-3.5 text-amber-600" />
                  <span>Vaccinations</span>
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {u.vaccinations.map((v, i) => (
                    <StatusBadge key={i} tone="neutral">
                      {v.name}
                      {v.date ? ` (${v.date})` : ""}
                    </StatusBadge>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* MEDICAL DOCUMENTS */}
        {u.medicalDocuments?.length > 0 && (
          <section className="app-panel p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-landing-headline text-[15.5px] font-semibold text-zinc-950 dark:text-white">
                <FileText className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Medical Documents</span>
              </h2>
              <StatusBadge tone="emerald" mono>
                {u.medicalDocuments.length} files
              </StatusBadge>
            </div>
            <ul className="mt-3 space-y-2.5">
              {u.medicalDocuments.map((doc) => (
                <li
                  key={doc.id}
                  className="app-inset flex flex-wrap items-center justify-between gap-3 p-3.5 text-[13px]"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-zinc-950 dark:text-white">
                        {doc.title}
                      </span>
                      <StatusBadge tone="neutral">{doc.category}</StatusBadge>
                    </div>
                    <p className="mt-0.5 text-[12px] text-zinc-500 dark:text-zinc-400">
                      {[doc.date, doc.provider].filter(Boolean).join(" · ")}
                    </p>
                    {doc.summary && (
                      <p className="mt-1 text-[12px] text-zinc-600 dark:text-zinc-300">
                        {doc.summary}
                      </p>
                    )}
                  </div>
                  {doc.hasFile && (
                    <a
                      href={`/api/users/card/${encodeURIComponent(id)}/documents/${encodeURIComponent(doc.id)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="app-btn-secondary px-3 py-1.5 text-[12px]"
                    >
                      <span>Open File</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="flex items-center justify-center gap-1.5 pt-1 text-center text-[11.5px] text-slate-500 dark:text-slate-400">
          <HeartPulse className="h-3.5 w-3.5 text-rose-500" />
          <span>
            Authorized Digital Medical Identity via HealthORE. In an emergency, call 999.
          </span>
        </p>
      </div>
    </PublicCardShell>
  );
}
