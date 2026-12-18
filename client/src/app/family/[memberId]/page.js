"use client";

import Link from "next/link";
import { Suspense, use, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Bell,
  CalendarCheck,
  Camera,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  ExternalLink,
  FileText,
  HeartPulse,
  IdCard,
  Mail,
  Pill,
  Plus,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Trash2,
  Upload,
  User,
  UserCheck,
  UsersRound,
  Video,
  X,
} from "lucide-react";
import { KEYS, calcBMI, readStorage, useLocalState, writeStorage } from "@/lib/storage";
import { matchesMember, normalizeMemberId } from "@/lib/memberScope";
import { compressProfilePhotoFile } from "@/lib/photoUpload";
import { useAuth } from "@/lib/auth";
import { useActiveMember } from "@/lib/activeMember";
import { useToast } from "@/lib/toast";
import {
  aiApi,
  appointmentApi,
  medicalDocApi,
  prescriptionApi,
  summaryApi,
  userApi,
  vitalsApi,
} from "@/lib/api";
import HealthCard from "@/components/HealthCard";
import {
  EmptyState,
  FormField,
  MetricTile,
  PageHeader,
  PanelHeader,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";

const TABS = [
  { id: "overview", label: "Overview & ID", Icon: IdCard },
  { id: "medications", label: "Medications", Icon: Pill },
  { id: "prescriptions", label: "Prescriptions", Icon: ClipboardList },
  { id: "vitals", label: "Vitals", Icon: Activity },
  { id: "documents", label: "Documents & History", Icon: FileText },
  { id: "appointments", label: "Appointments", Icon: CalendarCheck },
];

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const RELATIONS = ["Parent", "Child", "Spouse", "Sibling", "Other"];
const RISKS = ["Low", "Medium", "High"];
const WHEN = ["Morning", "Noon", "Afternoon", "Evening", "Night", "Bedtime"];
const MEAL = ["Before meal", "After meal", "With meal", "Empty stomach"];
const DOC_CATEGORIES = [
  "Lab Report",
  "Imaging",
  "Discharge Summary",
  "Vaccination",
  "Clinical Note",
  "Other",
];
const VITAL_META = {
  bp: { label: "Blood Pressure", unit: "mmHg", placeholder: "120 / 80" },
  sugar: { label: "Blood Sugar", unit: "mmol/L", placeholder: "6.4" },
  spo2: { label: "Oxygen (SpO2)", unit: "%", placeholder: "98" },
  temp: { label: "Temperature", unit: "°F", placeholder: "98.6" },
  hr: { label: "Heart Rate", unit: "bpm", placeholder: "76" },
  weight: { label: "Weight", unit: "kg", placeholder: "68" },
};

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const todayStr = () => new Date().toISOString().slice(0, 10);

function localDateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function toList(val) {
  if (Array.isArray(val)) return val.map((s) => String(s || "").trim()).filter(Boolean);
  return String(val || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function toCommaStr(val) {
  if (Array.isArray(val)) return val.join(", ");
  return String(val || "");
}

function calcAge(dob) {
  if (!dob) return null;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age -= 1;
  return age >= 0 ? age : null;
}

export default function FamilyMemberPage({ params }) {
  const resolvedParams = use(params);
  const rawMemberId = decodeURIComponent(resolvedParams?.memberId || "self");
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1280px] space-y-5 px-4 py-7 sm:px-6">
          <div className="h-14 w-72 animate-pulse rounded-2xl bg-slate-950/[0.06] dark:bg-white/[0.06]" />
          <div className="app-panel h-72 animate-pulse" />
        </div>
      }
    >
      <MemberWorkspace key={rawMemberId} rawMemberId={rawMemberId} />
    </Suspense>
  );
}

function MemberWorkspace({ rawMemberId }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { push } = useToast();
  const { members, setActiveMemberId } = useActiveMember();

  const [profile, setProfile, hp] = useLocalState(KEYS.profile, {});
  const [family, setFamily, hf] = useLocalState(KEYS.family, []);
  const [contacts] = useLocalState(KEYS.emergencyContacts, []);
  const [prescriptions, setPrescriptions] = useLocalState(KEYS.prescriptions, []);
  const [history, setHistory] = useLocalState(KEYS.medHistory, []);

  const memberId = normalizeMemberId(rawMemberId);
  const isSelf = memberId === "self";

  const initialTab = searchParams.get("tab");
  const validTab = TABS.some((t) => t.id === initialTab) ? initialTab : "overview";
  const [tab, setTab] = useState(validTab);

  // Sync topbar care context when visiting a member's dedicated page
  useEffect(() => {
    if (memberId) setActiveMemberId(memberId);
  }, [memberId, setActiveMemberId]);

  const familyRecord = useMemo(
    () => (isSelf ? null : (Array.isArray(family) ? family : []).find((m) => m.id === memberId)),
    [isSelf, family, memberId]
  );

  const memberData = useMemo(() => {
    if (isSelf) {
      return {
        id: "self",
        isSelf: true,
        name: profile?.name || user?.name || "Myself",
        relation: "Primary Account",
        email: profile?.email || user?.email || "",
        phone: profile?.phone || user?.phone || "",
        dob: profile?.dob || "",
        gender: profile?.gender || "",
        bloodGroup: profile?.bloodGroup || "",
        heightCm: profile?.heightCm || "",
        weightKg: profile?.weightKg || "",
        allergies: toList(profile?.allergies),
        conditions: toList(profile?.conditions),
        medications: toList(profile?.medications),
        vaccinations: toList(profile?.vaccinations),
        criticalWarnings: toList(profile?.criticalWarnings),
        risk: profile?.risk || "Low",
        alert: profile?.alert || "",
        emergencyNotes: profile?.emergencyNotes || "",
        photoDataUrl: profile?.photoDataUrl || "",
      };
    }
    if (!familyRecord) return null;
    return {
      ...familyRecord,
      id: familyRecord.id,
      isSelf: false,
      name: familyRecord.name || "Family Member",
      relation: familyRecord.relation || "Family",
      allergies: toList(familyRecord.allergies),
      conditions: toList(familyRecord.conditions),
      medications: toList(familyRecord.medications),
      vaccinations: toList(familyRecord.vaccinations),
      criticalWarnings: toList(familyRecord.criticalWarnings),
      risk: familyRecord.risk || "Low",
    };
  }, [isSelf, profile, user, familyRecord]);

  const memberPrescriptions = useMemo(
    () => (Array.isArray(prescriptions) ? prescriptions : []).filter((rx) => matchesMember(rx, memberId)),
    [prescriptions, memberId]
  );
  const memberHistory = useMemo(
    () => (Array.isArray(history) ? history : []).filter((h) => matchesMember(h, memberId)),
    [history, memberId]
  );

  const todayKey = localDateKey();
  const [vitals, setVitals] = useState([]);
  const [doseMap, setDoseMap] = useState({});
  const [docs, setDocs] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [loadingRemote, setLoadingRemote] = useState(true);
  const [summaryUrl, setSummaryUrl] = useState(null);
  const [sharingSummary, setSharingSummary] = useState(false);
  const [cardMeta, setCardMeta] = useState(null);

  const loadRemote = async () => {
    if (!user?.id) {
      setLoadingRemote(false);
      return;
    }
    setLoadingRemote(true);
    const [vRes, dRes, docRes, apptRes] = await Promise.allSettled([
      vitalsApi.list({ limit: 80, memberId }),
      vitalsApi.listDoses(todayKey, memberId),
      medicalDocApi.list({ memberId }),
      appointmentApi.list({ role: "patient", memberId }),
    ]);
    if (vRes.status === "fulfilled") setVitals(vRes.value.vitals || []);
    if (dRes.status === "fulfilled") {
      const next = {};
      for (const d of dRes.value.doses || []) next[d.medicineKey] = d.taken;
      setDoseMap(next);
    }
    if (docRes.status === "fulfilled") setDocs(docRes.value.documents || []);
    if (apptRes.status === "fulfilled") setAppointments(apptRes.value.appointments || []);
    setLoadingRemote(false);
  };

  useEffect(() => {
    let cancelled = false;
    if (!user?.id) {
      queueMicrotask(() => {
        if (!cancelled) setLoadingRemote(false);
      });
      return;
    }
    if (isSelf) {
      queueMicrotask(() => {
        if (cancelled) return;
        const cached = readStorage("healthos:cardMetaCache", null);
        if (cached) setCardMeta(cached);
      });
    }
    Promise.allSettled([
      vitalsApi.list({ limit: 80, memberId }),
      vitalsApi.listDoses(todayKey, memberId),
      medicalDocApi.list({ memberId }),
      appointmentApi.list({ role: "patient", memberId }),
      isSelf ? userApi.cardMeta() : Promise.resolve(null),
    ]).then(([vRes, dRes, docRes, apptRes, mRes]) => {
      if (cancelled) return;
      if (vRes.status === "fulfilled") setVitals(vRes.value.vitals || []);
      if (dRes.status === "fulfilled") {
        const next = {};
        for (const d of dRes.value.doses || []) next[d.medicineKey] = d.taken;
        setDoseMap(next);
      }
      if (docRes.status === "fulfilled") setDocs(docRes.value.documents || []);
      if (apptRes.status === "fulfilled") setAppointments(apptRes.value.appointments || []);
      if (isSelf && mRes.status === "fulfilled" && mRes.value) {
        setCardMeta(mRes.value);
        writeStorage(
          "healthos:cardMetaCache",
          {
            publicCardToken: mRes.value.publicCardToken || null,
            cardPrivacy: mRes.value.cardPrivacy || null,
          },
          { sync: false }
        );
      }
      setLoadingRemote(false);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id, memberId, todayKey, isSelf]);

  const changeTab = (nextTab) => {
    setTab(nextTab);
    router.replace(`/family/${encodeURIComponent(memberId)}?tab=${nextTab}`, { scroll: false });
  };

  const shareSummary = async () => {
    if (!memberData) return;
    setSharingSummary(true);
    try {
      const res = await summaryApi.create({
        memberId,
        memberName: memberData.name,
        profile: {
          ...memberData,
          emergencyContacts: isSelf ? contacts : [],
        },
        prescriptions: memberPrescriptions,
        includeVitals: true,
      });
      const url = `${window.location.origin}/summary/${res.token}`;
      setSummaryUrl(url);
      navigator.clipboard?.writeText(url).catch(() => {});
      push({
        variant: "success",
        title: `24h Summary ready for ${memberData.name}`,
        body: "Read-only doctor summary link copied to clipboard.",
      });
    } catch (err) {
      push({
        variant: "emergency",
        title: "Failed",
        body: err?.message || "Could not create summary.",
      });
    } finally {
      setSharingSummary(false);
    }
  };

  if (!hp || !hf) {
    return (
      <div className="mx-auto max-w-[1280px] space-y-5 px-4 py-7 sm:px-6">
        <div className="h-14 w-64 animate-pulse rounded-2xl bg-slate-950/[0.06] dark:bg-white/[0.06]" />
        <div className="app-panel h-64 animate-pulse" />
      </div>
    );
  }

  if (!memberData) {
    return (
      <div className="mx-auto max-w-[1280px] px-4 py-10 sm:px-6">
        <EmptyState
          icon={UsersRound}
          iconTone="purple"
          title="Family member not found"
          description="This profile may have been removed or belongs to another browser."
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

  const bmi = calcBMI(memberData.heightCm, memberData.weightKg);
  const age = calcAge(memberData.dob);
  const latestBp = vitals.find((v) => v.type === "bp");

  return (
    <div className="mx-auto max-w-[1280px] px-3.5 py-5 sm:px-6 sm:py-7">
      {/* Quick Member Switcher Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Link href="/family" className="app-btn-secondary px-3 py-1.5 text-[12px]">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>All Family</span>
          </Link>
          {members.map((m) => {
            const active = m.id === memberId;
            return (
              <Link
                key={m.id}
                href={`/family/${encodeURIComponent(m.id)}?tab=${tab}`}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors ${
                  active
                    ? "border-blue-500/35 bg-blue-500/[0.1] text-blue-700 dark:border-violet-400/40 dark:bg-violet-500/[0.18] dark:text-white"
                    : "border-black/[0.08] bg-white/80 text-zinc-600 hover:text-zinc-950 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:text-white"
                }`}
              >
                {m.isSelf ? <User className="h-3 w-3" /> : <UsersRound className="h-3 w-3" />}
                <span>{m.name}</span>
                {m.bloodGroup && (
                  <span className="app-mono text-[10.5px] font-semibold text-rose-600 dark:text-rose-400">
                    {m.bloodGroup}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      </div>

      <PageHeader
        title={memberData.name}
        meta={
          <div className="flex flex-wrap items-center gap-1.5">
            {memberData.photoDataUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={memberData.photoDataUrl}
                alt={memberData.name}
                className="h-8 w-8 rounded-full border border-black/10 object-cover dark:border-white/15"
              />
            )}
            <StatusBadge tone={isSelf ? "blue" : "purple"}>{memberData.relation}</StatusBadge>
            {memberData.bloodGroup && (
              <StatusBadge tone="rose" mono>
                {memberData.bloodGroup}
              </StatusBadge>
            )}
            {age !== null && (
              <StatusBadge tone="neutral" mono>
                {age} yrs
              </StatusBadge>
            )}
            {bmi && (
              <StatusBadge tone="neutral" mono>
                BMI {bmi.value}
              </StatusBadge>
            )}
          </div>
        }
        description="Unified clinical record: medications, prescriptions, vitals, medical documents, visit history, and booked appointments."
        actions={
          <>
            <button
              type="button"
              disabled={sharingSummary}
              onClick={shareSummary}
              className="app-btn-secondary px-3.5 py-2 text-[12.5px]"
            >
              <Share2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <span>{sharingSummary ? "Creating…" : "24h Doctor Summary"}</span>
            </button>
            <Link
              href={`/appointments?memberId=${encodeURIComponent(memberId)}`}
              className="app-btn-primary px-4 py-2 text-[12.5px]"
            >
              <Stethoscope className="h-3.5 w-3.5" />
              <span>Book Doctor</span>
            </Link>
          </>
        }
      />

      {summaryUrl && (
        <div className="app-panel mt-4 flex flex-wrap items-center justify-between gap-3 border-blue-500/25 px-4 py-3 text-[12.5px]">
          <div className="min-w-0">
            <span className="font-semibold text-blue-600 dark:text-blue-400">
              24h Summary Link:{" "}
            </span>
            <span className="app-mono break-all text-zinc-900 dark:text-zinc-100">
              {summaryUrl}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(summaryUrl).catch(() => {});
                push({ variant: "success", title: "Link copied" });
              }}
              className="app-btn-secondary px-3 py-1.5 text-[12px]"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Copy</span>
            </button>
            <a
              href={summaryUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="app-btn-blue px-3 py-1.5 text-[12px]"
            >
              <span>Open</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile
          icon={Pill}
          tone="blue"
          label="Prescriptions"
          value={String(memberPrescriptions.length)}
          subtext="Scoped to this member"
        />
        <MetricTile
          icon={HeartPulse}
          tone={latestBp?.risk === "high" ? "rose" : "blue"}
          label="Latest BP"
          value={latestBp ? `${latestBp.systolic}/${latestBp.diastolic}` : "—"}
          unit={latestBp ? "mmHg" : ""}
          subtext={latestBp ? latestBp.risk : "No reading yet"}
        />
        <MetricTile
          icon={FileText}
          tone="purple"
          label="Documents"
          value={String(docs.length)}
          subtext={`${memberHistory.length} visit note${memberHistory.length === 1 ? "" : "s"}`}
        />
        <MetricTile
          icon={CalendarCheck}
          tone="blue"
          label="Appointments"
          value={String(appointments.filter((a) => a.status !== "cancelled").length)}
          subtext="Upcoming & past"
        />
      </div>

      {/* 6-Tab Navigation */}
      <div className="mt-5 overflow-x-auto pb-1">
        <div role="tablist" aria-label="Member clinical sections" className="app-pill-tabs w-max min-w-full sm:w-auto">
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={active}
                data-active={active}
                onClick={() => changeTab(t.id)}
                className="app-pill-tab whitespace-nowrap"
              >
                <t.Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content */}
      <div className="mt-5">
        {tab === "overview" && (
          <OverviewTab
            memberData={memberData}
            isSelf={isSelf}
            contacts={contacts}
            latestVitals={vitals}
            publicCardToken={isSelf ? cardMeta?.publicCardToken || null : null}
            cardPrivacy={isSelf ? cardMeta?.cardPrivacy || null : null}
            push={push}
            onSave={(patch) => {
              if (isSelf) {
                setProfile((p) => ({ ...p, ...patch }));
              } else {
                setFamily((list) =>
                  list.map((m) => (m.id === memberId ? { ...m, ...patch } : m))
                );
              }
              push({ variant: "success", title: `${patch.name || memberData.name} updated` });
            }}
          />
        )}

        {tab === "medications" && (
          <MedicationsTab
            memberId={memberId}
            memberData={memberData}
            prescriptions={memberPrescriptions}
            doseMap={doseMap}
            setDoseMap={setDoseMap}
            todayKey={todayKey}
            push={push}
          />
        )}

        {tab === "prescriptions" && (
          <PrescriptionsTab
            memberId={memberId}
            memberData={memberData}
            prescriptions={memberPrescriptions}
            setPrescriptions={setPrescriptions}
            onAddToHistory={(rx) => {
              const entry = {
                id: uid(),
                memberId,
                memberName: memberData.name,
                date: todayStr(),
                problems: "",
                solutions: rx.title ? `Prescribed: ${rx.title}` : "Prescription",
                prescriptionId: rx.id,
                createdAt: new Date().toISOString(),
              };
              setHistory((h) => [entry, ...h]);
              changeTab("documents");
              push({ variant: "success", title: "Added to visit history" });
            }}
            push={push}
          />
        )}

        {tab === "vitals" && (
          <VitalsTab
            memberId={memberId}
            vitals={vitals}
            setVitals={setVitals}
            loading={loadingRemote}
            push={push}
          />
        )}

        {tab === "documents" && (
          <DocumentsHistoryTab
            memberId={memberId}
            memberName={memberData.name}
            docs={docs}
            setDocs={setDocs}
            history={memberHistory}
            setHistory={setHistory}
            prescriptions={memberPrescriptions}
            loading={loadingRemote}
            push={push}
          />
        )}

        {tab === "appointments" && (
          <AppointmentsTab
            memberId={memberId}
            memberName={memberData.name}
            appointments={appointments}
            loading={loadingRemote}
            onRefresh={loadRemote}
            push={push}
          />
        )}
      </div>
    </div>
  );
}

/* ==================== TAB 1: OVERVIEW & HEALTH ID ==================== */

function OverviewTab({
  memberData,
  isSelf,
  contacts,
  latestVitals = [],
  publicCardToken = null,
  cardPrivacy = null,
  push,
  onSave,
}) {
  const [form, setForm] = useState({
    name: memberData.name || "",
    photoDataUrl: memberData.photoDataUrl || "",
    relation: memberData.relation || "Parent",
    dob: memberData.dob || "",
    gender: memberData.gender || "",
    bloodGroup: memberData.bloodGroup || "",
    heightCm: memberData.heightCm || "",
    weightKg: memberData.weightKg || "",
    phone: memberData.phone || "",
    email: memberData.email || "",
    allergies: toCommaStr(memberData.allergies),
    conditions: toCommaStr(memberData.conditions),
    medications: toCommaStr(memberData.medications),
    vaccinations: toCommaStr(memberData.vaccinations),
    risk: memberData.risk || "Low",
    alert: memberData.alert || "",
    emergencyNotes: memberData.emergencyNotes || "",
  });

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const compressed = await compressProfilePhotoFile(file, { maxSize: 220, quality: 0.82 });
      setForm((f) => ({ ...f, photoDataUrl: compressed }));
      onSave({ photoDataUrl: compressed });
    } catch {
      push?.({ variant: "emergency", title: "Invalid image", body: "Please choose a JPEG, PNG, or WebP photo." });
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave({
      ...form,
      name: form.name.trim() || memberData.name,
      allergies: toList(form.allergies),
      conditions: toList(form.conditions),
      medications: toList(form.medications),
      vaccinations: toList(form.vaccinations),
    });
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <section className="app-panel p-5 lg:col-span-7">
        <PanelHeader
          icon={IdCard}
          iconTone="blue"
          title="Clinical Profile"
          subtitle="Updates reflect immediately across Emergency Cards, Doctor Summaries, and Medication Safety Checks."
        />
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/[0.07] bg-black/[0.02] p-3.5 dark:border-white/[0.08] dark:bg-white/[0.025]">
            <div className="flex items-center gap-3">
              {form.photoDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={form.photoDataUrl}
                  alt={form.name || memberData.name}
                  className="h-12 w-12 rounded-xl border border-black/10 object-cover dark:border-white/15"
                />
              ) : (
                <span className="grid h-12 w-12 place-items-center rounded-xl bg-violet-600/15 font-landing-headline text-[15px] font-bold text-violet-700 dark:text-violet-300">
                  {(form.name || memberData.name || "M").slice(0, 2).toUpperCase()}
                </span>
              )}
              <div>
                <p className="text-[13px] font-semibold text-zinc-950 dark:text-white">
                  Profile Photo
                </p>
                <p className="text-[11.5px] text-zinc-500 dark:text-zinc-400">
                  Shown on this member&apos;s Health Card, Family Care Circle &amp; summaries.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <label className="app-btn-secondary cursor-pointer px-3 py-1.5 text-[12px]">
                <Camera className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                <span>{form.photoDataUrl ? "Change Photo" : "Upload Photo"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
              {form.photoDataUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setForm((f) => ({ ...f, photoDataUrl: "" }));
                    onSave({ photoDataUrl: "" });
                  }}
                  aria-label="Remove profile photo"
                  className="grid h-8 w-8 cursor-pointer place-items-center rounded-full text-zinc-400 hover:bg-rose-500/10 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Full Name">
              <input
                className="app-input"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </FormField>
            {!isSelf && (
              <FormField label="Relation">
                <select
                  className="app-select"
                  value={form.relation}
                  onChange={(e) => setForm((f) => ({ ...f, relation: e.target.value }))}
                >
                  {RELATIONS.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </FormField>
            )}
            <FormField label="Date of Birth">
              <input
                type="date"
                className="app-input app-mono"
                value={form.dob}
                onChange={(e) => setForm((f) => ({ ...f, dob: e.target.value }))}
              />
            </FormField>
            <FormField label="Gender">
              <select
                className="app-select"
                value={form.gender}
                onChange={(e) => setForm((f) => ({ ...f, gender: e.target.value }))}
              >
                <option value="">Select…</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </FormField>
            <FormField label="Blood Group">
              <select
                className="app-select app-mono"
                value={form.bloodGroup}
                onChange={(e) => setForm((f) => ({ ...f, bloodGroup: e.target.value }))}
              >
                <option value="">Unset</option>
                {BLOOD_GROUPS.map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Care Risk Level">
              <select
                className="app-select"
                value={form.risk}
                onChange={(e) => setForm((f) => ({ ...f, risk: e.target.value }))}
              >
                {RISKS.map((r) => (
                  <option key={r} value={r}>
                    {r} risk
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Height (cm)">
              <input
                type="number"
                className="app-input app-mono"
                value={form.heightCm}
                onChange={(e) => setForm((f) => ({ ...f, heightCm: e.target.value }))}
              />
            </FormField>
            <FormField label="Weight (kg)">
              <input
                type="number"
                className="app-input app-mono"
                value={form.weightKg}
                onChange={(e) => setForm((f) => ({ ...f, weightKg: e.target.value }))}
              />
            </FormField>
          </div>

          <FormField label="Allergies" hint="Comma-separated (e.g. Penicillin, Sulfa)">
            <input
              className="app-input"
              value={form.allergies}
              onChange={(e) => setForm((f) => ({ ...f, allergies: e.target.value }))}
            />
          </FormField>
          <FormField label="Chronic Conditions" hint="Comma-separated">
            <input
              className="app-input"
              value={form.conditions}
              onChange={(e) => setForm((f) => ({ ...f, conditions: e.target.value }))}
            />
          </FormField>
          <FormField label="Baseline Regular Medications" hint="Comma-separated">
            <input
              className="app-input"
              value={form.medications}
              onChange={(e) => setForm((f) => ({ ...f, medications: e.target.value }))}
            />
          </FormField>
          <FormField label="Vaccinations" hint="Comma-separated">
            <input
              className="app-input"
              value={form.vaccinations}
              onChange={(e) => setForm((f) => ({ ...f, vaccinations: e.target.value }))}
            />
          </FormField>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Phone">
              <input
                className="app-input"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              />
            </FormField>
            <FormField label="Email (SOS Alerts)">
              <input
                type="email"
                className="app-input"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              />
            </FormField>
          </div>
          <FormField label="Emergency / Care Notes">
            <textarea
              rows={2}
              className="app-textarea"
              value={form.emergencyNotes}
              onChange={(e) => setForm((f) => ({ ...f, emergencyNotes: e.target.value }))}
            />
          </FormField>

          <button type="submit" className="app-btn-primary px-5 py-2.5 text-[13px]">
            <CheckCircle2 className="h-4 w-4" />
            <span>Save Member Profile</span>
          </button>
        </form>
      </section>

      <div className="space-y-4 lg:sticky lg:top-24 lg:col-span-5 lg:self-start">
        <HealthCard
          profile={{
            ...memberData,
            photoDataUrl: form.photoDataUrl,
            allergies: toList(form.allergies),
            conditions: toList(form.conditions),
            medications: toList(form.medications),
            bloodGroup: form.bloodGroup,
            dob: form.dob,
            phone: form.phone,
            name: form.name || memberData.name,
          }}
          contacts={contacts}
          publicCardToken={publicCardToken}
          cardPrivacy={cardPrivacy}
          latestVitals={latestVitals}
          memberRelation={isSelf ? "" : form.relation || memberData.relation || ""}
          emergencyNotes={form.emergencyNotes || memberData.emergencyNotes || ""}
        />
      </div>
    </div>
  );
}

/* ==================== TAB 2: MEDICATIONS & ADHERENCE ==================== */

function MedicationsTab({
  memberId,
  memberData,
  prescriptions,
  doseMap,
  setDoseMap,
  todayKey,
  push,
}) {
  const [safety, setSafety] = useState(null);
  const [checking, setChecking] = useState(false);

  const rxMeds = useMemo(() => {
    const out = [];
    for (const rx of prescriptions) {
      for (const m of rx.medicines || []) {
        const baseKey = `${rx.id || rx.title || "rx"}:${m.id || m.name}:${m.when || ""}`;
        const key = memberId === "self" ? baseKey : `${memberId}:${baseKey}`;
        const times = Array.isArray(m.times) && m.times.length ? m.times : m.time ? [m.time] : [];
        out.push({
          key,
          name: m.name,
          dose: m.dose || "",
          when: m.when || "",
          meal: m.meal || "",
          times,
          rxTitle: rx.title || "Prescription",
        });
      }
    }
    return out;
  }, [prescriptions, memberId]);

  const toggleDose = async (med) => {
    const nextTaken = !doseMap[med.key];
    setDoseMap((prev) => ({ ...prev, [med.key]: nextTaken }));
    try {
      await vitalsApi.logDose({
        memberId,
        dateKey: todayKey,
        medicineKey: med.key,
        medicineName: med.name,
        dose: med.dose,
        taken: nextTaken,
      });
    } catch {
      setDoseMap((prev) => ({ ...prev, [med.key]: !nextTaken }));
      push({ variant: "emergency", title: "Could not save dose" });
    }
  };

  const runSafety = async () => {
    const names = [
      ...new Set([
        ...rxMeds.map((m) => m.name),
        ...toList(memberData.medications),
      ]),
    ];
    if (names.length === 0) {
      push({ variant: "info", title: "No medications to check" });
      return;
    }
    setChecking(true);
    try {
      const res = await aiApi.checkSafety({
        medicines: names,
        allergies: memberData.allergies || [],
        conditions: memberData.conditions || [],
      });
      setSafety(res);
    } catch (err) {
      push({ variant: "emergency", title: "Safety check failed", body: err?.message });
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <section className="app-panel p-5 lg:col-span-7">
        <PanelHeader
          icon={Pill}
          iconTone="blue"
          title="Daily Medication Schedule"
          subtitle={`Today (${todayKey}) · Check off doses for ${memberData.name}`}
          action={
            <button
              type="button"
              onClick={runSafety}
              disabled={checking}
              className="app-btn-accent px-3.5 py-1.5 text-[12px]"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{checking ? "Checking…" : "Run Safety Check"}</span>
            </button>
          }
        />

        {rxMeds.length === 0 ? (
          <EmptyState
            icon={Pill}
            iconTone="blue"
            title="No scheduled prescription medications"
            description="Add a prescription in the Prescriptions tab to build a daily checklist with push reminders."
          />
        ) : (
          <ul className="app-inset divide-y divide-black/[0.06] overflow-hidden dark:divide-white/[0.07]">
            {rxMeds.map((med) => {
              const checked = Boolean(doseMap[med.key]);
              return (
                <li
                  key={med.key}
                  className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-white/70 dark:hover:bg-white/[0.03]"
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                    <span
                      className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border transition-colors ${
                        checked
                          ? "border-blue-600 bg-blue-600 text-white"
                          : "border-black/20 bg-white dark:border-white/20 dark:bg-white/[0.04]"
                      }`}
                    >
                      {checked && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                    </span>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleDose(med)}
                      className="sr-only"
                    />
                    <div className="min-w-0">
                      <p
                        className={`truncate text-[13.5px] font-medium ${
                          checked
                            ? "text-zinc-400 line-through dark:text-zinc-500"
                            : "text-zinc-950 dark:text-white"
                        }`}
                      >
                        {med.name}
                        {med.dose ? (
                          <span className="app-mono ml-1.5 text-[11.5px] text-zinc-500">
                            {med.dose}
                          </span>
                        ) : null}
                      </p>
                      <p className="truncate text-[11.5px] text-zinc-500 dark:text-zinc-400">
                        {[med.rxTitle, med.when, med.meal].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                  </label>
                  {med.times.length > 0 && (
                    <span className="app-mono shrink-0 rounded-full bg-blue-500/[0.1] px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                      {med.times.join(", ")}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {memberData.medications?.length > 0 && (
          <div className="mt-4">
            <p className="mb-2 text-[12px] font-semibold text-zinc-600 dark:text-zinc-300">
              Baseline Regular Medications
            </p>
            <div className="flex flex-wrap gap-1.5">
              {memberData.medications.map((m, idx) => (
                <StatusBadge key={idx} tone="neutral">
                  {m}
                </StatusBadge>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="app-panel p-5 lg:col-span-5">
        <PanelHeader
          icon={ShieldAlert}
          iconTone="purple"
          title="Allergy & Interaction Check"
          subtitle="Checks all active prescriptions and baseline medications against this member's allergies."
        />
        {!safety ? (
          <EmptyState
            icon={ShieldCheck}
            iconTone="purple"
            title="Ready to analyze"
            description="Click 'Run Safety Check' to scan for duplicate active ingredients, drug-drug risks, and allergy conflicts."
          />
        ) : safety.warnings?.length === 0 ? (
          <div className="app-inset border-emerald-500/30 bg-emerald-500/[0.06] p-4 text-[13px] text-emerald-700 dark:text-emerald-300">
            No known allergy conflicts or duplicate ingredients detected for {memberData.name}.
          </div>
        ) : (
          <ul className="space-y-2.5">
            {safety.warnings.map((w, idx) => (
              <li
                key={idx}
                className="app-inset border-rose-500/30 bg-rose-500/[0.06] p-3.5 text-[12.5px]"
              >
                <p className="font-semibold text-rose-700 dark:text-rose-300">{w.title}</p>
                <p className="mt-0.5 text-zinc-600 dark:text-zinc-300">{w.detail}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ==================== TAB 3: PRESCRIPTIONS ==================== */

function PrescriptionsTab({
  memberId,
  memberData,
  prescriptions,
  setPrescriptions,
  onAddToHistory,
  push,
}) {
  const [form, setForm] = useState({ title: "", date: todayStr(), notes: "" });
  const [meds, setMeds] = useState([]);
  const [med, setMed] = useState({
    name: "",
    dose: "",
    when: WHEN[0],
    meal: MEAL[1],
    time: "08:00",
    times: [],
  });
  const [scanText, setScanText] = useState("");
  const [scanImage, setScanImage] = useState("");
  const [scanning, setScanning] = useState(false);
  const [emailing, setEmailing] = useState(null);

  const handleImagePick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setScanImage(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const runScan = async () => {
    if (!scanImage && !scanText.trim()) return;
    setScanning(true);
    try {
      const { prescription } = await aiApi.scanPrescription({
        ...(scanImage ? { imageDataUrl: scanImage } : {}),
        ...(scanText.trim() ? { rawText: scanText.trim() } : {}),
      });
      setForm({
        title: prescription.title || "Scanned Prescription",
        date: prescription.date || todayStr(),
        notes: prescription.notes || "",
      });
      setMeds(
        (prescription.medicines || []).map((m) => ({
          id: uid(),
          name: m.name,
          dose: m.dose || "",
          when: m.when || WHEN[0],
          meal: m.meal || MEAL[1],
          time: m.time || "",
          times: m.time ? [m.time] : [],
        }))
      );
      setScanImage("");
      setScanText("");
      push({ variant: "success", title: "Prescription extracted" });
    } catch (err) {
      push({ variant: "emergency", title: "Scan failed", body: err?.message });
    } finally {
      setScanning(false);
    }
  };

  const addMed = () => {
    if (!med.name.trim()) return;
    const times = [...new Set([...(med.times || []), ...(med.time ? [med.time] : [])].filter(Boolean))].sort();
    setMeds((cur) => [
      ...cur,
      {
        ...med,
        id: uid(),
        name: med.name.trim(),
        time: times[0] || "",
        times,
        reminderEnabled: times.length > 0,
      },
    ]);
    setMed({ name: "", dose: "", when: WHEN[0], meal: MEAL[1], time: "", times: [] });
  };

  const savePrescription = () => {
    if (!form.title.trim() && meds.length === 0) return;
    const presc = {
      id: uid(),
      memberId,
      memberName: memberData.name,
      title: form.title.trim() || "Prescription",
      date: form.date,
      notes: form.notes.trim(),
      medicines: meds,
      createdAt: new Date().toISOString(),
    };
    setPrescriptions((cur) => [presc, ...cur]);
    setForm({ title: "", date: todayStr(), notes: "" });
    setMeds([]);
    push({ variant: "success", title: "Prescription saved", body: `For ${memberData.name}` });
  };

  const removeRx = (id) => setPrescriptions((cur) => cur.filter((x) => x.id !== id));

  const emailRx = async (presc) => {
    setEmailing(presc.id);
    try {
      const { to } = await prescriptionApi.email(presc);
      push({ variant: "success", title: "Schedule emailed", body: `Sent to ${to}` });
    } catch (err) {
      push({ variant: "emergency", title: "Email failed", body: err?.message });
    } finally {
      setEmailing(null);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <section className="app-panel space-y-4 p-5 lg:col-span-6">
        <PanelHeader
          icon={Sparkles}
          iconTone="purple"
          title={`Add or Scan Rx for ${memberData.name}`}
          subtitle="Saved prescriptions automatically sync scheduled push reminders."
        />

        <div className="app-inset space-y-2.5 p-3.5">
          <p className="text-[12px] font-semibold text-zinc-700 dark:text-zinc-200">
            AI Prescription Scanner
          </p>
          <textarea
            rows={2}
            className="app-textarea"
            placeholder="Paste Rx text, e.g. Tab. Napa 500mg 1+0+1 after meal"
            value={scanText}
            onChange={(e) => setScanText(e.target.value)}
          />
          <div className="flex flex-wrap items-center gap-2">
            <label className="app-btn-secondary cursor-pointer px-3 py-1.5 text-[12px]">
              <Camera className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <span>{scanImage ? "Photo attached" : "Upload Rx Photo"}</span>
              <input type="file" accept="image/*" onChange={handleImagePick} className="hidden" />
            </label>
            <button
              type="button"
              disabled={scanning || (!scanText.trim() && !scanImage)}
              onClick={runScan}
              className="app-btn-accent px-3.5 py-1.5 text-[12px]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{scanning ? "Extracting…" : "Extract"}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <FormField label="Prescription Title">
            <input
              className="app-input"
              placeholder="e.g. Dr. Rahman Cardiology Visit"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            />
          </FormField>
          <FormField label="Date">
            <input
              type="date"
              className="app-input app-mono"
              value={form.date}
              onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
            />
          </FormField>
        </div>

        <div className="app-inset space-y-2.5 p-3.5">
          <p className="text-[12px] font-semibold text-zinc-700 dark:text-zinc-200">
            Add Medicine
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              className="app-input"
              placeholder="Medicine name"
              value={med.name}
              onChange={(e) => setMed((m) => ({ ...m, name: e.target.value }))}
            />
            <input
              className="app-input"
              placeholder="Dose (e.g. 500mg)"
              value={med.dose}
              onChange={(e) => setMed((m) => ({ ...m, dose: e.target.value }))}
            />
            <select
              className="app-select"
              value={med.when}
              onChange={(e) => setMed((m) => ({ ...m, when: e.target.value }))}
            >
              {WHEN.map((w) => (
                <option key={w}>{w}</option>
              ))}
            </select>
            <select
              className="app-select"
              value={med.meal}
              onChange={(e) => setMed((m) => ({ ...m, meal: e.target.value }))}
            >
              {MEAL.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
            <input
              type="time"
              className="app-input app-mono"
              value={med.time}
              onChange={(e) => setMed((m) => ({ ...m, time: e.target.value }))}
            />
            <button
              type="button"
              onClick={addMed}
              className="app-btn-secondary px-3 py-2 text-[12px]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add to Rx</span>
            </button>
          </div>
          {meds.length > 0 && (
            <ul className="space-y-1.5 pt-1">
              {meds.map((m) => (
                <li
                  key={m.id}
                  className="flex items-center justify-between rounded-xl border border-black/[0.06] bg-white px-3 py-2 text-[12.5px] dark:border-white/[0.08] dark:bg-white/[0.03]"
                >
                  <span>
                    <strong>{m.name}</strong> {m.dose} · {m.when} · {m.meal}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMeds((cur) => cur.filter((x) => x.id !== m.id))}
                    className="cursor-pointer text-zinc-400 hover:text-rose-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <FormField label="Notes">
          <textarea
            rows={2}
            className="app-textarea"
            value={form.notes}
            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
          />
        </FormField>

        <button
          type="button"
          onClick={savePrescription}
          className="app-btn-primary w-full px-5 py-2.5 text-[13px]"
        >
          Save Prescription for {memberData.name}
        </button>
      </section>

      <section className="space-y-3 lg:col-span-6">
        <div className="flex items-center justify-between">
          <h2 className="font-landing-headline text-[16px] font-semibold text-zinc-950 dark:text-white">
            Saved Prescriptions ({prescriptions.length})
          </h2>
        </div>

        {prescriptions.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            iconTone="blue"
            title="No prescriptions for this member"
            description="Scan or enter a prescription on the left."
          />
        ) : (
          <ul className="space-y-3">
            {prescriptions.map((p) => (
              <li key={p.id} className="app-panel p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-landing-headline text-[14.5px] font-semibold text-zinc-950 dark:text-white">
                        {p.title}
                      </p>
                      {p.source === "doctor_portal" && (
                        <StatusBadge tone="blue">
                          <UserCheck className="h-3 w-3" /> Dr. {p.prescribedBy?.name || "Doctor"}
                        </StatusBadge>
                      )}
                    </div>
                    <p className="app-mono mt-0.5 text-[11.5px] text-zinc-500 dark:text-zinc-400">
                      {p.date} · {p.medicines?.length || 0} medicine(s)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeRx(p.id)}
                    aria-label={`Delete ${p.title}`}
                    className="grid h-7.5 w-7.5 cursor-pointer place-items-center rounded-full text-zinc-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                {p.medicines?.length > 0 && (
                  <ul className="app-inset mt-3 divide-y divide-black/[0.06] px-3 text-[12.5px] dark:divide-white/[0.06]">
                    {p.medicines.map((m) => (
                      <li key={m.id || m.name} className="py-2">
                        <span className="font-semibold text-zinc-950 dark:text-white">{m.name}</span>{" "}
                        {m.dose && <span className="app-mono text-zinc-500">{m.dose}</span>}
                        {(m.when || m.meal) && (
                          <span className="block text-[11.5px] text-zinc-500">
                            {[m.when, m.meal, m.time].filter(Boolean).join(" · ")}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={emailing === p.id}
                    onClick={() => emailRx(p)}
                    className="app-btn-secondary px-3 py-1.5 text-[12px]"
                  >
                    <Mail className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                    <span>{emailing === p.id ? "Sending…" : "Email"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddToHistory(p)}
                    className="app-btn-secondary px-3 py-1.5 text-[12px]"
                  >
                    <ClipboardList className="h-3.5 w-3.5" />
                    <span>Add to history</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ==================== TAB 4: VITALS ==================== */

function VitalsTab({ memberId, vitals, setVitals, loading, push }) {
  const [form, setForm] = useState({
    type: "bp",
    systolic: "",
    diastolic: "",
    value: "",
    context: "resting",
    note: "",
  });
  const [saving, setSaving] = useState(false);

  const submitVital = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        memberId,
        type: form.type,
        context: form.context,
        note: form.note.trim(),
        ...(form.type === "bp"
          ? { systolic: Number(form.systolic), diastolic: Number(form.diastolic) }
          : { value: Number(form.value), unit: VITAL_META[form.type]?.unit || "" }),
      };
      const res = await vitalsApi.create(payload);
      setVitals((prev) => [res.vital, ...prev]);
      setForm((f) => ({ ...f, systolic: "", diastolic: "", value: "", note: "" }));
      push({
        variant: res.vital?.risk === "high" ? "emergency" : "success",
        title: res.vital?.risk === "high" ? "High-risk reading flagged" : "Vital recorded",
        body: res.vital?.riskReason || `${VITAL_META[payload.type]?.label} saved.`,
      });
    } catch (err) {
      push({ variant: "emergency", title: "Invalid reading", body: err?.message });
    } finally {
      setSaving(false);
    }
  };

  const removeVital = async (id) => {
    try {
      await vitalsApi.remove(id);
      setVitals((prev) => prev.filter((v) => v.id !== id));
    } catch {
      push({ variant: "emergency", title: "Delete failed" });
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <section className="app-panel p-5 lg:col-span-5">
        <PanelHeader icon={Activity} iconTone="blue" title="Log Vital Reading" />
        <form onSubmit={submitVital} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <FormField label="Type">
              <select
                className="app-select"
                value={form.type}
                onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
              >
                {Object.entries(VITAL_META).map(([k, m]) => (
                  <option key={k} value={k}>
                    {m.label}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Context">
              <select
                className="app-select"
                value={form.context}
                onChange={(e) => setForm((f) => ({ ...f, context: e.target.value }))}
              >
                <option value="resting">Resting</option>
                <option value="fasting">Fasting</option>
                <option value="post_meal">Post-meal</option>
                <option value="active">Active</option>
              </select>
            </FormField>
          </div>

          {form.type === "bp" ? (
            <div className="grid grid-cols-2 gap-2.5">
              <FormField label="Systolic (mmHg)">
                <input
                  required
                  type="number"
                  className="app-input app-mono"
                  placeholder="120"
                  value={form.systolic}
                  onChange={(e) => setForm((f) => ({ ...f, systolic: e.target.value }))}
                />
              </FormField>
              <FormField label="Diastolic (mmHg)">
                <input
                  required
                  type="number"
                  className="app-input app-mono"
                  placeholder="80"
                  value={form.diastolic}
                  onChange={(e) => setForm((f) => ({ ...f, diastolic: e.target.value }))}
                />
              </FormField>
            </div>
          ) : (
            <FormField label={`Value (${VITAL_META[form.type]?.unit})`}>
              <input
                required
                type="number"
                step="0.1"
                className="app-input app-mono"
                placeholder={VITAL_META[form.type]?.placeholder}
                value={form.value}
                onChange={(e) => setForm((f) => ({ ...f, value: e.target.value }))}
              />
            </FormField>
          )}

          <FormField label="Note" hint="Optional">
            <input
              className="app-input"
              placeholder="e.g. Before morning medicine"
              value={form.note}
              onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
            />
          </FormField>

          <button type="submit" disabled={saving} className="app-btn-primary w-full py-2.5 text-[13px]">
            <Plus className="h-4 w-4" />
            <span>{saving ? "Saving…" : "Record Vital"}</span>
          </button>
        </form>
      </section>

      <section className="app-panel p-5 lg:col-span-7">
        <PanelHeader
          icon={HeartPulse}
          iconTone="blue"
          title="Vital Readings History"
          action={<StatusBadge tone="blue" mono>{vitals.length} readings</StatusBadge>}
        />
        {loading ? (
          <div className="app-inset h-40 animate-pulse" />
        ) : vitals.length === 0 ? (
          <EmptyState
            icon={Activity}
            iconTone="blue"
            title="No vitals logged for this member"
            description="Record BP, sugar, SpO2, temperature, or weight on the left."
          />
        ) : (
          <div className="app-inset divide-y divide-black/[0.06] overflow-hidden dark:divide-white/[0.07]">
            {vitals.map((v) => (
              <div key={v.id} className="flex items-center justify-between gap-3 px-4 py-3 text-[13px]">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold capitalize text-zinc-950 dark:text-white">
                      {v.type === "bp"
                        ? `BP ${v.systolic}/${v.diastolic} mmHg`
                        : `${VITAL_META[v.type]?.label || v.type}: ${v.value} ${v.unit}`}
                    </span>
                    {v.risk !== "normal" && (
                      <StatusBadge tone={v.risk === "high" ? "rose" : "amber"}>{v.risk}</StatusBadge>
                    )}
                  </div>
                  <p className="app-mono text-[11.5px] text-zinc-500">
                    {new Date(v.recordedAt).toLocaleString()} · {v.context}
                    {v.note ? ` · ${v.note}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => removeVital(v.id)}
                  aria-label="Delete vital"
                  className="grid h-7.5 w-7.5 cursor-pointer place-items-center rounded-full text-zinc-400 hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

/* ==================== TAB 5: DOCUMENTS & HISTORY ==================== */

function DocumentsHistoryTab({
  memberId,
  memberName,
  docs,
  setDocs,
  history,
  setHistory,
  prescriptions,
  loading,
  push,
}) {
  const [docForm, setDocForm] = useState({
    title: "",
    category: DOC_CATEGORIES[0],
    date: todayStr(),
    provider: "",
    summary: "",
    fileName: "",
    mimeType: "",
    fileDataUrl: "",
  });
  const [savingDoc, setSavingDoc] = useState(false);

  const [histForm, setHistForm] = useState({
    date: todayStr(),
    problems: "",
    solutions: "",
    prescriptionId: "",
  });

  const handleFilePick = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1.9 * 1024 * 1024) {
      push({ variant: "emergency", title: "File too large", body: "Max 1.9 MB." });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setDocForm((f) => ({
          ...f,
          fileName: file.name,
          mimeType: file.type || "application/pdf",
          fileDataUrl: reader.result,
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const uploadDoc = async (e) => {
    e.preventDefault();
    if (!docForm.title.trim()) return;
    setSavingDoc(true);
    try {
      const res = await medicalDocApi.create({
        ...docForm,
        memberId,
        title: docForm.title.trim(),
        provider: docForm.provider.trim(),
        summary: docForm.summary.trim(),
      });
      setDocs((prev) => [res.document, ...prev]);
      setDocForm({
        title: "",
        category: DOC_CATEGORIES[0],
        date: todayStr(),
        provider: "",
        summary: "",
        fileName: "",
        mimeType: "",
        fileDataUrl: "",
      });
      push({ variant: "success", title: "Document uploaded" });
    } catch (err) {
      push({ variant: "emergency", title: "Upload failed", body: err?.message });
    } finally {
      setSavingDoc(false);
    }
  };

  const deleteDoc = async (id) => {
    try {
      await medicalDocApi.remove(id);
      setDocs((prev) => prev.filter((d) => d.id !== id));
    } catch {
      push({ variant: "emergency", title: "Delete failed" });
    }
  };

  const addHistory = () => {
    if (!histForm.problems.trim() && !histForm.solutions.trim()) return;
    setHistory((cur) => [
      { id: uid(), memberId, memberName, ...histForm, createdAt: new Date().toISOString() },
      ...cur,
    ]);
    setHistForm({ date: todayStr(), problems: "", solutions: "", prescriptionId: "" });
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="app-panel p-5 lg:col-span-5">
          <PanelHeader icon={Upload} iconTone="blue" title="Upload Document" />
          <form onSubmit={uploadDoc} className="space-y-3">
            <FormField label="Document Title *">
              <input
                required
                className="app-input"
                placeholder="e.g. CBC Blood Test"
                value={docForm.title}
                onChange={(e) => setDocForm((f) => ({ ...f, title: e.target.value }))}
              />
            </FormField>
            <div className="grid grid-cols-2 gap-2.5">
              <FormField label="Category">
                <select
                  className="app-select"
                  value={docForm.category}
                  onChange={(e) => setDocForm((f) => ({ ...f, category: e.target.value }))}
                >
                  {DOC_CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </FormField>
              <FormField label="Date">
                <input
                  type="date"
                  className="app-input app-mono"
                  value={docForm.date}
                  onChange={(e) => setDocForm((f) => ({ ...f, date: e.target.value }))}
                />
              </FormField>
            </div>
            <FormField label="Hospital / Lab">
              <input
                className="app-input"
                value={docForm.provider}
                onChange={(e) => setDocForm((f) => ({ ...f, provider: e.target.value }))}
              />
            </FormField>
            <FormField label="Findings Summary">
              <textarea
                rows={2}
                className="app-textarea"
                value={docForm.summary}
                onChange={(e) => setDocForm((f) => ({ ...f, summary: e.target.value }))}
              />
            </FormField>
            <label className="app-btn-secondary inline-flex cursor-pointer px-3.5 py-2 text-[12px]">
              <FileText className="h-3.5 w-3.5" />
              <span>{docForm.fileName || "Attach Image / PDF"}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={handleFilePick}
                className="hidden"
              />
            </label>
            <button type="submit" disabled={savingDoc} className="app-btn-primary w-full py-2.5 text-[13px]">
              {savingDoc ? "Uploading…" : "Save Document"}
            </button>
          </form>
        </section>

        <section className="app-panel p-5 lg:col-span-7">
          <PanelHeader
            icon={FileText}
            iconTone="blue"
            title="Medical Documents"
            action={<StatusBadge tone="blue" mono>{docs.length}</StatusBadge>}
          />
          {loading ? (
            <div className="app-inset h-40 animate-pulse" />
          ) : docs.length === 0 ? (
            <EmptyState
              icon={FileText}
              iconTone="blue"
              title="No documents yet"
              description="Upload lab reports, X-rays, or discharge notes for this member."
            />
          ) : (
            <ul className="space-y-2.5">
              {docs.map((d) => (
                <li key={d.id} className="app-inset flex items-start justify-between gap-3 p-3.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-zinc-950 dark:text-white">{d.title}</p>
                      <StatusBadge tone="blue">{d.category}</StatusBadge>
                    </div>
                    <p className="app-mono text-[11.5px] text-zinc-500">
                      {[d.date, d.provider].filter(Boolean).join(" · ")}
                    </p>
                    {d.summary && <p className="mt-1 text-[12.5px] text-zinc-600 dark:text-zinc-300">{d.summary}</p>}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {d.hasFile && (
                      <a
                        href={`/api/medical-documents/${encodeURIComponent(d.id)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="app-btn-secondary px-2.5 py-1 text-[11.5px]"
                      >
                        View
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => deleteDoc(d.id)}
                      className="cursor-pointer text-zinc-400 hover:text-rose-600"
                      aria-label={`Delete ${d.title}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Visit & Medical History */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="app-panel p-5 lg:col-span-5">
          <PanelHeader icon={ClipboardList} iconTone="purple" title="Add Visit History" />
          <div className="space-y-3">
            <FormField label="Date">
              <input
                type="date"
                className="app-input app-mono"
                value={histForm.date}
                onChange={(e) => setHistForm((f) => ({ ...f, date: e.target.value }))}
              />
            </FormField>
            <FormField label="Problems / Symptoms">
              <textarea
                rows={2}
                className="app-textarea"
                value={histForm.problems}
                onChange={(e) => setHistForm((f) => ({ ...f, problems: e.target.value }))}
              />
            </FormField>
            <FormField label="Diagnosis / Doctor Notes">
              <textarea
                rows={2}
                className="app-textarea"
                value={histForm.solutions}
                onChange={(e) => setHistForm((f) => ({ ...f, solutions: e.target.value }))}
              />
            </FormField>
            <FormField label="Link Prescription">
              <select
                className="app-select"
                value={histForm.prescriptionId}
                onChange={(e) => setHistForm((f) => ({ ...f, prescriptionId: e.target.value }))}
              >
                <option value="">None</option>
                {prescriptions.map((rx) => (
                  <option key={rx.id} value={rx.id}>
                    {rx.title} ({rx.date})
                  </option>
                ))}
              </select>
            </FormField>
            <button type="button" onClick={addHistory} className="app-btn-accent w-full py-2.5 text-[13px]">
              Save Visit Entry
            </button>
          </div>
        </section>

        <section className="app-panel p-5 lg:col-span-7">
          <PanelHeader
            icon={ClipboardList}
            iconTone="purple"
            title="Visit History Timeline"
            action={<StatusBadge tone="purple" mono>{history.length}</StatusBadge>}
          />
          {history.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              iconTone="purple"
              title="No visit history yet"
              description="Log past consultations, diagnoses, or hospital visits here."
            />
          ) : (
            <ul className="space-y-2.5">
              {history.map((h) => (
                <li key={h.id} className="app-inset p-3.5">
                  <div className="flex items-center justify-between">
                    <StatusBadge tone="blue" mono>{h.date}</StatusBadge>
                    <button
                      type="button"
                      onClick={() => setHistory((cur) => cur.filter((x) => x.id !== h.id))}
                      className="cursor-pointer text-zinc-400 hover:text-rose-600"
                      aria-label="Delete history entry"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {h.problems && <p className="mt-2 text-[13px]"><strong>Problem:</strong> {h.problems}</p>}
                  {h.solutions && <p className="mt-1 text-[13px]"><strong>Solution:</strong> {h.solutions}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

/* ==================== TAB 6: APPOINTMENTS ==================== */

const APPT_TONE = {
  pending: "amber",
  confirmed: "blue",
  completed: "emerald",
  cancelled: "neutral",
};

function AppointmentsTab({ memberId, memberName, appointments, loading, onRefresh, push }) {
  const [busyId, setBusyId] = useState(null);

  const cancelAppt = async (id) => {
    setBusyId(id);
    try {
      await appointmentApi.update(id, { status: "cancelled", cancelReason: "Cancelled by patient" });
      push({ variant: "info", title: "Appointment cancelled" });
      onRefresh();
    } catch (err) {
      push({ variant: "emergency", title: "Failed", body: err?.message });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="app-panel p-5">
      <PanelHeader
        icon={CalendarCheck}
        iconTone="blue"
        title={`Appointments for ${memberName}`}
        subtitle="Manage upcoming consultations and review completed visit notes."
        action={
          <Link
            href={`/appointments?memberId=${encodeURIComponent(memberId)}`}
            className="app-btn-primary px-4 py-2 text-[12.5px]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Book Appointment</span>
          </Link>
        }
      />

      {loading ? (
        <div className="app-inset h-40 animate-pulse" />
      ) : appointments.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          iconTone="blue"
          title="No appointments booked yet"
          description={`Book an in-person or online doctor appointment for ${memberName} and optionally attach a 24h health summary.`}
          action={
            <Link
              href={`/appointments?memberId=${encodeURIComponent(memberId)}`}
              className="app-btn-primary px-4.5 py-2 text-[12.5px]"
            >
              Find a Doctor
            </Link>
          }
        />
      ) : (
        <ul className="space-y-3">
          {appointments.map((a) => (
            <li key={a.id} className="app-inset flex flex-wrap items-start justify-between gap-3 p-4">
              <div className="flex min-w-0 items-start gap-3">
                {a.doctorPhotoDataUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={a.doctorPhotoDataUrl}
                    alt={a.doctorName}
                    className="mt-0.5 h-10 w-10 shrink-0 rounded-xl border border-black/10 object-cover dark:border-white/15"
                  />
                )}
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-landing-headline text-[15px] font-semibold text-zinc-950 dark:text-white">
                      {a.doctorName}
                    </p>
                    <StatusBadge tone="purple">{a.doctorSpecialty}</StatusBadge>
                    <StatusBadge tone={APPT_TONE[a.status] || "neutral"}>{a.status}</StatusBadge>
                  </div>
                  <p className="app-mono text-[12px] text-zinc-600 dark:text-zinc-300">
                    {a.dateKey} · {a.startTime} ({a.mode === "online" ? "Online" : "In-Person"})
                    {a.feeBdt > 0 ? ` · ৳${a.feeBdt}` : ""}
                  </p>
                  {a.chamberName && (
                    <p className="text-[12px] text-zinc-500">
                      {a.chamberName} {a.area ? `· ${a.area}` : ""}
                    </p>
                  )}
                  {a.reason && <p className="text-[12.5px] text-zinc-600 dark:text-zinc-300">Reason: {a.reason}</p>}
                  {a.doctorNotes && (
                    <p className="rounded-xl bg-blue-500/[0.08] px-3 py-1.5 text-[12px] text-blue-700 dark:text-blue-300">
                      <strong>Doctor Note:</strong> {a.doctorNotes}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {a.meetingLink && a.status === "confirmed" && (
                  <a
                    href={a.meetingLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="app-btn-blue px-3 py-1.5 text-[12px]"
                  >
                    <Video className="h-3.5 w-3.5" />
                    <span>Join Call</span>
                  </a>
                )}
                {a.summaryToken && (
                  <a
                    href={`/summary/${encodeURIComponent(a.summaryToken)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="app-btn-secondary px-3 py-1.5 text-[12px]"
                  >
                    <span>24h Summary</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {(a.status === "pending" || a.status === "confirmed") && (
                  <button
                    type="button"
                    disabled={busyId === a.id}
                    onClick={() => cancelAppt(a.id)}
                    className="app-btn-danger-soft px-3 py-1.5 text-[12px]"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
