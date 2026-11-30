"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCircle2,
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
import { useAuth } from "@/lib/auth";
import { useBeaconContext } from "@/lib/beacon";
import { useActiveMember } from "@/lib/activeMember";
import { useCopilot } from "@/lib/copilot";
import { useI18n } from "@/lib/i18n";
import { careCircleApi, summaryApi, vitalsApi } from "@/lib/api";
import { useToast } from "@/lib/toast";

const VITAL_META = {
  bp: { label: "Blood Pressure", unit: "mmHg", placeholder: "120 / 80" },
  sugar: { label: "Blood Sugar", unit: "mmol/L", placeholder: "6.4" },
  spo2: { label: "Oxygen (SpO2)", unit: "%", placeholder: "98" },
  temp: { label: "Temperature", unit: "°F", placeholder: "98.6" },
  hr: { label: "Heart Rate", unit: "bpm", placeholder: "76" },
  weight: { label: "Weight", unit: "kg", placeholder: "68" },
};

const QUICK_WORKSPACES = [
  { href: "/hospitals", label: "Care Finder", desc: "Live hospitals & pharmacies", Icon: Hospital, tone: "text-primary bg-primary/10" },
  { href: "/docs", label: "Care Vault", desc: "Rx scanner & safety check", Icon: FileText, tone: "text-info bg-info/10" },
  { href: "/profile", label: "Health ID", desc: "Lock-screen & QR card", Icon: IdCard, tone: "text-success bg-success/10" },
  { href: "/community", label: "Blood Network", desc: "Urgent blood requests", Icon: Droplet, tone: "text-emergency bg-emergency/10" },
  { href: "/family", label: "Family Circle", desc: "Connected caregivers", Icon: UsersRound, tone: "text-family bg-family/10" },
  { href: "/emergency", label: "Emergency SOS", desc: "Staged beacon & 999", Icon: Siren, tone: "text-emergency bg-emergency/10" },
];

export default function DashboardPage() {
  const [profile, , hp] = useLocalState(KEYS.profile, {});
  const [contacts] = useLocalState(KEYS.emergencyContacts, []);
  const [family] = useLocalState(KEYS.family, []);
  const [prescriptions] = useLocalState(KEYS.prescriptions, []);
  const { user } = useAuth();
  const { recentAlerts } = useBeaconContext();
  const { activeMember } = useActiveMember();
  const { setOpen: setCopilotOpen } = useCopilot();
  const { t } = useI18n();
  const { push } = useToast();

  const todayKey = new Date().toISOString().slice(0, 10);

  const [vitals, setVitals] = useState([]);
  const [doseMap, setDoseMap] = useState({});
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
      vitalsApi.list({ limit: 30 }),
      vitalsApi.listDoses(todayKey),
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
  }, [user?.id, todayKey]);

  const todayMeds = useMemo(() => {
    const list = [];
    for (const rx of prescriptions) {
      for (const m of rx.medicines || []) {
        const key = `${rx.id || rx.title}:${m.id || m.name}:${m.when || ""}`;
        list.push({
          key,
          name: m.name,
          dose: m.dose || "",
          when: m.when || "",
          meal: m.meal || "",
          rxTitle: rx.title || "Prescription",
        });
      }
    }
    return list.slice(0, 12);
  }, [prescriptions]);

  const takenCount = todayMeds.filter((m) => doseMap[m.key]).length;

  const toggleDose = async (med) => {
    const nextTaken = !doseMap[med.key];
    setDoseMap((prev) => ({ ...prev, [med.key]: nextTaken }));
    try {
      await vitalsApi.logDose({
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
          body: `${res.vital.riskReason}${res.guardiansAlerted ? ` · Alerted ${res.guardiansAlerted} Care Circle member(s)` : ""}`,
        });
      } else {
        push({ variant: "success", title: "Vital recorded", body: `${VITAL_META[payload.type]?.label} saved.` });
      }
    } catch (err) {
      push({ variant: "emergency", title: "Invalid reading", body: err?.message || "Check the numbers entered." });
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
        profile: { ...profile, emergencyContacts: contacts },
        prescriptions,
        includeVitals: true,
        memberName: activeMember?.name || profile.name || user?.name || "Patient",
      });
      const url = `${window.location.origin}/summary/${res.token}`;
      setSummaryLink(url);
      navigator.clipboard?.writeText(url).catch(() => {});
      push({
        variant: "success",
        title: "24h Doctor Summary Ready",
        body: "Read-only summary link created and copied to clipboard.",
      });
    } catch (err) {
      push({ variant: "emergency", title: "Could not create summary", body: err?.message || "Try again." });
    } finally {
      setCreatingSummary(false);
    }
  };

  if (!hp) {
    return <div className="mx-auto max-w-6xl px-4 py-16 text-muted">Loading…</div>;
  }

  const firstName = (activeMember?.name || profile.name || user?.name || "").split(" ")[0] || "there";
  const bmi = calcBMI(profile.heightCm, profile.weightKg);
  const bpTrend = vitals.filter((v) => v.type === "bp" && v.systolic).slice(0, 8).reverse();
  const latestBp = vitals.find((v) => v.type === "bp");
  const latestSugar = vitals.find((v) => v.type === "sugar");

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      {/* Live Network Alert Banner */}
      {recentAlerts.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emergency/40 bg-emergency/5 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-emergency/15 text-emergency">
              <Bell className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-emergency">
                {recentAlerts.length} active emergency alert{recentAlerts.length > 1 ? "s" : ""} nearby
              </p>
              <p className="text-xs text-muted">
                Latest: {recentAlerts[0]?.victim || "Member"} · {recentAlerts[0]?.reason || "SOS"}
              </p>
            </div>
          </div>
          <Link
            href="/emergency#live-map"
            className="rounded-lg bg-emergency px-3 py-1.5 text-xs font-semibold text-white"
          >
            Respond now
          </Link>
        </div>
      )}

      {/* Header + 1-tap Check-In & Doctor Summary */}
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-6 md:flex-row md:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <span>{new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2 py-0.5 font-medium text-text">
              Viewing: {activeMember?.name || "Myself"}
            </span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
            Good care day, {firstName}
          </h1>
          <p className="mt-1 text-sm text-muted">
            Blood group <span className="font-semibold text-emergency">{profile.bloodGroup || "Unset"}</span>
            {bmi ? ` · BMI ${bmi.value} (${bmi.category})` : ""}
            {` · ${family.length + circle.members.length} family connections`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={checkingIn}
            onClick={() => sendCheckIn("ok")}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-60"
          >
            <CheckCircle2 className="h-4 w-4" />
            {circle.myCheckIn?.at?.slice(0, 10) === todayKey
              ? `${t("today.checkedIn", "Checked in")} (${new Date(circle.myCheckIn.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })})`
              : t("today.imOkay", "I'm Okay Today")}
          </button>

          <button
            type="button"
            disabled={creatingSummary}
            onClick={createDoctorSummary}
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-xs font-semibold text-text hover:border-primary/50 disabled:opacity-60"
          >
            <Share2 className="h-4 w-4 text-primary" />
            {creatingSummary ? "Creating…" : t("today.shareDoctor", "Share 24h Doctor Summary")}
          </button>

          <button
            type="button"
            onClick={() => setCopilotOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-base px-3 py-2.5 text-xs font-medium text-text hover:border-primary/50"
          >
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            Ask AI
          </button>
        </div>
      </div>

      {/* Shareable Doctor Summary Banner */}
      {summaryLink && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-xs">
          <div className="min-w-0">
            <span className="font-semibold text-primary">24h Doctor Visit Summary Link: </span>
            <span className="break-all text-text">{summaryLink}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(summaryLink)}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 font-medium hover:border-primary/50"
            >
              <Copy className="h-3 w-3" /> Copy
            </button>
            <a
              href={summaryLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1 font-semibold text-white"
            >
              Open <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      )}

      {/* Profile completeness prompt if needed */}
      {(!profile.bloodGroup || contacts.length === 0) && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/40 bg-warning/5 px-4 py-3 text-xs">
          <div className="flex items-center gap-2 text-warning">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Complete your Blood Group and Emergency Contacts so your Health ID QR works in emergencies.</span>
          </div>
          <Link href="/profile" className="font-semibold text-primary hover:underline">
            Update Health ID →
          </Link>
        </div>
      )}

      {/* Main Clinical Grid */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Left 7 cols: Medication Adherence + Clinical Vitals */}
        <div className="space-y-6 lg:col-span-7">
          {/* Today's Medications */}
          <section className="glass rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary/10 text-primary">
                  <Pill className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="font-display text-base font-semibold">
                    {t("today.meds", "Today's Medications")}
                  </h2>
                  <p className="text-xs text-muted">
                    {todayMeds.length
                      ? `${takenCount} of ${todayMeds.length} checked off today`
                      : "Add prescriptions in Care Vault to track daily doses"}
                  </p>
                </div>
              </div>
              <Link href="/docs" className="text-xs font-medium text-primary hover:underline">
                Open Care Vault →
              </Link>
            </div>

            {todayMeds.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-border bg-base p-4 text-xs text-muted">
                No scheduled medicines yet. Use the AI Prescription Scanner or manual form in{" "}
                <Link href="/docs" className="font-semibold text-primary hover:underline">
                  Care Vault
                </Link>{" "}
                to build your daily checklist.
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-border rounded-xl border border-border bg-base">
                {todayMeds.map((med) => {
                  const checked = Boolean(doseMap[med.key]);
                  return (
                    <li key={med.key} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                      <label className="flex flex-1 cursor-pointer items-center gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleDose(med)}
                          className="h-4 w-4 accent-primary"
                        />
                        <span className={checked ? "line-through opacity-60" : ""}>
                          <span className="text-sm font-medium text-text">{med.name}</span>
                          {med.dose && <span className="ml-1.5 text-xs text-muted">{med.dose}</span>}
                          <span className="block text-[11px] text-muted">
                            {[med.when, med.meal, med.rxTitle].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                      </label>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          checked ? "bg-success/10 text-success" : "bg-surface text-muted"
                        }`}
                      >
                        {checked ? "Taken" : "Due"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Clinical Vitals Quick Log + Trend */}
          <section className="glass rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-info/10 text-info">
                  <Activity className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="font-display text-base font-semibold">
                    {t("today.vitals", "Clinical Vitals & Trends")}
                  </h2>
                  <p className="text-xs text-muted">
                    High-risk readings automatically notify your Care Circle.
                  </p>
                </div>
              </div>
              <Link href="/docs" className="text-xs font-medium text-primary hover:underline">
                Full log →
              </Link>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="glass-subtle rounded-xl p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Latest BP</p>
                <p className="mt-1 font-display text-xl font-bold tabular-nums text-text">
                  {latestBp ? `${latestBp.systolic}/${latestBp.diastolic}` : "—"}
                  <span className="ml-1 text-xs font-normal text-muted">mmHg</span>
                </p>
                {latestBp?.risk === "high" && (
                  <p className="mt-1 text-[11px] font-semibold text-emergency">{latestBp.riskReason}</p>
                )}
              </div>
              <div className="glass-subtle rounded-xl p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Latest Blood Sugar</p>
                <p className="mt-1 font-display text-xl font-bold tabular-nums text-text">
                  {latestSugar ? `${latestSugar.value}` : "—"}
                  <span className="ml-1 text-xs font-normal text-muted">{latestSugar?.unit || "mmol/L"}</span>
                </p>
                {latestSugar?.risk === "high" && (
                  <p className="mt-1 text-[11px] font-semibold text-emergency">{latestSugar.riskReason}</p>
                )}
              </div>
            </div>

            {bpTrend.length >= 2 && (
              <div className="glass-subtle mt-4 rounded-xl p-3">
                <p className="mb-2 text-[11px] font-medium text-muted">Recent Systolic / Diastolic BP</p>
                <BpSparkline points={bpTrend} />
              </div>
            )}

            <form onSubmit={submitVital} className="mt-4 grid gap-2.5 sm:grid-cols-4">
              <select
                value={vitalForm.type}
                onChange={(e) => setVitalForm((f) => ({ ...f, type: e.target.value }))}
                className="rounded-lg border border-border bg-base px-2.5 py-2 text-xs font-medium text-text outline-none focus:border-primary/60"
              >
                {Object.entries(VITAL_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>

              {vitalForm.type === "bp" ? (
                <>
                  <input
                    type="number"
                    required
                    min="40"
                    max="280"
                    placeholder="Systolic (e.g. 120)"
                    value={vitalForm.systolic}
                    onChange={(e) => setVitalForm((f) => ({ ...f, systolic: e.target.value }))}
                    className="rounded-lg border border-border bg-base px-2.5 py-2 text-xs text-text outline-none focus:border-primary/60"
                  />
                  <input
                    type="number"
                    required
                    min="20"
                    max="180"
                    placeholder="Diastolic (e.g. 80)"
                    value={vitalForm.diastolic}
                    onChange={(e) => setVitalForm((f) => ({ ...f, diastolic: e.target.value }))}
                    className="rounded-lg border border-border bg-base px-2.5 py-2 text-xs text-text outline-none focus:border-primary/60"
                  />
                </>
              ) : (
                <>
                  <input
                    type="number"
                    step="0.1"
                    required
                    placeholder={`Value (${VITAL_META[vitalForm.type]?.unit})`}
                    value={vitalForm.value}
                    onChange={(e) => setVitalForm((f) => ({ ...f, value: e.target.value }))}
                    className="rounded-lg border border-border bg-base px-2.5 py-2 text-xs text-text outline-none focus:border-primary/60"
                  />
                  <select
                    value={vitalForm.context}
                    onChange={(e) => setVitalForm((f) => ({ ...f, context: e.target.value }))}
                    className="rounded-lg border border-border bg-base px-2.5 py-2 text-xs text-text outline-none focus:border-primary/60"
                  >
                    <option value="resting">Resting</option>
                    <option value="fasting">Fasting</option>
                    <option value="post_meal">After meal</option>
                    <option value="active">Active</option>
                  </select>
                </>
              )}

              <button
                type="submit"
                disabled={savingVital}
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" />
                {savingVital ? "Saving…" : "Log Vital"}
              </button>
            </form>
          </section>
        </div>

        {/* Right 5 cols: Care Circle Status + Quick Workspaces */}
        <div className="space-y-6 lg:col-span-5">
          {/* Care Circle Status */}
          <section className="glass rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-family/10 text-family">
                  <HeartPulse className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="font-display text-base font-semibold">
                    {t("today.careCircle", "Care Circle Status")}
                  </h2>
                  <p className="text-xs text-muted">Real-time family &amp; caregiver check-ins</p>
                </div>
              </div>
              <Link href="/family" className="text-xs font-medium text-primary hover:underline">
                Invite →
              </Link>
            </div>

            {circle.members.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-border bg-base p-4 text-xs text-muted">
                No linked accounts yet. Generate a Care Circle invite in{" "}
                <Link href="/family" className="font-semibold text-primary hover:underline">
                  Family
                </Link>{" "}
                so parents, children, and caregivers stay synced on check-ins and urgent alerts.
              </div>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {circle.members.map((m) => (
                  <li
                    key={m.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-base px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-text">{m.name}</p>
                      <p className="text-[11px] capitalize text-muted">
                        {m.relation} · {m.lastCheckIn?.at ? `Checked in ${new Date(m.lastCheckIn.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : "No recent check-in"}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        m.lastCheckIn?.status === "need_help"
                          ? "bg-emergency/10 text-emergency"
                          : m.lastCheckIn?.status === "ok"
                          ? "bg-success/10 text-success"
                          : "bg-surface text-muted"
                      }`}
                    >
                      {m.lastCheckIn?.status === "need_help"
                        ? "Needs Help"
                        : m.lastCheckIn?.status === "ok"
                        ? "Okay"
                        : "Pending"}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                disabled={checkingIn}
                onClick={() => sendCheckIn("unwell")}
                className="flex-1 rounded-lg border border-border bg-base px-3 py-2 text-xs font-medium text-text hover:border-warning/60"
              >
                Feeling Unwell
              </button>
              <button
                type="button"
                disabled={checkingIn}
                onClick={() => sendCheckIn("need_help")}
                className="flex-1 rounded-lg border border-emergency/30 bg-emergency/5 px-3 py-2 text-xs font-semibold text-emergency hover:bg-emergency/10"
              >
                Request Family Help
              </button>
            </div>
          </section>

          {/* Workspaces Directory */}
          <section className="glass rounded-2xl p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">Workspaces</h2>
              <span className="inline-flex items-center gap-1 text-[11px] text-success">
                <ShieldCheck className="h-3.5 w-3.5" /> Live synced
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {QUICK_WORKSPACES.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="glass-subtle group rounded-xl p-3 transition hover:border-primary/40 hover:bg-surface/80"
                >
                  <span className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${item.tone}`}>
                    <item.Icon className="h-4 w-4" />
                  </span>
                  <p className="mt-2 text-xs font-semibold text-text group-hover:text-primary">
                    {item.label}
                  </p>
                  <p className="text-[11px] text-muted">{item.desc}</p>
                </Link>
              ))}
            </div>
          </section>

          {/* Safety Snapshot */}
          <section className="glass rounded-2xl p-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-semibold text-text">
                <ClipboardCheck className="h-4 w-4 text-primary" /> Health Summary
              </span>
              <Link href="/profile" className="text-primary hover:underline">Edit</Link>
            </div>
            <p className="mt-2 text-muted">
              <span className="font-medium text-text">Allergies:</span>{" "}
              {profile.allergies?.length ? profile.allergies.join(", ") : "None recorded"}
            </p>
            <p className="mt-1 text-muted">
              <span className="font-medium text-text">Conditions:</span>{" "}
              {profile.conditions?.length ? profile.conditions.join(", ") : "None recorded"}
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

function BpSparkline({ points }) {
  const w = 280;
  const h = 64;
  const max = Math.max(160, ...points.map((p) => p.systolic || 120));
  const min = Math.min(55, ...points.map((p) => p.diastolic || 70));
  const range = Math.max(20, max - min);
  const toX = (i) => (points.length === 1 ? w / 2 : (i / (points.length - 1)) * (w - 16) + 8);
  const toY = (val) => h - 8 - ((val - min) / range) * (h - 16);

  const sysPath = points.map((p, i) => `${i === 0 ? "M" : "L"}${toX(i).toFixed(1)},${toY(p.systolic).toFixed(1)}`).join(" ");
  const diaPath = points.map((p, i) => `${i === 0 ? "M" : "L"}${toX(i).toFixed(1)},${toY(p.diastolic).toFixed(1)}`).join(" ");

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-16 w-full overflow-visible" role="img" aria-label="Blood pressure trend">
      <path d={sysPath} fill="none" stroke="#e11d48" strokeWidth="2" strokeLinecap="round" />
      <path d={diaPath} fill="none" stroke="#0d9488" strokeWidth="2" strokeLinecap="round" />
      {points.map((p, i) => (
        <g key={p.id || i}>
          <circle cx={toX(i)} cy={toY(p.systolic)} r="3" fill="#e11d48" />
          <circle cx={toX(i)} cy={toY(p.diastolic)} r="3" fill="#0d9488" />
        </g>
      ))}
    </svg>
  );
}
