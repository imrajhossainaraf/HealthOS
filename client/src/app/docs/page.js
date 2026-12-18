"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  Camera,
  ClipboardList,
  Copy,
  ExternalLink,
  FileText,
  Mail,
  Pill,
  Plus,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  X,
} from "lucide-react";
import { KEYS, useLocalState } from "@/lib/storage";
import { matchesMember, normalizeMemberId } from "@/lib/memberScope";
import { aiApi, medicalDocApi, prescriptionApi, summaryApi, vitalsApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useActiveMember } from "@/lib/activeMember";
import { useToast } from "@/lib/toast";
import {
  EmptyState,
  FormField,
  PageHeader,
  PanelHeader,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";

const WHEN = ["Morning", "Noon", "Afternoon", "Evening", "Night", "Bedtime"];
const MEAL = ["Before meal", "After meal", "With meal", "Empty stomach"];

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const today = () => new Date().toISOString().slice(0, 10);

export default function DocsPage() {
  const [tab, setTab] = useState("prescriptions");
  const [profile] = useLocalState(KEYS.profile, {});
  const [contacts] = useLocalState(KEYS.emergencyContacts, []);
  const [prescriptions, setPrescriptions, hydrated] = useLocalState(KEYS.prescriptions, []);
  const [history, setHistory] = useLocalState(KEYS.medHistory, []);
  const { user } = useAuth();
  const { activeMember, activeMemberId } = useActiveMember();
  const { push } = useToast();

  const memberId = normalizeMemberId(activeMemberId);
  const memberProfile = useMemo(
    () => (memberId === "self" ? profile : activeMember?.profile || {}),
    [memberId, profile, activeMember]
  );
  const memberPrescriptions = useMemo(
    () => prescriptions.filter((p) => matchesMember(p, memberId)),
    [prescriptions, memberId]
  );
  const memberHistory = useMemo(
    () => history.filter((h) => matchesMember(h, memberId)),
    [history, memberId]
  );

  const [summaryUrl, setSummaryUrl] = useState(null);
  const [sharingSummary, setSharingSummary] = useState(false);

  const addToHistory = (presc) => {
    const entry = {
      id: uid(),
      memberId,
      memberName: activeMember?.name || memberProfile?.name || "Myself",
      date: today(),
      problems: "",
      solutions: presc.title ? `Prescribed: ${presc.title}` : "Prescription",
      prescriptionId: presc.id,
      createdAt: new Date().toISOString(),
    };
    setHistory((h) => [entry, ...h]);
    setTab("history");
    push({
      variant: "success",
      title: "Added to history",
      body: "Edit diagnosis & visit details in Medical History.",
    });
  };

  const shareDoctorSummary = async () => {
    setSharingSummary(true);
    try {
      const res = await summaryApi.create({
        memberId,
        profile: { ...memberProfile, emergencyContacts: memberId === "self" ? contacts : [] },
        prescriptions: memberPrescriptions,
        includeVitals: true,
        memberName: activeMember?.name || memberProfile?.name || user?.name || "Patient",
      });
      const url = `${window.location.origin}/summary/${res.token}`;
      setSummaryUrl(url);
      navigator.clipboard?.writeText(url).catch(() => {});
      push({
        variant: "success",
        title: "24h Doctor Summary ready",
        body: "Read-only summary link copied to clipboard.",
      });
    } catch (err) {
      push({
        variant: "emergency",
        title: "Failed",
        body: err?.message || "Could not generate summary.",
      });
    } finally {
      setSharingSummary(false);
    }
  };

  if (!hydrated) {
    return (
      <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-8 sm:px-6">
        <div className="h-14 w-64 animate-pulse rounded-2xl bg-slate-950/[0.06] dark:bg-white/[0.06]" />
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="app-panel h-64 animate-pulse" />
          <div className="app-panel h-64 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1280px] px-3.5 py-5 sm:px-6 sm:py-7">
      <PageHeader
        title="Care Vault"
        meta={
          <StatusBadge tone="blue" mono>
            {activeMember?.name || "Myself"} · {memberPrescriptions.length} Rx saved
          </StatusBadge>
        }
        description="Prescriptions, AI Rx scanner, automated allergy & duplicate-ingredient checks, visit history, and vitals."
        actions={
          <>
            <Link
              href={`/family/${encodeURIComponent(memberId)}`}
              className="app-btn-secondary px-3.5 py-2 text-[12.5px]"
            >
              <span>Full Member Page</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              disabled={sharingSummary}
              onClick={shareDoctorSummary}
              className="app-btn-blue px-4 py-2 text-[12.5px]"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>{sharingSummary ? "Creating…" : "Share 24h Doctor Summary"}</span>
            </button>
          </>
        }
      />

      {summaryUrl && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/90 px-4 py-3 text-[12.5px] dark:border-blue-800/75 dark:bg-[#17263f]">
          <div className="min-w-0">
            <span className="font-semibold text-blue-800 dark:text-blue-300">
              24h Summary Link:{" "}
            </span>
            <span className="app-mono break-all text-slate-900 dark:text-slate-100">
              {summaryUrl}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(summaryUrl).catch(() => {});
                push({ variant: "success", title: "Summary link copied" });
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

      {/* Pill Segmented Tabs */}
      <div className="mt-6">
        <div role="tablist" aria-label="Care Vault sections" className="app-pill-tabs">
          <button
            role="tab"
            type="button"
            aria-selected={tab === "prescriptions"}
            data-active={tab === "prescriptions"}
            onClick={() => setTab("prescriptions")}
            className="app-pill-tab"
          >
            <Pill className="h-3.5 w-3.5" />
            <span>Prescriptions &amp; Safety</span>
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={tab === "history"}
            data-active={tab === "history"}
            onClick={() => setTab("history")}
            className="app-pill-tab"
          >
            <ClipboardList className="h-3.5 w-3.5" />
            <span>Medical History</span>
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={tab === "vitals"}
            data-active={tab === "vitals"}
            onClick={() => setTab("vitals")}
            className="app-pill-tab"
          >
            <Activity className="h-3.5 w-3.5" />
            <span>Vitals Log</span>
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={tab === "documents"}
            data-active={tab === "documents"}
            onClick={() => setTab("documents")}
            className="app-pill-tab"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Medical Documents</span>
          </button>
        </div>
      </div>

      <div className="mt-6">
        {tab === "prescriptions" && (
          <Prescriptions
            memberId={memberId}
            memberName={activeMember?.name || memberProfile?.name || "Myself"}
            profile={memberProfile}
            prescriptions={memberPrescriptions}
            setPrescriptions={setPrescriptions}
            onAddToHistory={addToHistory}
            push={push}
          />
        )}
        {tab === "history" && (
          <History
            memberId={memberId}
            memberName={activeMember?.name || memberProfile?.name || "Myself"}
            history={memberHistory}
            setHistory={setHistory}
            prescriptions={memberPrescriptions}
          />
        )}
        {tab === "vitals" && <VitalsLog memberId={memberId} push={push} />}
        {tab === "documents" && <MedicalDocumentsVault memberId={memberId} push={push} />}
      </div>
    </div>
  );
}

/* ================= PRESCRIPTIONS + SCANNER + SAFETY ================= */

function Prescriptions({
  memberId,
  memberName,
  profile,
  prescriptions,
  setPrescriptions,
  onAddToHistory,
  push,
}) {
  const [form, setForm] = useState({ title: "", date: today(), notes: "" });
  const [meds, setMeds] = useState([]);
  const [med, setMed] = useState({
    name: "",
    dose: "",
    when: WHEN[0],
    meal: MEAL[1],
    time: "08:00",
    times: [],
  });
  const [emailing, setEmailing] = useState(null);

  const [scanText, setScanText] = useState("");
  const [scanImage, setScanImage] = useState("");
  const [scanning, setScanning] = useState(false);

  const [safetyResult, setSafetyResult] = useState(null);
  const [checkingSafety, setCheckingSafety] = useState(false);

  const allMedNames = useMemo(() => {
    const names = [
      ...meds.map((m) => m.name),
      ...prescriptions.flatMap((p) => (p.medicines || []).map((m) => m.name)),
      ...(Array.isArray(profile.medications) ? profile.medications : []),
    ]
      .map((s) => String(s || "").trim())
      .filter(Boolean);
    return [...new Set(names)];
  }, [meds, prescriptions, profile.medications]);

  const runSafetyCheck = async (extraNames = []) => {
    const list = [...new Set([...allMedNames, ...extraNames].filter(Boolean))];
    if (list.length === 0) {
      push({ variant: "info", title: "No medicines to check", body: "Add medicines first." });
      return;
    }
    setCheckingSafety(true);
    try {
      const res = await aiApi.checkSafety({
        medicines: list,
        allergies: profile.allergies || [],
        conditions: profile.conditions || [],
      });
      setSafetyResult(res);
    } catch (err) {
      push({
        variant: "emergency",
        title: "Safety check failed",
        body: err?.message || "Try again.",
      });
    } finally {
      setCheckingSafety(false);
    }
  };

  const handleImagePick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      push({
        variant: "emergency",
        title: "Image too large",
        body: "Please choose an image under 15 MB.",
      });
      return;
    }

    try {
      const bitmap = await createImageBitmap(file);
      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(bitmap, 0, 0, width, height);
        const compressed = canvas.toDataURL("image/jpeg", 0.82);
        bitmap.close?.();
        if (compressed.length <= 3_800_000) {
          setScanImage(compressed);
          return;
        }
      }
      bitmap.close?.();
    } catch {
      /* fallback */
    }

    if (file.size > 2.8 * 1024 * 1024) {
      push({
        variant: "emergency",
        title: "Image too large",
        body: "Please upload an image under 2.8 MB.",
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setScanImage(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const runScan = async () => {
    if (!scanImage && !scanText.trim()) {
      push({
        variant: "info",
        title: "Nothing to scan",
        body: "Upload a photo or paste prescription text.",
      });
      return;
    }
    setScanning(true);
    try {
      const { prescription } = await aiApi.scanPrescription({
        ...(scanImage ? { imageDataUrl: scanImage } : {}),
        ...(scanText.trim() ? { rawText: scanText.trim() } : {}),
      });
      setForm({
        title: prescription.title || "Scanned Prescription",
        date: prescription.date || today(),
        notes: prescription.notes || "",
      });
      const extractedMeds = (prescription.medicines || []).map((m) => ({
        id: uid(),
        name: m.name,
        dose: m.dose || "",
        when: m.when || WHEN[0],
        meal: m.meal || MEAL[1],
        time: m.time || "",
      }));
      setMeds(extractedMeds);
      setScanImage("");
      setScanText("");
      push({
        variant: "success",
        title: `Extracted ${extractedMeds.length} medicine(s)`,
        body: "Review the schedule below and save your prescription.",
      });
      if (extractedMeds.length > 0) {
        runSafetyCheck(extractedMeds.map((m) => m.name));
      }
    } catch (err) {
      push({
        variant: "emergency",
        title: "Scan failed",
        body: err?.message || "Could not extract medicines.",
      });
    } finally {
      setScanning(false);
    }
  };

  const addReminderSlot = () => {
    const t = String(med.time || "").trim();
    if (!t) return;
    setMed((cur) => ({
      ...cur,
      times: cur.times.includes(t) ? cur.times : [...cur.times, t].sort(),
      time: "",
    }));
  };

  const addMed = () => {
    if (!med.name.trim()) return;
    const combinedTimes = [
      ...new Set([...(med.times || []), ...(med.time ? [med.time] : [])].filter(Boolean)),
    ].sort();
    setMeds((m) => [
      ...m,
      {
        ...med,
        id: uid(),
        name: med.name.trim(),
        time: combinedTimes[0] || "",
        times: combinedTimes,
        reminderEnabled: combinedTimes.length > 0,
      },
    ]);
    setMed({ name: "", dose: "", when: WHEN[0], meal: MEAL[1], time: "", times: [] });
  };

  const savePrescription = () => {
    if (!form.title.trim() && meds.length === 0) return;
    const presc = {
      id: uid(),
      memberId,
      memberName,
      title: form.title.trim() || "Prescription",
      date: form.date,
      notes: form.notes.trim(),
      medicines: meds,
      createdAt: new Date().toISOString(),
    };
    setPrescriptions((p) => [presc, ...p]);
    setForm({ title: "", date: today(), notes: "" });
    setMeds([]);
    push({ variant: "success", title: "Prescription saved", body: presc.title });
  };

  const remove = (id) => setPrescriptions((p) => p.filter((x) => x.id !== id));

  const emailPrescription = async (presc) => {
    setEmailing(presc.id);
    try {
      const { to } = await prescriptionApi.email(presc);
      push({ variant: "success", title: "Schedule emailed", body: `Sent to ${to}` });
    } catch (e) {
      push({
        variant: "emergency",
        title: "Could not email",
        body: e?.message || "Try again later.",
      });
    } finally {
      setEmailing(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Row: AI Rx Scanner + Safety Check */}
      <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-2">
        <section className="app-panel min-w-0 p-4.5 sm:p-6">
          <PanelHeader
            icon={Sparkles}
            iconTone="purple"
            title="AI Prescription Scanner"
            subtitle="Upload a prescription photo or paste text lines to extract medicines into your schedule."
          />

          <textarea
            rows={3}
            className="app-textarea"
            placeholder={
              "Paste prescription lines, e.g.:\nTab. Napa 500mg 1+0+1 after meal\nCap. Sergel 20mg 1+0+0 before meal"
            }
            value={scanText}
            onChange={(e) => setScanText(e.target.value)}
          />

          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <label className="app-btn-secondary cursor-pointer px-3.5 py-2 text-[12px]">
                <Camera className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                <span>{scanImage ? "Photo attached" : "Upload Rx Photo"}</span>
                <input type="file" accept="image/*" onChange={handleImagePick} className="hidden" />
              </label>
              {scanImage && (
                <button
                  type="button"
                  onClick={() => setScanImage("")}
                  className="cursor-pointer text-[12px] font-medium text-rose-600 hover:underline dark:text-rose-400"
                >
                  Remove photo
                </button>
              )}
            </div>
            <button
              type="button"
              disabled={scanning}
              onClick={runScan}
              className="app-btn-accent px-4.5 py-2 text-[12.5px]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{scanning ? "Extracting…" : "Scan & Extract"}</span>
            </button>
          </div>
        </section>

        <section className="app-panel min-w-0 p-4.5 sm:p-6">
          <PanelHeader
            icon={ShieldAlert}
            iconTone="blue"
            title="Medication Safety & Allergy Check"
            subtitle="Cross-checks saved & draft medicines against allergies, duplicate ingredients, and interactions."
            action={
              <button
                type="button"
                disabled={checkingSafety}
                onClick={() => runSafetyCheck()}
                className="app-btn-secondary px-3.5 py-1.5 text-[12px]"
              >
                {checkingSafety ? "Checking…" : `Run Check (${allMedNames.length})`}
              </button>
            }
          />

          {!safetyResult ? (
            <div className="app-inset border-dashed p-4 text-[12.5px] leading-relaxed text-zinc-600 dark:text-zinc-400">
              Run a safety verification anytime against{" "}
              <span className="font-semibold text-zinc-950 dark:text-zinc-200">
                {profile.allergies?.length
                  ? `recorded allergies (${profile.allergies.join(", ")})`
                  : "recorded allergies & chronic conditions"}
              </span>
              .
            </div>
          ) : safetyResult.warnings?.length === 0 ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-blue-500/20 bg-blue-500/[0.07] p-3.5 text-[12.5px] text-blue-800 dark:border-blue-400/25 dark:bg-blue-500/[0.12] dark:text-blue-200">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
              <span>
                No conflicts or duplicate ingredients detected across {safetyResult.checkedCount}{" "}
                medicine(s). Always confirm with your physician.
              </span>
            </div>
          ) : (
            <ul className="max-h-52 space-y-2.5 overflow-y-auto">
              {safetyResult.warnings.map((w, idx) => (
                <li
                  key={idx}
                  className={`rounded-xl border p-3.5 text-[12.5px] ${
                    w.severity === "high"
                      ? "border-rose-500/30 bg-rose-500/[0.08]"
                      : "border-violet-500/25 bg-violet-500/[0.08]"
                  }`}
                >
                  <p
                    className={`flex items-center gap-1.5 font-semibold ${
                      w.severity === "high"
                        ? "text-rose-600 dark:text-rose-300"
                        : "text-violet-700 dark:text-violet-300"
                    }`}
                  >
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>{w.title}</span>
                  </p>
                  <p className="mt-1 text-zinc-600 dark:text-zinc-300">{w.detail}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Bottom Row: Builder + Saved List */}
      <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-12">
        <section className="app-panel min-w-0 p-4.5 sm:p-6 lg:col-span-7">
          <PanelHeader
            icon={Pill}
            iconTone="blue"
            title="New Prescription"
            subtitle="Structured schedule syncs directly to your Today medication checklist."
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Title or doctor">
              <input
                className="app-input"
                placeholder="e.g. Fever — Dr. Karim"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </FormField>
            <FormField label="Date">
              <input
                type="date"
                className="app-input app-mono"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
              />
            </FormField>
          </div>

          <FormField label="Notes" hint="Optional" className="mt-3">
            <textarea
              rows={2}
              className="app-textarea"
              placeholder="Advice, diagnosis, dosage notes…"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </FormField>

          <div className="app-inset mt-4 p-4">
            <p className="mb-3 text-[13px] font-semibold text-slate-950 dark:text-white">
              Add medicine to schedule
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                className="app-input"
                placeholder="Medicine name"
                value={med.name}
                onChange={(e) => setMed({ ...med, name: e.target.value })}
              />
              <input
                className="app-input"
                placeholder="Dose (e.g. 500mg, 1 tablet)"
                value={med.dose}
                onChange={(e) => setMed({ ...med, dose: e.target.value })}
              />
              <select
                className="app-select"
                value={med.when}
                onChange={(e) => setMed({ ...med, when: e.target.value })}
              >
                {WHEN.map((w) => (
                  <option key={w}>{w}</option>
                ))}
              </select>
              <select
                className="app-select"
                value={med.meal}
                onChange={(e) => setMed({ ...med, meal: e.target.value })}
              >
                {MEAL.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
              <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
                <label className="flex min-w-0 flex-1 items-center gap-2 text-[12.5px] text-slate-600 dark:text-slate-400">
                  <Bell className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                  <span className="shrink-0">Alert time</span>
                  <input
                    type="time"
                    className="app-input app-mono min-w-[7rem] flex-1"
                    value={med.time}
                    onChange={(e) => setMed({ ...med, time: e.target.value })}
                  />
                </label>
                <button
                  type="button"
                  onClick={addReminderSlot}
                  className="app-btn-secondary shrink-0 px-3 py-2 text-[11.5px]"
                >
                  + Add time
                </button>
              </div>
              {med.times?.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 sm:col-span-2">
                  {med.times.map((slot) => (
                    <span
                      key={slot}
                      className="app-mono inline-flex items-center gap-1 rounded-full border border-blue-500/25 bg-blue-500/[0.08] px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300"
                    >
                      <Bell className="h-2.5 w-2.5" />
                      {slot}
                      <button
                        type="button"
                        onClick={() =>
                          setMed((cur) => ({
                            ...cur,
                            times: cur.times.filter((x) => x !== slot),
                          }))
                        }
                        aria-label={`Remove ${slot}`}
                        className="cursor-pointer hover:text-rose-600"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={addMed}
                className="app-btn-secondary px-4 py-2 text-[12.5px] sm:col-span-2"
              >
                <Plus className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <span>Add medicine</span>
              </button>
            </div>
            <p className="mt-2 text-[11.5px] text-zinc-500 dark:text-zinc-400">
              Selected times automatically send background Web Push &amp; Navbar reminders (skips doses already marked taken).
            </p>

            {meds.length > 0 && (
              <ul className="mt-3.5 space-y-2">
                {meds.map((m) => {
                  const slots = Array.isArray(m.times) && m.times.length ? m.times : m.time ? [m.time] : [];
                  return (
                    <li
                      key={m.id}
                      className="app-tile flex items-center justify-between gap-2 px-3.5 py-2.5 text-[13px]"
                    >
                      <span className="min-w-0">
                        <span className="font-semibold text-slate-950 dark:text-white">{m.name}</span>
                        {m.dose && (
                          <span className="app-mono ml-1.5 text-[12px] text-slate-500 dark:text-slate-400">
                            {m.dose}
                          </span>
                        )}
                        <span className="mt-0.5 block text-[11.5px] text-slate-500 dark:text-slate-400">
                          {[m.when, m.meal, slots.length ? `Push ${slots.join(", ")}` : ""]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setMeds((x) => x.filter((y) => y.id !== m.id))}
                        className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-full text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                        aria-label={`Remove ${m.name}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <button
            type="button"
            onClick={savePrescription}
            className="app-btn-primary mt-4 w-full px-5 py-2.5 text-[13px]"
          >
            Save prescription
          </button>
        </section>

        <section className="min-w-0 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-landing-headline text-[16px] font-semibold tracking-[-0.02em] text-slate-950 dark:text-white">
              Saved Prescriptions
            </h2>
            <span className="app-mono text-[11.5px] text-slate-500 dark:text-slate-400">
              {prescriptions.length} total
            </span>
          </div>

          {prescriptions.length === 0 ? (
            <EmptyState
              icon={Pill}
              iconTone="blue"
              title="No saved prescriptions"
              description="Scan a prescription photo or add one on the left to build your schedule."
            />
          ) : (
            <ul className="space-y-3">
              {prescriptions.map((p) => (
                <li key={p.id} className="app-panel p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-landing-headline text-[14.5px] font-semibold text-slate-950 dark:text-white">
                          {p.title}
                        </p>
                        {p.source === "doctor_portal" && (
                          <StatusBadge tone="blue">
                            <UserCheck className="h-3 w-3" /> Dr. {p.prescribedBy?.name || "Doctor"}
                          </StatusBadge>
                        )}
                      </div>
                      <p className="app-mono mt-0.5 text-[11.5px] text-slate-500 dark:text-slate-400">
                        {p.date} · {p.medicines.length} medicine
                        {p.medicines.length === 1 ? "" : "s"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => remove(p.id)}
                      className="grid h-7.5 w-7.5 shrink-0 cursor-pointer place-items-center rounded-full text-slate-400 transition-colors hover:bg-slate-950/[0.05] hover:text-rose-600 dark:hover:bg-white/[0.08] dark:hover:text-rose-400"
                      aria-label={`Delete ${p.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {p.medicines.length > 0 && (
                    <ul className="app-inset mt-3 divide-y divide-slate-900/[0.06] px-3 text-[12.5px] dark:divide-white/[0.06]">
                      {p.medicines.map((m) => {
                        const slots =
                          Array.isArray(m.times) && m.times.length
                            ? m.times
                            : m.time
                            ? [m.time]
                            : [];
                        return (
                          <li key={m.id} className="py-2 text-slate-600 dark:text-slate-400">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span>
                                <span className="font-semibold text-slate-950 dark:text-white">
                                  {m.name}
                                </span>
                                {m.dose && (
                                  <span className="app-mono ml-1.5 text-[11.5px]">{m.dose}</span>
                                )}
                              </span>
                              {slots.length > 0 && (
                                <span className="app-mono inline-flex items-center gap-1 rounded-full bg-blue-500/[0.1] px-2 py-0.5 text-[10.5px] font-semibold text-blue-700 dark:text-blue-300">
                                  <Bell className="h-2.5 w-2.5" />
                                  {slots.join(", ")}
                                </span>
                              )}
                            </div>
                            {(m.when || m.meal) && (
                              <span className="block text-[11.5px]">
                                {[m.when, m.meal, m.duration].filter(Boolean).join(" · ")}
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {p.notes && (
                    <p className="mt-2.5 text-[12px] text-slate-500 dark:text-slate-400">
                      {p.notes}
                    </p>
                  )}

                  <div className="mt-3.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => emailPrescription(p)}
                      disabled={emailing === p.id}
                      className="app-btn-secondary px-3 py-1.5 text-[12px]"
                    >
                      <Mail className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                      <span>{emailing === p.id ? "Sending…" : "Email schedule"}</span>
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
    </div>
  );
}

/* ================= HISTORY ================= */

function History({ memberId, memberName, history, setHistory, prescriptions }) {
  const [form, setForm] = useState({ date: today(), problems: "", solutions: "", prescriptionId: "" });

  const add = () => {
    if (!form.problems.trim() && !form.solutions.trim()) return;
    setHistory((h) => [
      { id: uid(), memberId, memberName, ...form, createdAt: new Date().toISOString() },
      ...h,
    ]);
    setForm({ date: today(), problems: "", solutions: "", prescriptionId: "" });
  };

  const remove = (id) => setHistory((h) => h.filter((x) => x.id !== id));
  const prescById = (id) => prescriptions.find((p) => p.id === id);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <section className="app-panel h-fit min-w-0 overflow-hidden p-4.5 sm:p-5 lg:col-span-5">
        <PanelHeader
          icon={ClipboardList}
          iconTone="indigo"
          band="indigo"
          title="Add Visit Entry"
          subtitle="Record symptoms, diagnosis, and link an associated prescription."
        />
        <div className="space-y-3">
          <FormField label="Date">
            <input
              type="date"
              className="app-input app-mono"
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
            />
          </FormField>
          <FormField label="Problem or symptoms">
            <textarea
              rows={2}
              className="app-textarea"
              placeholder="e.g. High fever, body ache for 3 days"
              value={form.problems}
              onChange={(e) => setForm({ ...form, problems: e.target.value })}
            />
          </FormField>
          <FormField label="Solution or doctor notes">
            <textarea
              rows={2}
              className="app-textarea"
              placeholder="e.g. Rest, fluids, paracetamol"
              value={form.solutions}
              onChange={(e) => setForm({ ...form, solutions: e.target.value })}
            />
          </FormField>
          <FormField label="Link a prescription">
            <select
              className="app-select"
              value={form.prescriptionId}
              onChange={(e) => setForm({ ...form, prescriptionId: e.target.value })}
            >
              <option value="">None</option>
              {prescriptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.date})
                </option>
              ))}
            </select>
          </FormField>
          <button
            type="button"
            onClick={add}
            className="app-btn-indigo mt-1 w-full px-5 py-2.5 text-[13px]"
          >
            Save entry
          </button>
        </div>
      </section>

      <section className="min-w-0 lg:col-span-7">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-landing-headline text-[16px] font-semibold tracking-[-0.02em] text-slate-950 dark:text-white">
            Medical History
          </h2>
          <span className="app-mono text-[11.5px] text-slate-500 dark:text-slate-400">
            {history.length} entries
          </span>
        </div>

        {history.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="No medical history yet"
            description='Add a visit entry on the left, or click "Add to history" from any saved prescription.'
          />
        ) : (
          <ul className="space-y-3">
            {history.map((h) => {
              const presc = prescById(h.prescriptionId);
              return (
                <li key={h.id} className="app-panel p-4">
                  <div className="flex items-start justify-between gap-2">
                    <StatusBadge tone="teal" mono>
                      {h.date}
                    </StatusBadge>
                    <button
                      type="button"
                      onClick={() => remove(h.id)}
                      className="grid h-7.5 w-7.5 cursor-pointer place-items-center rounded-full text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                      aria-label="Delete entry"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {h.problems && (
                    <p className="mt-2.5 text-[13.5px] text-slate-900 dark:text-slate-100">
                      <span className="font-medium text-slate-500 dark:text-slate-400">
                        Problem:{" "}
                      </span>
                      {h.problems}
                    </p>
                  )}
                  {h.solutions && (
                    <p className="mt-1 text-[13.5px] text-slate-900 dark:text-slate-100">
                      <span className="font-medium text-slate-500 dark:text-slate-400">
                        Solution:{" "}
                      </span>
                      {h.solutions}
                    </p>
                  )}
                  {presc && (
                    <div className="app-inset mt-3 border-blue-500/20 p-3 text-[12px] dark:border-blue-400/20">
                      <p className="flex items-center gap-1.5 font-semibold text-blue-600 dark:text-blue-400">
                        <Pill className="h-3.5 w-3.5" />
                        <span>{presc.title}</span>
                      </p>
                      <ul className="mt-1.5 space-y-0.5 text-slate-600 dark:text-slate-400">
                        {presc.medicines.map((m) => (
                          <li key={m.id}>
                            <span className="font-medium text-slate-900 dark:text-slate-200">
                              {m.name}
                            </span>{" "}
                            {m.dose && <span className="app-mono">· {m.dose}</span>}{" "}
                            {(m.when || m.time) &&
                              `— ${[m.when, m.meal, m.time].filter(Boolean).join(", ")}`}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ================= VITALS LOG ================= */

function VitalsLog({ memberId, push }) {
  const [vitals, setVitals] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    vitalsApi
      .list({ limit: 80, memberId })
      .then((res) => {
        if (!cancelled) setVitals(res.vitals || []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [memberId]);

  const removeVital = async (id) => {
    try {
      await vitalsApi.remove(id);
      setVitals((prev) => prev.filter((v) => v.id !== id));
    } catch {
      push({ variant: "emergency", title: "Delete failed", body: "Could not delete reading." });
    }
  };

  return (
    <section className="app-panel overflow-hidden p-5">
      <PanelHeader
        icon={Activity}
        iconTone="blue"
        band="blue"
        title="Clinical Vitals Log"
        subtitle="Full history of blood pressure, blood sugar, SpO2, temperature, heart rate, and weight."
        action={
          <StatusBadge tone="blue" mono>
            {vitals.length} readings
          </StatusBadge>
        }
      />

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="app-inset h-14 animate-pulse" />
          ))}
        </div>
      ) : vitals.length === 0 ? (
        <EmptyState
          icon={Activity}
          iconTone="blue"
          title="No vitals logged yet"
          description="Log blood pressure, sugar, SpO2, or fever readings from the Today dashboard."
        />
      ) : (
        <div className="app-inset divide-y divide-slate-200 overflow-hidden dark:divide-[#263147]">
          {vitals.map((v) => (
            <div
              key={v.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[13.5px]"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium capitalize text-slate-950 dark:text-white">
                    {v.type === "bp" ? (
                      <>
                        Blood Pressure{" "}
                        <span className="app-mono font-semibold">
                          {v.systolic}/{v.diastolic} mmHg
                        </span>
                      </>
                    ) : (
                      <>
                        {v.type}{" "}
                        <span className="app-mono font-semibold">
                          {v.value} {v.unit}
                        </span>
                      </>
                    )}
                  </p>
                  {v.risk !== "normal" && (
                    <StatusBadge tone={v.risk === "high" ? "rose" : "amber"}>
                      {v.risk}
                    </StatusBadge>
                  )}
                </div>
                <p className="app-mono mt-0.5 text-[11.5px] text-slate-500 dark:text-slate-400">
                  {new Date(v.recordedAt).toLocaleString()} · {v.context}
                  {v.note ? ` · ${v.note}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => removeVital(v.id)}
                className="grid h-7.5 w-7.5 cursor-pointer place-items-center rounded-full text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                aria-label="Delete vital reading"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/* ================= MEDICAL DOCUMENTS VAULT ================= */

const DOC_CATEGORIES = [
  "Lab Report",
  "Imaging",
  "Discharge Summary",
  "Vaccination",
  "Clinical Note",
  "Other",
];

function MedicalDocumentsVault({ memberId, push }) {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: "",
    category: DOC_CATEGORIES[0],
    date: today(),
    provider: "",
    summary: "",
    fileName: "",
    mimeType: "",
    fileDataUrl: "",
  });

  useEffect(() => {
    let cancelled = false;
    medicalDocApi
      .list({ memberId })
      .then((res) => {
        if (!cancelled) setDocs(res.documents || []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [memberId]);

  const handleFilePick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type.startsWith("image/")) {
      try {
        const bitmap = await createImageBitmap(file);
        const maxDim = 1400;
        const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
        const w = Math.max(1, Math.round(bitmap.width * scale));
        const h = Math.max(1, Math.round(bitmap.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(bitmap, 0, 0, w, h);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
          bitmap.close?.();
          if (dataUrl.length <= 2_700_000) {
            setForm((f) => ({
              ...f,
              fileName: file.name,
              mimeType: "image/jpeg",
              fileDataUrl: dataUrl,
            }));
            return;
          }
        }
        bitmap.close?.();
      } catch {
        /* fallback */
      }
    }

    if (file.type !== "application/pdf" && !file.type.startsWith("image/")) {
      push({ variant: "emergency", title: "Unsupported file", body: "Upload a JPEG, PNG, WebP, or PDF file." });
      return;
    }
    if (file.size > 1.9 * 1024 * 1024) {
      push({ variant: "emergency", title: "File too large", body: "Please upload a file under 1.9 MB." });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setForm((f) => ({
          ...f,
          fileName: file.name,
          mimeType: file.type,
          fileDataUrl: reader.result,
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setSaving(true);
    try {
      const res = await medicalDocApi.create({
        ...form,
        memberId,
        title: form.title.trim(),
        provider: form.provider.trim(),
        summary: form.summary.trim(),
      });
      setDocs((prev) => [res.document, ...prev]);
      setForm({
        title: "",
        category: DOC_CATEGORIES[0],
        date: today(),
        provider: "",
        summary: "",
        fileName: "",
        mimeType: "",
        fileDataUrl: "",
      });
      push({
        variant: "success",
        title: "Medical document saved",
        body: "Available in your Care Vault, QR Health Card, and Doctor Portal.",
      });
    } catch (err) {
      push({ variant: "emergency", title: "Upload failed", body: err?.message || "Try again." });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await medicalDocApi.remove(id);
      setDocs((prev) => prev.filter((d) => d.id !== id));
    } catch {
      push({ variant: "emergency", title: "Delete failed", body: "Please try again." });
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <section className="app-panel min-w-0 p-4.5 sm:p-6 lg:col-span-5">
        <PanelHeader
          icon={Upload}
          iconTone="blue"
          title="Upload Medical Document"
          subtitle="Lab reports, X-rays, discharge summaries, and scans (JPEG, PNG, WebP, or PDF up to 2 MB). Visible on your QR Health Card & Doctor Portal."
        />
        <form onSubmit={handleUpload} className="space-y-3">
          <FormField label="Document Title *">
            <input
              required
              className="app-input"
              placeholder="e.g. Complete Blood Count (CBC)"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            />
          </FormField>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Category">
              <select
                className="app-select"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              >
                {DOC_CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Record Date">
              <input
                type="date"
                className="app-input app-mono"
                value={form.date}
                onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
              />
            </FormField>
          </div>
          <FormField label="Hospital / Lab / Clinician" hint="Optional">
            <input
              className="app-input"
              placeholder="e.g. Popular Diagnostic Centre"
              value={form.provider}
              onChange={(e) => setForm((f) => ({ ...f, provider: e.target.value }))}
            />
          </FormField>
          <FormField label="Key Findings / Summary" hint="Optional">
            <textarea
              rows={2}
              className="app-textarea"
              placeholder="e.g. Hb 13.8 g/dL, normal WBC & platelets"
              value={form.summary}
              onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
            />
          </FormField>
          <div className="flex flex-wrap items-center gap-2">
            <label className="app-btn-secondary max-w-full cursor-pointer px-3.5 py-2 text-[12px]">
              <FileText className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
              <span className="truncate">{form.fileName ? `Attached: ${form.fileName}` : "Attach Image / PDF"}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={handleFilePick}
                className="hidden"
              />
            </label>
            {form.fileName && (
              <button
                type="button"
                onClick={() =>
                  setForm((f) => ({ ...f, fileName: "", mimeType: "", fileDataUrl: "" }))
                }
                className="cursor-pointer text-[12px] text-rose-600 hover:underline"
              >
                Remove
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={saving}
            className="app-btn-primary w-full px-5 py-2.5 text-[13px]"
          >
            <Upload className="h-4 w-4" />
            <span>{saving ? "Uploading…" : "Save to Medical Vault"}</span>
          </button>
        </form>
      </section>

      <section className="min-w-0 lg:col-span-7">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-landing-headline text-[16px] font-semibold tracking-[-0.02em] text-slate-950 dark:text-white">
            Saved Medical Documents
          </h2>
          <span className="app-mono text-[11.5px] text-slate-500 dark:text-slate-400">
            {docs.length} saved
          </span>
        </div>

        {loading ? (
          <div className="app-panel h-48 animate-pulse" />
        ) : docs.length === 0 ? (
          <EmptyState
            icon={FileText}
            iconTone="blue"
            title="No medical documents yet"
            description="Upload lab reports, imaging results, or discharge summaries so doctors and emergency responders can access them from your QR Health Card."
          />
        ) : (
          <ul className="space-y-3">
            {docs.map((doc) => (
              <li key={doc.id} className="app-panel flex flex-wrap items-start justify-between gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-slate-950 dark:text-white">{doc.title}</p>
                    <StatusBadge tone="blue">{doc.category}</StatusBadge>
                  </div>
                  <p className="app-mono mt-0.5 text-[11.5px] text-slate-500 dark:text-slate-400">
                    {[doc.date, doc.provider].filter(Boolean).join(" · ")}
                  </p>
                  {doc.summary && (
                    <p className="mt-1.5 text-[12.5px] text-slate-600 dark:text-slate-300">
                      {doc.summary}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {doc.hasFile && (
                    <a
                      href={`/api/medical-documents/${encodeURIComponent(doc.id)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="app-btn-secondary px-3 py-1.5 text-[12px]"
                    >
                      <span>View File</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(doc.id)}
                    aria-label={`Delete ${doc.title}`}
                    className="grid h-8 w-8 cursor-pointer place-items-center rounded-full text-slate-400 hover:bg-rose-500/10 hover:text-rose-600"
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
  );
}
