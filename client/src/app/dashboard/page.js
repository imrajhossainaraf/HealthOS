"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Copy,
  Droplet,
  ExternalLink,
  FileText,
  HeartPulse,
  Hospital,
  IdCard,
  Pill,
  Plus,
  Share2,
  ShieldCheck,
  Siren,
  Sparkles,
  UsersRound,
} from "lucide-react";
import { KEYS, useLocalState, calcBMI } from "@/lib/storage";
import { matchesMember, normalizeMemberId } from "@/lib/memberScope";
import { useAuth } from "@/lib/auth";
import { useBeaconContext } from "@/lib/beacon";
import { useActiveMember } from "@/lib/activeMember";
import { useCopilot } from "@/lib/copilot";
import { useI18n } from "@/lib/i18n";
import { careCircleApi, summaryApi, vitalsApi } from "@/lib/api";
import { useToast } from "@/lib/toast";
import {
  EmptyState,
  MetricTile,
  PageHeader,
  PanelHeader,
  PropertyRow,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";

const VITAL_META = {
  bp: { label: "Blood Pressure", unit: "mmHg", placeholder: "120 / 80" },
  sugar: { label: "Blood Sugar", unit: "mmol/L", placeholder: "6.4" },
  spo2: { label: "Oxygen (SpO2)", unit: "%", placeholder: "98" },
  temp: { label: "Temperature", unit: "°F", placeholder: "98.6" },
  hr: { label: "Heart Rate", unit: "bpm", placeholder: "76" },
  weight: { label: "Weight", unit: "kg", placeholder: "68" },
};

const QUICK_WORKSPACES = [
  {
    href: "/hospitals",
    label: "Care Finder",
    desc: "Live hospitals & 24h pharmacies",
    Icon: Hospital,
    iconTone: "text-blue-600 dark:text-blue-400",
  },
  {
    href: "/docs",
    label: "Care Vault",
    desc: "Rx scanner & safety check",
    Icon: FileText,
    iconTone: "text-blue-600 dark:text-blue-400",
  },
  {
    href: "/profile",
    label: "Health ID",
    desc: "Lock-screen & opaque QR card",
    Icon: IdCard,
    iconTone: "text-violet-600 dark:text-violet-400",
  },
  {
    href: "/community",
    label: "Blood Network",
    desc: "Urgent rescue & masked donors",
    Icon: Droplet,
    iconTone: "text-rose-600 dark:text-rose-400",
  },
  {
    href: "/family",
    label: "Family Circle",
    desc: "Connected caregivers",
    Icon: UsersRound,
    iconTone: "text-violet-600 dark:text-violet-400",
  },
  {
    href: "/emergency",
    label: "Emergency SOS",
    desc: "3-stage beacon & 999",
    Icon: Siren,
    iconTone: "text-rose-600 dark:text-rose-400",
  },
];

function localDateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function DashboardPage() {
  const [profile, , hp] = useLocalState(KEYS.profile, {});
  const [contacts] = useLocalState(KEYS.emergencyContacts, []);
  const [family] = useLocalState(KEYS.family, []);
  const [prescriptions] = useLocalState(KEYS.prescriptions, []);
  const { user } = useAuth();
  const { recentAlerts } = useBeaconContext();
  const { activeMember, activeMemberId } = useActiveMember();
  const memberId = normalizeMemberId(activeMemberId);
  const memberProfile = useMemo(
    () => (memberId === "self" ? profile : activeMember?.profile || {}),
    [memberId, profile, activeMember]
  );
  const { setOpen: setCopilotOpen } = useCopilot();
  const { t } = useI18n();
  const { push } = useToast();

  const todayKey = localDateKey();

  const [vitals, setVitals] = useState([]);
  const [doseMap, setDoseMap] = useState({});
  const [highlightedMedKey, setHighlightedMedKey] = useState("");
  const [circle, setCircle] = useState({ members: [], myCheckIn: null });
  const [vitalForm, setVitalForm] = useState({
    type: "bp",
    systolic: "",
    diastolic: "",
    value: "",
    context: "resting",
    note: "",
  });
  const [savingVital, setSavingVital] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [summaryLink, setSummaryLink] = useState(null);
  const [creatingSummary, setCreatingSummary] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    Promise.allSettled([
      vitalsApi.list({ limit: 30, memberId }),
      vitalsApi.listDoses(todayKey, memberId),
      careCircleApi.get(),
    ]).then(([vRes, dRes, cRes]) => {
      if (cancelled) return;
      if (vRes.status === "fulfilled") setVitals(vRes.value.vitals || []);
      if (dRes.status === "fulfilled") {
        const next = {};
        for (const d of dRes.value.doses || []) next[d.medicineKey] = d.taken;
        setDoseMap(next);
      }
      if (cRes.status === "fulfilled") {
        setCircle({
          members: cRes.value.members || [],
          myCheckIn: cRes.value.myCheckIn || null,
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id, todayKey, memberId]);

  // Sync live dose updates dispatched by Navbar Notification Bell ("Mark Taken")
  // and highlight deep-linked ?take=<medicineKey> from medicine push notifications.
  useEffect(() => {
    const onDoseUpdated = (e) => {
      const detail = e?.detail;
      if (!detail?.medicineKey) return;
      if (detail.dateKey && detail.dateKey !== todayKey) return;
      setDoseMap((prev) => ({ ...prev, [detail.medicineKey]: Boolean(detail.taken) }));
    };
    window.addEventListener("healthos:dose-updated", onDoseUpdated);

    const takeParam = new URLSearchParams(window.location.search).get("take");
    if (takeParam) {
      queueMicrotask(() => setHighlightedMedKey(takeParam));
      const t = setTimeout(() => setHighlightedMedKey(""), 12_000);
      return () => {
        clearTimeout(t);
        window.removeEventListener("healthos:dose-updated", onDoseUpdated);
      };
    }

    return () => window.removeEventListener("healthos:dose-updated", onDoseUpdated);
  }, [todayKey]);

  const todayMeds = useMemo(() => {
    const list = [];
    for (const rx of prescriptions.filter((p) => matchesMember(p, memberId))) {
      for (const m of rx.medicines || []) {
        const baseKey = `${rx.id || rx.title || "rx"}:${m.id || m.name}:${m.when || ""}`;
        const key = memberId === "self" ? baseKey : `${memberId}:${baseKey}`;
        const times =
          Array.isArray(m.times) && m.times.length > 0
            ? m.times
            : m.time
            ? [m.time]
            : [];
        list.push({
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
    return list.slice(0, 12);
  }, [prescriptions, memberId]);

  const takenCount = todayMeds.filter((m) => doseMap[m.key]).length;
  const adherencePct = todayMeds.length ? Math.round((takenCount / todayMeds.length) * 100) : 0;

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
      push({ variant: "emergency", title: "Could not save dose", body: "Please try again." });
    }
  };

  const submitVital = async (e) => {
    e.preventDefault();
    setSavingVital(true);
    try {
      const payload = {
        memberId,
        type: vitalForm.type,
        context: vitalForm.context,
        note: vitalForm.note.trim(),
        ...(vitalForm.type === "bp"
          ? { systolic: Number(vitalForm.systolic), diastolic: Number(vitalForm.diastolic) }
          : { value: Number(vitalForm.value), unit: VITAL_META[vitalForm.type]?.unit || "" }),
      };
      const res = await vitalsApi.create(payload);
      setVitals((prev) => [res.vital, ...prev].slice(0, 30));
      setVitalForm((f) => ({ ...f, systolic: "", diastolic: "", value: "", note: "" }));
      if (res.vital?.risk === "high") {
        push({
          variant: "emergency",
          title: "High-risk reading flagged",
          body: `${res.vital.riskReason}${
            res.guardiansAlerted ? ` · Alerted ${res.guardiansAlerted} Care Circle member(s)` : ""
          }`,
        });
      } else {
        push({
          variant: "success",
          title: "Vital recorded",
          body: `${VITAL_META[payload.type]?.label} saved.`,
        });
      }
    } catch (err) {
      push({
        variant: "emergency",
        title: "Invalid reading",
        body: err?.message || "Check the numbers entered.",
      });
    } finally {
      setSavingVital(false);
    }
  };

  const sendCheckIn = async (status = "ok") => {
    setCheckingIn(true);
    try {
      const res = await careCircleApi.checkIn({ status, note: "" });
      setCircle((c) => ({ ...c, myCheckIn: res.checkIn }));
      push({
        variant: status === "ok" ? "success" : "emergency",
        title: status === "ok" ? "Daily check-in sent" : "Help check-in sent",
        body:
          res.notifiedCount > 0
            ? `Notified ${res.notifiedCount} Care Circle member(s).`
            : "Saved! Invite family in Care Circle so they receive live updates.",
      });
    } catch (err) {
      push({ variant: "emergency", title: "Check-in failed", body: err?.message || "Try again." });
    } finally {
      setCheckingIn(false);
    }
  };

  const createDoctorSummary = async () => {
    setCreatingSummary(true);
    try {
      const res = await summaryApi.create({
        memberId,
        profile: { ...memberProfile, emergencyContacts: memberId === "self" ? contacts : [] },
        prescriptions: prescriptions.filter((p) => matchesMember(p, memberId)),
        includeVitals: true,
        memberName: activeMember?.name || memberProfile?.name || user?.name || "Patient",
      });
      const url = `${window.location.origin}/summary/${res.token}`;
      setSummaryLink(url);
      navigator.clipboard?.writeText(url).catch(() => {});
      push({
        variant: "success",
        title: "24h Doctor Summary ready",
        body: "Read-only summary link created and copied to clipboard.",
      });
    } catch (err) {
      push({
        variant: "emergency",
        title: "Could not create summary",
        body: err?.message || "Try again.",
      });
    } finally {
      setCreatingSummary(false);
    }
  };

  if (!hp) {
    return (
      <div className="mx-auto max-w-[1280px] space-y-6 px-3.5 py-6 sm:px-6 sm:py-8">
        <div className="h-14 w-72 max-w-full animate-pulse rounded-2xl bg-slate-950/[0.06] dark:bg-white/[0.06]" />
        <div className="grid grid-cols-2 gap-3 sm:gap-3.5 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="app-panel h-28 animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="app-panel h-80 animate-pulse lg:col-span-7" />
          <div className="app-panel h-80 animate-pulse lg:col-span-5" />
        </div>
      </div>
    );
  }

  const firstName =
    (activeMember?.name || memberProfile?.name || user?.name || "").split(" ")[0] || "there";
  const bmi = calcBMI(memberProfile?.heightCm, memberProfile?.weightKg);
  const bpTrend = vitals.filter((v) => v.type === "bp" && v.systolic).slice(0, 8).reverse();
  const latestBp = vitals.find((v) => v.type === "bp");
  const latestSugar = vitals.find((v) => v.type === "sugar");
  const checkedInToday = circle.myCheckIn?.at?.slice(0, 10) === todayKey;
  const totalConnections = family.length + circle.members.length;
  const dateLabel = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return (
    <div className="mx-auto max-w-[1280px] px-3.5 py-5 sm:px-6 sm:py-8 lg:py-10">
      {/* Live Network Alert Banner */}
      {recentAlerts.length > 0 && (
        <div className="app-panel mb-6 flex flex-wrap items-center justify-between gap-3 border-rose-500/30 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-rose-500/25 bg-rose-500/[0.1] text-rose-600 dark:text-rose-400">
              <Bell className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[13.5px] font-semibold text-rose-600 dark:text-rose-400">
                {recentAlerts.length} active emergency alert{recentAlerts.length > 1 ? "s" : ""}{" "}
                nearby
              </p>
              <p className="text-[12px] text-zinc-500 dark:text-zinc-400">
                Latest: {recentAlerts[0]?.victim || "Member"} · {recentAlerts[0]?.reason || "SOS"}
              </p>
            </div>
          </div>
          <Link href="/emergency#live-map" className="app-btn-danger px-4 py-1.5 text-[12px]">
            <span>Respond now</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {/* Workspace Header */}
      <PageHeader
        title={`Good care day, ${firstName}`}
        meta={
          <StatusBadge tone="neutral" mono>
            {dateLabel}
          </StatusBadge>
        }
        description={
          <>
            Blood group{" "}
            <span className="app-mono font-semibold text-rose-600 dark:text-rose-400">
              {memberProfile?.bloodGroup || "Unset"}
            </span>
            {bmi ? (
              <>
                {" · BMI "}
                <span className="app-mono font-semibold text-zinc-950 dark:text-white">
                  {bmi.value}
                </span>{" "}
                ({bmi.category})
              </>
            ) : null}
            {` · ${totalConnections} family connection${totalConnections === 1 ? "" : "s"}`}
          </>
        }
        actions={
          <>
            <button
              type="button"
              disabled={checkingIn}
              onClick={() => sendCheckIn("ok")}
              className="app-btn-primary px-4.5 py-2 text-[12.5px]"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>
                {checkedInToday
                  ? `${t("today.checkedIn", "Checked in")} (${new Date(
                      circle.myCheckIn.at
                    ).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })})`
                  : t("today.imOkay", "I'm Okay Today")}
              </span>
            </button>

            <button
              type="button"
              disabled={creatingSummary}
              onClick={createDoctorSummary}
              className="app-btn-secondary px-4 py-2 text-[12.5px]"
            >
              <Share2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <span>
                {creatingSummary
                  ? "Creating…"
                  : t("today.shareDoctor", "24h Doctor Summary")}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setCopilotOpen(true)}
              className="app-btn-accent px-4 py-2 text-[12.5px]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Ask AI</span>
            </button>

            <Link
              href={`/family/${encodeURIComponent(memberId)}`}
              className="app-btn-secondary px-4 py-2 text-[12.5px]"
            >
              <IdCard className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
              <span>Member Page</span>
            </Link>
          </>
        }
      />

      {/* Shareable Doctor Summary Banner */}
      {summaryLink && (
        <div className="app-panel mt-5 flex flex-wrap items-center justify-between gap-3 border-blue-500/25 px-5 py-3.5 text-[12.5px]">
          <div className="min-w-0">
            <span className="font-semibold text-blue-600 dark:text-blue-400">
              24h Doctor Summary:{" "}
            </span>
            <span className="app-mono break-all text-zinc-900 dark:text-zinc-100">
              {summaryLink}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(summaryLink).catch(() => {});
                push({ variant: "success", title: "Summary link copied" });
              }}
              className="app-btn-secondary px-3 py-1.5 text-[12px]"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Copy</span>
            </button>
            <a
              href={summaryLink}
              target="_blank"
              rel="noopener noreferrer"
              className="app-btn-blue px-3.5 py-1.5 text-[12px]"
            >
              <span>Open</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      )}

      {/* Profile Completeness Prompt */}
      {(!profile.bloodGroup || contacts.length === 0) && (
        <div className="app-panel mt-5 flex flex-wrap items-center justify-between gap-3 border-violet-500/20 px-4.5 py-3.5 text-[13px]">
          <div className="flex items-center gap-3 text-zinc-700 dark:text-zinc-300">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-violet-500/20 bg-violet-500/[0.08] text-violet-600 dark:text-violet-400">
              <AlertTriangle className="h-4 w-4" />
            </span>
            <span>
              Complete your Blood Group and Emergency Contacts so your Health ID QR works in
              emergencies.
            </span>
          </div>
          <Link
            href="/profile"
            className="app-btn-secondary px-3.5 py-1.5 text-[12px]"
          >
            <span>Update Health ID</span>
            <ChevronRight className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
          </Link>
        </div>
      )}

      {/* 4-Column Clinical KPI Telemetry Strip */}
      <section aria-label="Daily care summary" className="mt-5 grid grid-cols-2 gap-3 sm:mt-6 sm:gap-4 lg:grid-cols-4">
        <MetricTile
          icon={Pill}
          tone="blue"
          label="Medications Today"
          value={todayMeds.length ? `${takenCount}/${todayMeds.length}` : "0"}
          badge={todayMeds.length ? `${adherencePct}%` : "None"}
          badgeTone={adherencePct === 100 && todayMeds.length > 0 ? "blue" : "neutral"}
          progress={todayMeds.length ? adherencePct : 0}
          subtext={
            todayMeds.length
              ? `${todayMeds.length - takenCount} remaining today`
              : "Add Rx in Care Vault"
          }
        />
        <MetricTile
          icon={HeartPulse}
          tone={latestBp?.risk === "high" ? "rose" : "blue"}
          label="Blood Pressure"
          value={latestBp ? `${latestBp.systolic}/${latestBp.diastolic}` : "—"}
          unit={latestBp ? "mmHg" : ""}
          badge={
            latestBp
              ? latestBp.risk === "high"
                ? "High risk"
                : latestBp.risk === "elevated"
                ? "Elevated"
                : "Normal"
              : "No reading"
          }
          badgeTone={
            latestBp?.risk === "high"
              ? "rose"
              : latestBp?.risk === "elevated"
              ? "purple"
              : latestBp
              ? "blue"
              : "neutral"
          }
          subtext={
            latestBp?.riskReason ||
            (latestBp
              ? new Date(latestBp.recordedAt).toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                })
              : "Log reading below")
          }
        />
        <MetricTile
          icon={Activity}
          tone={latestSugar?.risk === "high" ? "rose" : "purple"}
          label="Blood Sugar"
          value={latestSugar ? `${latestSugar.value}` : "—"}
          unit={latestSugar ? latestSugar.unit || "mmol/L" : ""}
          badge={latestSugar ? latestSugar.context?.replace("_", " ") || "Logged" : "No reading"}
          badgeTone={latestSugar?.risk === "high" ? "rose" : latestSugar ? "purple" : "neutral"}
          subtext={
            latestSugar?.riskReason ||
            (latestSugar
              ? new Date(latestSugar.recordedAt).toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                })
              : "Fasting or post-meal")
          }
        />
        <MetricTile
          icon={UsersRound}
          tone="purple"
          label="Care Circle"
          value={String(circle.members.length)}
          unit="linked"
          badge={checkedInToday ? "Checked in" : "Pending"}
          badgeTone={checkedInToday ? "blue" : "purple"}
          subtext={
            family.length
              ? `+ ${family.length} dependent profile${family.length === 1 ? "" : "s"}`
              : "Invite family members"
          }
        />
      </section>

      {/* Main 12-Column Asymmetric Clinical Bento Grid */}
      <div className="mt-5 grid grid-cols-1 gap-4 sm:mt-6 sm:gap-5 lg:grid-cols-12">
        {/* Left 7 Cols: Medications + Clinical Vitals */}
        <div className="min-w-0 space-y-4 sm:space-y-5 lg:col-span-7">
          {/* Today's Medications */}
          <section className="app-panel p-4.5 sm:p-6">
            <PanelHeader
              icon={Pill}
              iconTone="blue"
              title={t("today.meds", "Today's Medications")}
              subtitle={
                todayMeds.length
                  ? `${takenCount} of ${todayMeds.length} checked off today`
                  : "Add prescriptions in Care Vault to track daily doses"
              }
              action={
                <Link
                  href="/docs"
                  className="inline-flex items-center gap-1 text-[12.5px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  <span>Care Vault</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              }
            />

            {todayMeds.length === 0 ? (
              <EmptyState
                icon={Pill}
                iconTone="blue"
                title="No scheduled medicines yet"
                description="Use the AI Prescription Scanner or manual builder in Care Vault to populate today's medication checklist."
                action={
                  <Link href="/docs" className="app-btn-primary px-4.5 py-2 text-[12.5px]">
                    Open Care Vault
                  </Link>
                }
              />
            ) : (
              <ul className="app-inset divide-y divide-black/[0.06] overflow-hidden dark:divide-white/[0.07]">
                {todayMeds.map((med) => {
                  const checked = Boolean(doseMap[med.key]);
                  const isHighlighted = highlightedMedKey && highlightedMedKey === med.key;
                  return (
                    <li
                      key={med.key}
                      className={`flex items-center justify-between gap-3 px-4 py-3 transition-colors ${
                        isHighlighted
                          ? "bg-blue-500/[0.1] ring-1 ring-inset ring-blue-500/40 dark:bg-blue-500/[0.16]"
                          : "hover:bg-white/70 dark:hover:bg-white/[0.03]"
                      }`}
                    >
                      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                        <span
                          className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border transition-colors ${
                            checked
                              ? "border-blue-600 bg-blue-600 text-white"
                              : "border-black/20 bg-white dark:border-white/20 dark:bg-white/[0.04]"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleDose(med)}
                            className="sr-only"
                          />
                          {checked && <Check className="h-3.5 w-3.5" strokeWidth={2.6} />}
                        </span>
                        <span className={checked ? "line-through opacity-55" : ""}>
                          <span className="text-[13.5px] font-semibold text-zinc-950 dark:text-white">
                            {med.name}
                          </span>
                          {med.dose && (
                            <span className="app-mono ml-2 text-[12px] text-zinc-500 dark:text-zinc-400">
                              {med.dose}
                            </span>
                          )}
                          <span className="mt-0.5 block text-[11.5px] text-zinc-500 dark:text-zinc-400">
                            {[
                              med.when,
                              med.meal,
                              med.times?.length ? `Push ${med.times.join(", ")}` : "",
                              med.rxTitle,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </span>
                      </label>
                      <StatusBadge tone={checked ? "blue" : "neutral"}>
                        {checked ? "Taken" : "Due"}
                      </StatusBadge>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Clinical Vitals Quick Log + Trend */}
          <section className="app-panel p-4.5 sm:p-6">
            <PanelHeader
              icon={Activity}
              iconTone="blue"
              title={t("today.vitals", "Clinical Vitals & Trends")}
              subtitle="High-risk readings automatically notify your connected Care Circle."
              action={
                <Link
                  href="/docs"
                  className="inline-flex items-center gap-1 text-[12.5px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  <span>Full log</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              }
            />

            {bpTrend.length >= 2 && (
              <div className="app-inset mb-4 p-4">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                  <span className="font-medium text-zinc-700 dark:text-zinc-300">
                    Recent Blood Pressure Trend
                  </span>
                  <div className="app-mono flex items-center gap-3 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-violet-500" />
                      Systolic
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-blue-500" />
                      Diastolic
                    </span>
                  </div>
                </div>
                <BpSparkline points={bpTrend} />
              </div>
            )}

            <form onSubmit={submitVital} className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
              <select
                value={vitalForm.type}
                onChange={(e) => setVitalForm((f) => ({ ...f, type: e.target.value }))}
                aria-label="Vital type"
                className="app-select sm:text-[13px]"
              >
                {Object.entries(VITAL_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>

              {vitalForm.type === "bp" ? (
                <div className="grid grid-cols-2 gap-2.5 sm:contents">
                  <input
                    type="number"
                    inputMode="numeric"
                    required
                    min="40"
                    max="280"
                    placeholder="Systolic"
                    aria-label="Systolic blood pressure (mmHg)"
                    value={vitalForm.systolic}
                    onChange={(e) => setVitalForm((f) => ({ ...f, systolic: e.target.value }))}
                    className="app-input app-mono sm:text-[13px]"
                  />
                  <input
                    type="number"
                    inputMode="numeric"
                    required
                    min="20"
                    max="180"
                    placeholder="Diastolic"
                    aria-label="Diastolic blood pressure (mmHg)"
                    value={vitalForm.diastolic}
                    onChange={(e) => setVitalForm((f) => ({ ...f, diastolic: e.target.value }))}
                    className="app-input app-mono sm:text-[13px]"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 sm:contents">
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    required
                    placeholder={`Value (${VITAL_META[vitalForm.type]?.unit})`}
                    value={vitalForm.value}
                    onChange={(e) => setVitalForm((f) => ({ ...f, value: e.target.value }))}
                    className="app-input app-mono sm:text-[13px]"
                  />
                  <select
                    value={vitalForm.context}
                    onChange={(e) => setVitalForm((f) => ({ ...f, context: e.target.value }))}
                    aria-label="Reading context"
                    className="app-select sm:text-[13px]"
                  >
                    <option value="resting">Resting</option>
                    <option value="fasting">Fasting</option>
                    <option value="post_meal">After meal</option>
                    <option value="active">Active</option>
                  </select>
                </div>
              )}

              <button
                type="submit"
                disabled={savingVital}
                className="app-btn-blue px-4 py-2.5 text-[12.5px] sm:py-2"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{savingVital ? "Saving…" : "Log Vital"}</span>
              </button>
            </form>
          </section>
        </div>

        {/* Right 5 Cols: Care Circle + Clinical Properties */}
        <div className="min-w-0 space-y-4 sm:space-y-5 lg:col-span-5">
          {/* Care Circle Status */}
          <section className="app-panel p-4.5 sm:p-6">
            <PanelHeader
              icon={HeartPulse}
              iconTone="purple"
              title={t("today.careCircle", "Care Circle Status")}
              subtitle="Live family & caregiver daily check-ins"
              action={
                <Link
                  href="/family"
                  className="inline-flex items-center gap-1 text-[12.5px] font-medium text-violet-600 hover:underline dark:text-violet-400"
                >
                  <span>Invite</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              }
            />

            {circle.members.length === 0 ? (
              <EmptyState
                icon={UsersRound}
                iconTone="purple"
                title="No linked accounts yet"
                description="Create an invite in Family Circle so parents, children, and caregivers stay synced on check-ins and urgent alerts."
                action={
                  <Link href="/family" className="app-btn-accent px-4.5 py-2 text-[12.5px]">
                    Open Family Circle
                  </Link>
                }
              />
            ) : (
              <ul className="space-y-2">
                {circle.members.map((m) => {
                  const statusTone =
                    m.lastCheckIn?.status === "need_help"
                      ? "rose"
                      : m.lastCheckIn?.status === "ok"
                      ? "blue"
                      : m.lastCheckIn?.status === "unwell"
                      ? "purple"
                      : "neutral";
                  const statusLabel =
                    m.lastCheckIn?.status === "need_help"
                      ? "Needs Help"
                      : m.lastCheckIn?.status === "ok"
                      ? "Okay"
                      : m.lastCheckIn?.status === "unwell"
                      ? "Unwell"
                      : "Pending";
                  return (
                    <li
                      key={m.id}
                      className="app-inset flex items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-violet-600 text-[11px] font-semibold text-white">
                          {(m.name || "F").slice(0, 2).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-zinc-950 dark:text-white">
                            {m.name}
                          </p>
                          <p className="app-mono truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                            <span className="capitalize">{m.relation}</span> ·{" "}
                            {m.lastCheckIn?.at
                              ? new Date(m.lastCheckIn.at).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })
                              : "No check-in"}
                          </p>
                        </div>
                      </div>
                      <StatusBadge tone={statusTone} dot>
                        {statusLabel}
                      </StatusBadge>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="mt-4 grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
              <button
                type="button"
                disabled={checkingIn}
                onClick={() => sendCheckIn("unwell")}
                className="app-btn-secondary w-full px-3 py-2 text-[12px]"
              >
                Feeling Unwell
              </button>
              <button
                type="button"
                disabled={checkingIn}
                onClick={() => sendCheckIn("need_help")}
                className="app-btn-danger-soft w-full px-3 py-2 text-[12px]"
              >
                Request Family Help
              </button>
            </div>
          </section>

          {/* Clinical Properties Snapshot */}
          <section className="app-panel p-4.5 sm:p-6">
            <PanelHeader
              icon={ClipboardCheck}
              iconTone="blue"
              title="Clinical Properties"
              action={
                <Link
                  href="/profile"
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  <span>Edit ID</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              }
            />
            <dl className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
              <PropertyRow
                label="Blood Group"
                value={profile.bloodGroup || "Unset"}
                mono
                accent={profile.bloodGroup ? "text-rose-600 dark:text-rose-400" : ""}
              />
              <PropertyRow
                label="Allergies"
                value={
                  profile.allergies?.length ? profile.allergies.slice(0, 3).join(", ") : "None"
                }
                accent={profile.allergies?.length ? "text-rose-600 dark:text-rose-400" : ""}
              />
              <PropertyRow
                label="Conditions"
                value={
                  profile.conditions?.length ? profile.conditions.slice(0, 3).join(", ") : "None"
                }
              />
              <PropertyRow
                label="Emergency Contacts"
                value={`${contacts.length} saved`}
                mono
              />
              <PropertyRow
                label="Encrypted Sync"
                value={
                  <span className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400">
                    <ShieldCheck className="h-3.5 w-3.5" /> Active
                  </span>
                }
                mono
              />
            </dl>
          </section>
        </div>
      </div>

      {/* Full-Width 6-Column Quick Workspaces Strip */}
      <section className="app-panel mt-4 p-4.5 sm:mt-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between border-b border-black/[0.065] pb-3.5 dark:border-white/[0.07]">
          <h2 className="font-landing-headline text-[15.5px] font-semibold tracking-[-0.02em] text-zinc-950 dark:text-white">
            Workspaces
          </h2>
          <StatusBadge tone="blue" dot>
            Synced
          </StatusBadge>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6">
          {QUICK_WORKSPACES.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="app-tile app-tile-interactive group min-w-0 p-3.5 sm:p-4"
            >
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-black/[0.07] bg-white dark:border-white/[0.08] dark:bg-white/[0.04]">
                <item.Icon className={`h-4 w-4 ${item.iconTone}`} strokeWidth={1.85} />
              </span>
              <p className="mt-3 text-[13px] font-semibold text-zinc-950 transition-colors group-hover:text-blue-600 dark:text-white dark:group-hover:text-blue-400">
                {item.label}
              </p>
              <p className="mt-0.5 text-[11.5px] leading-snug text-zinc-500 dark:text-zinc-400">
                {item.desc}
              </p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

function BpSparkline({ points }) {
  const w = 320;
  const h = 76;
  const max = Math.max(160, ...points.map((p) => p.systolic || 120));
  const min = Math.min(55, ...points.map((p) => p.diastolic || 70));
  const range = Math.max(20, max - min);
  const toX = (i) => (points.length === 1 ? w / 2 : (i / (points.length - 1)) * (w - 20) + 10);
  const toY = (val) => h - 10 - ((val - min) / range) * (h - 20);

  const sysPath = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${toX(i).toFixed(1)},${toY(p.systolic).toFixed(1)}`)
    .join(" ");
  const diaPath = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${toX(i).toFixed(1)},${toY(p.diastolic).toFixed(1)}`)
    .join(" ");

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="h-20 w-full overflow-visible"
      role="img"
      aria-label="Blood pressure trend"
    >
      <line
        x1="6"
        x2={w - 6}
        y1={toY(120)}
        y2={toY(120)}
        stroke="currentColor"
        strokeOpacity="0.12"
        strokeDasharray="3 3"
      />
      <line
        x1="6"
        x2={w - 6}
        y1={toY(80)}
        y2={toY(80)}
        stroke="currentColor"
        strokeOpacity="0.12"
        strokeDasharray="3 3"
      />
      <path d={sysPath} fill="none" stroke="#8b5cf6" strokeWidth="2.2" strokeLinecap="round" />
      <path d={diaPath} fill="none" stroke="#3b82f6" strokeWidth="2.2" strokeLinecap="round" />
      {points.map((p, i) => (
        <g key={p.id || i}>
          <circle cx={toX(i)} cy={toY(p.systolic)} r="3.2" fill="#8b5cf6" />
          <circle cx={toX(i)} cy={toY(p.diastolic)} r="3.2" fill="#3b82f6" />
        </g>
      ))}
    </svg>
  );
}
