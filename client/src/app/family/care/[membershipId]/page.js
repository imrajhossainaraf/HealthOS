"use client";

import Link from "next/link";
import { Suspense, use, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CalendarCheck,
  Check,
  ClipboardList,
  ExternalLink,
  FileText,
  IdCard,
  Link2,
  MapPin,
  Phone,
  Pill,
  ShieldAlert,
  Stethoscope,
  Syringe,
  UserCheck,
  UsersRound,
  Video,
} from "lucide-react";
import { careCircleApi, getToken } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/lib/toast";
import HealthCard from "@/components/HealthCard";
import {
  EmptyState,
  MetricTile,
  PageHeader,
  PanelHeader,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";

const TABS = [
  { id: "overview", label: "Overview & ID", Icon: IdCard },
  { id: "medications", label: "Medications & Doses", Icon: Pill },
  { id: "prescriptions", label: "Prescriptions", Icon: ClipboardList },
  { id: "vitals", label: "Vitals", Icon: Activity },
  { id: "documents", label: "Documents & History", Icon: FileText },
  { id: "appointments", label: "Appointments", Icon: CalendarCheck },
];

const VITAL_LABELS = {
  bp: "Blood Pressure",
  sugar: "Blood Sugar",
  spo2: "Oxygen (SpO2)",
  temp: "Temperature",
  hr: "Heart Rate",
  weight: "Weight",
};

const APPT_TONE = {
  pending: "amber",
  confirmed: "blue",
  completed: "emerald",
  cancelled: "neutral",
};

function localDateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatVitalReading(v) {
  if (!v) return "—";
  if (v.type === "bp") return `${v.systolic}/${v.diastolic} ${v.unit || "mmHg"}`;
  return `${v.value} ${v.unit || ""}`.trim();
}

export default function LinkedCareMemberPage({ params }) {
  const resolved = use(params);
  const membershipId = decodeURIComponent(resolved?.membershipId || "");
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1280px] space-y-5 px-4 py-7 sm:px-6">
          <div className="h-14 w-72 animate-pulse rounded-2xl bg-slate-950/[0.06] dark:bg-white/[0.06]" />
          <div className="app-panel h-72 animate-pulse" />
        </div>
      }
    >
      <LinkedCareWorkspace key={membershipId} membershipId={membershipId} />
    </Suspense>
  );
}

function LinkedCareWorkspace({ membershipId }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { push } = useToast();

  const initialTab = searchParams.get("tab");
  const validTab = TABS.some((t) => t.id === initialTab) ? initialTab : "overview";
  const [tab, setTab] = useState(validTab);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [openingDocId, setOpeningDocId] = useState(null);

  const todayKey = localDateKey();

  useEffect(() => {
    let cancelled = false;
    if (!user?.id || !membershipId) {
      queueMicrotask(() => {
        if (!cancelled) setLoading(false);
      });
      return () => {
        cancelled = true;
      };
    }

    careCircleApi
      .getMember(membershipId, todayKey)
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setError("");
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err?.message || "Could not load linked family member details.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id, membershipId, todayKey]);

  const changeTab = (nextTab) => {
    setTab(nextTab);
    router.replace(
      `/family/care/${encodeURIComponent(membershipId)}?tab=${nextTab}`,
      { scroll: false }
    );
  };

  const todayMeds = useMemo(() => {
    const rxs = Array.isArray(data?.prescriptions) ? data.prescriptions : [];
    const list = [];
    for (const rx of rxs) {
      for (const m of rx.medicines || []) {
        const key = `${rx.id || rx.title || "rx"}:${m.id || m.name}:${m.when || ""}`;
        list.push({
          key,
          name: m.name,
          dose: m.dose || "",
          when: m.when || "",
          meal: m.meal || "",
          duration: m.duration || "",
          times: Array.isArray(m.times) && m.times.length > 0 ? m.times : m.time ? [m.time] : [],
          rxTitle: rx.title || "Prescription",
        });
      }
    }
    return list;
  }, [data]);

  const doseMap = useMemo(() => {
    const map = {};
    for (const d of data?.doses || []) {
      map[d.medicineKey] = Boolean(d.taken);
    }
    return map;
  }, [data]);

  const latestByType = useMemo(() => {
    const map = {};
    for (const v of data?.vitals || []) {
      if (!map[v.type]) map[v.type] = v;
    }
    return map;
  }, [data]);

  const openDocumentFile = async (doc) => {
    setOpeningDocId(doc.id);
    try {
      const token = getToken();
      const headers = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(
        `/api/care-circle/members/${encodeURIComponent(membershipId)}/documents/${encodeURIComponent(doc.id)}`,
        { headers, credentials: "include" }
      );
      if (!res.ok) throw new Error("Unable to open document attachment");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      push({
        variant: "emergency",
        title: "Open failed",
        body: err?.message || "Could not load attached file.",
      });
    } finally {
      setOpeningDocId(null);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1280px] space-y-5 px-4 py-7 sm:px-6">
        <div className="h-14 w-72 animate-pulse rounded-2xl bg-slate-950/[0.06] dark:bg-white/[0.06]" />
        <div className="app-panel h-72 animate-pulse" />
      </div>
    );
  }

  if (error || !data?.profile) {
    return (
      <div className="mx-auto max-w-[1280px] px-4 py-10 sm:px-6">
        <EmptyState
          icon={ShieldAlert}
          iconTone="rose"
          title="Linked Care Circle member not available"
          description={
            error ||
            "This Care Circle link may have been removed or is no longer accessible."
          }
          action={
            <Link href="/family" className="app-btn-primary px-5 py-2.5 text-[13px]">
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Family</span>
            </Link>
          }
        />
      </div>
    );
  }

  const p = data.profile;
  const m = data.membership || {};
  const vitals = data.vitals || [];
  const prescriptions = data.prescriptions || [];
  const docs = data.documents || [];
  const history = data.medHistory || [];
  const appointments = data.appointments || [];

  const takenCount = todayMeds.filter((item) => doseMap[item.key]).length;
  const adherencePct = todayMeds.length
    ? Math.round((takenCount / todayMeds.length) * 100)
    : 0;
  const latestBp = latestByType.bp;
  const checkIn = p.lastCheckIn;

  return (
    <div className="mx-auto max-w-[1280px] px-3.5 py-5 sm:px-6 sm:py-7">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link href="/family" className="app-btn-secondary px-3.5 py-1.5 text-[12px]">
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Family Care Circle</span>
        </Link>

        <StatusBadge tone="purple">
          <Link2 className="h-3 w-3" /> Read-Only Linked Account View
        </StatusBadge>
      </div>

      <PageHeader
        title={p.name || "Family Member"}
        meta={
          <div className="flex flex-wrap items-center gap-1.5">
            {p.photoDataUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={p.photoDataUrl}
                alt={p.name}
                className="h-9 w-9 rounded-full border border-black/10 object-cover dark:border-white/15"
              />
            )}
            <StatusBadge tone="purple">
              <span className="capitalize">{m.relation || "Care Circle"}</span>
            </StatusBadge>
            {p.bloodGroup && (
              <StatusBadge tone="rose" mono>
                {p.bloodGroup}
              </StatusBadge>
            )}
            {p.age !== null && (
              <StatusBadge tone="neutral" mono>
                {p.age} yrs
              </StatusBadge>
            )}
            {p.bmi && (
              <StatusBadge tone="neutral" mono>
                BMI {p.bmi.value}
              </StatusBadge>
            )}
            {checkIn?.at && (
              <StatusBadge
                tone={checkIn.status === "need_help" ? "rose" : "emerald"}
                dot
              >
                {checkIn.status === "need_help" ? "Needs Help" : "Checked in OK"} ·{" "}
                {new Date(checkIn.at).toLocaleString()}
              </StatusBadge>
            )}
          </div>
        }
        description="Synced read-only medical view from their connected HealthORE account (NID & street address stay hidden inside their vault)."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {p.phone && (
              <a
                href={`tel:${p.phone.replace(/\s/g, "")}`}
                className="app-btn-secondary px-3.5 py-2 text-[12.5px]"
              >
                <Phone className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                <span>Call {p.phone}</span>
              </a>
            )}
            {p.publicCardToken && (
              <Link
                href={`/u/${encodeURIComponent(p.publicCardToken)}`}
                className="app-btn-primary px-4 py-2 text-[12.5px]"
              >
                <IdCard className="h-3.5 w-3.5" />
                <span>Live Emergency Card</span>
              </Link>
            )}
          </div>
        }
      />

      {/* Quick KPI Strip */}
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile
          icon={Pill}
          tone="blue"
          label="Doses Taken Today"
          value={`${takenCount}/${todayMeds.length}`}
          progress={todayMeds.length ? adherencePct : 0}
          badge={todayMeds.length ? `${adherencePct}%` : "No Rx"}
        />
        <MetricTile
          icon={Activity}
          tone={latestBp?.risk === "high" ? "rose" : "indigo"}
          label="Latest Blood Pressure"
          value={latestBp ? `${latestBp.systolic}/${latestBp.diastolic}` : "—"}
          unit={latestBp ? "mmHg" : ""}
          badge={latestBp?.risk || "Not logged"}
          badgeTone={latestBp?.risk === "high" ? "rose" : "neutral"}
        />
        <MetricTile
          icon={FileText}
          tone="purple"
          label="Vault Documents"
          value={String(docs.length)}
          badge={`${prescriptions.length} Rx`}
        />
        <MetricTile
          icon={CalendarCheck}
          tone="emerald"
          label="Appointments"
          value={String(appointments.filter((a) => a.status !== "cancelled").length)}
          badge="Upcoming & past"
        />
      </div>

      {/* Member Section Tabs */}
      <div className="mt-5 flex flex-wrap gap-1.5 border-b border-black/[0.07] pb-3 dark:border-white/[0.08]">
        {TABS.map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => changeTab(id)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-2 text-[12.5px] font-medium transition-colors ${
                active
                  ? "border-blue-500/35 bg-blue-500/[0.1] text-blue-700 dark:border-violet-400/40 dark:bg-violet-500/[0.18] dark:text-white"
                  : "border-black/[0.08] bg-white/80 text-zinc-600 hover:text-zinc-950 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:text-white"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-6">
        {tab === "overview" && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              {p.criticalWarnings?.length > 0 && (
                <div className="rounded-2xl border border-amber-500/35 bg-amber-500/[0.1] p-4">
                  <p className="flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="h-4 w-4" />
                    <span>Critical Medical Warnings</span>
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13.5px] font-semibold text-amber-950 dark:text-amber-100">
                    {p.criticalWarnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              <section className="app-panel p-5">
                <PanelHeader
                  icon={IdCard}
                  iconTone="blue"
                  title="Clinical Profile"
                  subtitle={
                    [p.gender, p.area ? `Area: ${p.area}` : null].filter(Boolean).join(" · ") ||
                    "Shared from their connected HealthORE account"
                  }
                />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="app-tile border-rose-500/20 p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-rose-600 dark:text-rose-400">
                      Allergies
                    </p>
                    <p className="mt-1 text-[13.5px] font-semibold text-zinc-950 dark:text-white">
                      {p.allergies?.length ? p.allergies.join(", ") : "None recorded"}
                    </p>
                  </div>
                  <div className="app-tile p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                      Chronic Conditions
                    </p>
                    <p className="mt-1 text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                      {p.conditions?.length ? p.conditions.join(", ") : "None recorded"}
                    </p>
                  </div>
                  <div className="app-tile p-3.5 sm:col-span-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                      Baseline Regular Medications
                    </p>
                    <p className="mt-1 text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                      {p.medications?.length ? p.medications.join(", ") : "None recorded"}
                    </p>
                  </div>
                </div>

                {p.area && (
                  <p className="mt-3 flex items-center gap-1.5 text-[12.5px] text-zinc-500 dark:text-zinc-400">
                    <MapPin className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                    <span>{p.area}</span>
                  </p>
                )}

                {p.emergencyNotes && (
                  <div className="app-inset mt-3 p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                      Emergency Care Notes
                    </p>
                    <p className="mt-1 text-[13px] text-zinc-900 dark:text-zinc-100">
                      {p.emergencyNotes}
                    </p>
                  </div>
                )}

                {p.familyHistory && (
                  <div className="app-inset mt-3 p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                      Family Medical History
                    </p>
                    <p className="mt-1 text-[13px] text-zinc-700 dark:text-zinc-300">
                      {p.familyHistory}
                    </p>
                  </div>
                )}

                {p.vaccinations?.length > 0 && (
                  <div className="mt-3 border-t border-black/[0.06] pt-3 dark:border-white/[0.07]">
                    <p className="flex items-center gap-1.5 text-[12px] font-semibold text-zinc-600 dark:text-zinc-300">
                      <Syringe className="h-3.5 w-3.5 text-amber-600" />
                      <span>Vaccinations</span>
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {p.vaccinations.map((v, i) => (
                        <StatusBadge key={i} tone="neutral">
                          {v.name}
                          {v.date ? ` (${v.date})` : ""}
                        </StatusBadge>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              <section className="app-panel p-5">
                <PanelHeader
                  icon={Phone}
                  iconTone="teal"
                  title="Guardian & Emergency Contacts (ICE)"
                />
                <div className="space-y-2 text-[13px]">
                  {p.guardian && (p.guardian.name || p.guardian.phone) && (
                    <div className="app-inset flex items-center justify-between gap-2 px-3.5 py-2.5">
                      <span className="font-medium text-zinc-950 dark:text-white">
                        {p.guardian.name || "Guardian"}{" "}
                        <span className="text-[12px] text-violet-600 dark:text-violet-400">
                          (Guardian)
                        </span>
                      </span>
                      {p.guardian.phone && (
                        <a
                          href={`tel:${p.guardian.phone.replace(/\s/g, "")}`}
                          className="app-mono font-semibold text-blue-600 hover:underline dark:text-blue-400"
                        >
                          {p.guardian.phone}
                        </a>
                      )}
                    </div>
                  )}
                  {(!p.contacts || p.contacts.length === 0) && !p.guardian ? (
                    <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
                      No emergency contacts added on this account yet.
                    </p>
                  ) : (
                    (p.contacts || []).map((c, i) => (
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
                            className="app-mono font-semibold text-blue-600 hover:underline dark:text-blue-400"
                          >
                            {c.phone}
                          </a>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>

            <div className="lg:sticky lg:top-24 lg:col-span-5 lg:self-start">
              <HealthCard
                profile={p}
                contacts={p.contacts || []}
                publicCardToken={p.publicCardToken || null}
                cardPrivacy={p.cardPrivacy || null}
                latestVitals={vitals}
                memberRelation={m.relation || ""}
                emergencyNotes={p.emergencyNotes || ""}
              />
            </div>
          </div>
        )}

        {tab === "medications" && (
          <section className="app-panel p-5">
            <PanelHeader
              icon={Pill}
              iconTone="blue"
              title="Today's Medication Schedule"
              subtitle={`Read-only daily adherence for ${p.name} (${todayKey})`}
              action={
                <StatusBadge tone={adherencePct === 100 ? "emerald" : "blue"} mono>
                  {takenCount}/{todayMeds.length} taken
                </StatusBadge>
              }
            />
            {todayMeds.length === 0 ? (
              <EmptyState
                icon={Pill}
                iconTone="blue"
                title="No scheduled medications yet"
                description={`${p.name} has no prescription medicines scheduled.`}
              />
            ) : (
              <ul className="space-y-2.5">
                {todayMeds.map((med) => {
                  const taken = Boolean(doseMap[med.key]);
                  return (
                    <li
                      key={med.key}
                      className="app-inset flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-zinc-950 dark:text-white">
                          {med.name}{" "}
                          {med.dose && (
                            <span className="app-mono text-[12px] font-normal text-zinc-500">
                              {med.dose}
                            </span>
                          )}
                        </p>
                        <p className="text-[12px] text-zinc-500 dark:text-zinc-400">
                          {[med.when, med.meal, med.duration, med.times.join(", ")]
                            .filter(Boolean)
                            .join(" · ") || med.rxTitle}
                        </p>
                      </div>
                      <StatusBadge tone={taken ? "emerald" : "neutral"}>
                        {taken && <Check className="h-3 w-3" />}
                        {taken ? "Taken today" : "Pending"}
                      </StatusBadge>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {tab === "prescriptions" && (
          <section className="app-panel p-5">
            <PanelHeader
              icon={ClipboardList}
              iconTone="purple"
              title="Prescriptions"
              action={
                <StatusBadge tone="purple" mono>
                  {prescriptions.length} on file
                </StatusBadge>
              }
            />
            {prescriptions.length === 0 ? (
              <EmptyState
                icon={ClipboardList}
                iconTone="purple"
                title="No prescriptions on file"
                description={`${p.name} hasn't uploaded or received any prescriptions yet.`}
              />
            ) : (
              <div className="space-y-3">
                {prescriptions.map((rx, idx) => (
                  <div key={rx.id || idx} className="app-inset p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-zinc-950 dark:text-white">
                            {rx.title}
                          </p>
                          {rx.source === "doctor_portal" && (
                            <StatusBadge tone="blue">
                              <UserCheck className="h-3 w-3" /> Doctor Written
                            </StatusBadge>
                          )}
                        </div>
                        {rx.prescribedBy?.name && (
                          <p className="mt-0.5 text-[12px] text-blue-700 dark:text-blue-300">
                            Dr. {rx.prescribedBy.name}
                            {rx.prescribedBy.specialty
                              ? ` · ${rx.prescribedBy.specialty}`
                              : ""}
                          </p>
                        )}
                        {rx.diagnosis && (
                          <p className="mt-0.5 text-[12px] text-zinc-600 dark:text-zinc-300">
                            Diagnosis: {rx.diagnosis}
                          </p>
                        )}
                      </div>
                      <span className="app-mono text-[11.5px] text-zinc-500">
                        {rx.date ||
                          (rx.createdAt
                            ? new Date(rx.createdAt).toLocaleDateString()
                            : "")}
                      </span>
                    </div>

                    {rx.medicines?.length > 0 && (
                      <ul className="mt-2.5 divide-y divide-black/[0.06] rounded-xl border border-black/[0.06] bg-white/70 px-3 dark:divide-white/[0.07] dark:border-white/[0.07] dark:bg-white/[0.03]">
                        {rx.medicines.map((med, mi) => (
                          <li
                            key={med.id || mi}
                            className="flex flex-wrap items-center justify-between gap-2 py-2 text-[12.5px]"
                          >
                            <span className="font-semibold text-zinc-950 dark:text-white">
                              {med.name}{" "}
                              {med.dose && (
                                <span className="app-mono font-normal text-zinc-500">
                                  {med.dose}
                                </span>
                              )}
                            </span>
                            <span className="text-[11.5px] text-zinc-500">
                              {[med.when, med.meal, med.duration, med.times?.join(", ") || med.time]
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
        )}

        {tab === "vitals" && (
          <section className="app-panel p-5">
            <PanelHeader
              icon={Activity}
              iconTone="blue"
              title="Vital Readings"
              action={
                <StatusBadge tone="blue" mono>
                  {vitals.length} logged
                </StatusBadge>
              }
            />
            {vitals.length === 0 ? (
              <EmptyState
                icon={Activity}
                iconTone="blue"
                title="No vital readings logged"
                description={`${p.name} hasn't logged any blood pressure, sugar, or SpO2 readings yet.`}
              />
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {Object.values(latestByType).map((v) => (
                    <div key={v.type} className="app-inset p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                          {VITAL_LABELS[v.type] || v.type}
                        </span>
                        <StatusBadge
                          tone={
                            v.risk === "high"
                              ? "rose"
                              : v.risk === "elevated"
                              ? "amber"
                              : "emerald"
                          }
                        >
                          {v.risk || "normal"}
                        </StatusBadge>
                      </div>
                      <p className="app-mono mt-1.5 text-[17px] font-bold text-zinc-950 dark:text-white">
                        {formatVitalReading(v)}
                      </p>
                      <p className="app-mono mt-0.5 text-[11px] text-zinc-500">
                        {v.recordedAt ? new Date(v.recordedAt).toLocaleString() : ""}
                      </p>
                    </div>
                  ))}
                </div>

                <ul className="divide-y divide-black/[0.06] rounded-2xl border border-black/[0.07] dark:divide-white/[0.07] dark:border-white/[0.08]">
                  {vitals.slice(0, 20).map((v) => (
                    <li
                      key={v.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[13px]"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-medium text-zinc-950 dark:text-white">
                          {VITAL_LABELS[v.type] || v.type}
                        </span>
                        <span className="app-mono font-semibold text-blue-600 dark:text-blue-400">
                          {formatVitalReading(v)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge
                          tone={
                            v.risk === "high"
                              ? "rose"
                              : v.risk === "elevated"
                              ? "amber"
                              : "emerald"
                          }
                        >
                          {v.risk || "normal"}
                        </StatusBadge>
                        <span className="app-mono text-[11px] text-zinc-500">
                          {v.recordedAt ? new Date(v.recordedAt).toLocaleString() : ""}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {tab === "documents" && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <section className="app-panel p-5">
              <PanelHeader
                icon={FileText}
                iconTone="blue"
                title="Medical Documents"
                action={
                  <StatusBadge tone="blue" mono>
                    {docs.length}
                  </StatusBadge>
                }
              />
              {docs.length === 0 ? (
                <EmptyState
                  icon={FileText}
                  iconTone="blue"
                  title="No medical documents"
                  description="Lab reports, imaging, and discharge summaries appear here."
                />
              ) : (
                <ul className="space-y-2.5">
                  {docs.map((doc) => (
                    <li
                      key={doc.id}
                      className="app-inset flex flex-wrap items-center justify-between gap-3 p-3.5 text-[13px]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-zinc-950 dark:text-white">
                            {doc.title}
                          </span>
                          <StatusBadge tone="neutral">{doc.category}</StatusBadge>
                        </div>
                        <p className="mt-0.5 text-[12px] text-zinc-500">
                          {[doc.date, doc.provider].filter(Boolean).join(" · ")}
                        </p>
                        {doc.summary && (
                          <p className="mt-1 text-[12px] text-zinc-600 dark:text-zinc-300">
                            {doc.summary}
                          </p>
                        )}
                      </div>
                      {doc.hasFile && (
                        <button
                          type="button"
                          disabled={openingDocId === doc.id}
                          onClick={() => openDocumentFile(doc)}
                          className="app-btn-secondary px-3 py-1.5 text-[12px]"
                        >
                          <span>{openingDocId === doc.id ? "Opening…" : "Open File"}</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="app-panel p-5">
              <PanelHeader
                icon={ClipboardList}
                iconTone="purple"
                title="Visit History Timeline"
                action={
                  <StatusBadge tone="purple" mono>
                    {history.length}
                  </StatusBadge>
                }
              />
              {history.length === 0 ? (
                <EmptyState
                  icon={ClipboardList}
                  iconTone="purple"
                  title="No visit history yet"
                  description="Logged consultations and diagnoses appear here."
                />
              ) : (
                <ul className="space-y-2.5">
                  {history.map((h, i) => (
                    <li key={h.id || i} className="app-inset p-3.5 text-[13px]">
                      <div className="flex items-center justify-between gap-2">
                        <StatusBadge tone="blue" mono>
                          {h.date || "Visit"}
                        </StatusBadge>
                        {h.doctor && (
                          <span className="text-[11.5px] text-blue-600 dark:text-blue-400">
                            {h.doctor}
                          </span>
                        )}
                      </div>
                      {h.problems && (
                        <p className="mt-2">
                          <strong>Problem:</strong> {h.problems}
                        </p>
                      )}
                      {h.solutions && (
                        <p className="mt-1">
                          <strong>Solution:</strong> {h.solutions}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}

        {tab === "appointments" && (
          <section className="app-panel p-5">
            <PanelHeader
              icon={CalendarCheck}
              iconTone="blue"
              title={`Appointments for ${p.name}`}
              action={
                <StatusBadge tone="blue" mono>
                  {appointments.length}
                </StatusBadge>
              }
            />
            {appointments.length === 0 ? (
              <EmptyState
                icon={CalendarCheck}
                iconTone="blue"
                title="No booked appointments"
                description={`${p.name} has no doctor consultations booked yet.`}
              />
            ) : (
              <ul className="space-y-3">
                {appointments.map((a) => (
                  <li
                    key={a.id}
                    className="app-inset flex flex-wrap items-start justify-between gap-3 p-4"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      {a.doctorPhotoDataUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={a.doctorPhotoDataUrl}
                          alt={a.doctorName}
                          className="mt-0.5 h-10 w-10 shrink-0 rounded-xl border border-black/10 object-cover dark:border-white/15"
                        />
                      ) : (
                        <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-blue-500/20 bg-blue-500/[0.08] text-blue-600 dark:text-blue-400">
                          <Stethoscope className="h-4 w-4" />
                        </span>
                      )}
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-landing-headline text-[15px] font-semibold text-zinc-950 dark:text-white">
                            {a.doctorName}
                          </p>
                          <StatusBadge tone="purple">{a.doctorSpecialty}</StatusBadge>
                          <StatusBadge tone={APPT_TONE[a.status] || "neutral"}>
                            {a.status}
                          </StatusBadge>
                        </div>
                        <p className="app-mono text-[12px] text-zinc-600 dark:text-zinc-300">
                          {a.dateKey} · {a.startTime} (
                          {a.mode === "online" ? "Online" : "In-Person"})
                          {a.feeBdt > 0 ? ` · ৳${a.feeBdt}` : ""}
                        </p>
                        {a.chamberName && (
                          <p className="text-[12px] text-zinc-500">
                            {a.chamberName} {a.area ? `· ${a.area}` : ""}
                          </p>
                        )}
                        {a.reason && (
                          <p className="text-[12.5px] text-zinc-600 dark:text-zinc-300">
                            Reason: {a.reason}
                          </p>
                        )}
                        {a.doctorNotes && (
                          <p className="rounded-xl bg-blue-500/[0.08] px-3 py-1.5 text-[12px] text-blue-700 dark:text-blue-300">
                            <strong>Doctor Note:</strong> {a.doctorNotes}
                          </p>
                        )}
                      </div>
                    </div>

                    {a.meetingLink && a.status === "confirmed" && (
                      <a
                        href={a.meetingLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="app-btn-blue px-3.5 py-1.5 text-[12px]"
                      >
                        <Video className="h-3.5 w-3.5" />
                        <span>Join Call</span>
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
