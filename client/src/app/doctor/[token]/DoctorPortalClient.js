"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  FileText,
  KeyRound,
  Lock,
  LogOut,
  Phone,
  Pill,
  Plus,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Trash2,
  UserCheck,
} from "lucide-react";
import { doctorPortalApi } from "@/lib/api";
import {
  FormField,
  PublicCardShell,
  SpecularTopLine,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";

const WHEN_OPTS = ["1+0+1 (Morning & Night)", "1+1+1 (3x Daily)", "1+0+0 (Morning)", "0+0+1 (Night)", "0+1+0 (Noon)", "As needed"];
const MEAL_OPTS = ["After meal", "Before meal", "With meal", "Anytime"];
const VITAL_LABELS = {
  bp: "Blood Pressure",
  sugar: "Blood Sugar",
  spo2: "SpO2",
  temp: "Temp",
  hr: "Heart Rate",
  weight: "Weight",
};

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export default function DoctorPortalClient({
  token,
  patientSummary,
  initialAuthorized = false,
  initialDoctor = null,
  initialRecord = null,
}) {
  const [authorized, setAuthorized] = useState(initialAuthorized);
  const [doctor, setDoctor] = useState(initialDoctor);
  const [record, setRecord] = useState(initialRecord);

  // Auth gate form
  const [authForm, setAuthForm] = useState({
    doctorName: "",
    doctorRegNo: "",
    doctorClinic: "",
    doctorSpecialty: "",
    password: "",
  });
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");

  // Prescription composer form (append-only)
  const [rxForm, setRxForm] = useState({
    title: "",
    diagnosis: "",
    date: todayIso(),
    followUpDate: "",
    notes: "",
    addToHistory: true,
  });
  const [medDraft, setMedDraft] = useState({
    name: "",
    dose: "",
    when: WHEN_OPTS[0],
    meal: MEAL_OPTS[0],
    duration: "7 days",
    time: "08:00",
  });
  const [medicines, setMedicines] = useState([]);
  const [savingRx, setSavingRx] = useState(false);
  const [rxMsg, setRxMsg] = useState(null);
  const [safety, setSafety] = useState(null);
  const [checkingSafety, setCheckingSafety] = useState(false);

  const handleUnlock = async (e) => {
    e.preventDefault();
    setAuthError("");
    setAuthBusy(true);
    try {
      await doctorPortalApi.auth(token, authForm);
      const data = await doctorPortalApi.records(token);
      setDoctor(data.doctor);
      setRecord(data.record);
      setAuthorized(true);
      setAuthForm((f) => ({ ...f, password: "" }));
    } catch (err) {
      setAuthError(err?.message || "Authorization failed. Verify the exact password.");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleEndSession = async () => {
    await doctorPortalApi.logout(token).catch(() => {});
    setAuthorized(false);
    setDoctor(null);
    setRecord(null);
  };

  const addMedicine = () => {
    if (!medDraft.name.trim()) return;
    setMedicines((list) => [
      ...list,
      {
        ...medDraft,
        name: medDraft.name.trim(),
        dose: medDraft.dose.trim(),
        duration: medDraft.duration.trim(),
        times: medDraft.time ? [medDraft.time] : [],
      },
    ]);
    setMedDraft({
      name: "",
      dose: "",
      when: WHEN_OPTS[0],
      meal: MEAL_OPTS[0],
      duration: "7 days",
      time: "",
    });
    setSafety(null);
  };

  const removeMedicine = (idx) => {
    setMedicines((list) => list.filter((_, i) => i !== idx));
    setSafety(null);
  };

  const runSafetyCheck = async () => {
    const names = medicines.map((m) => m.name).filter(Boolean);
    if (names.length === 0) return;
    setCheckingSafety(true);
    try {
      const res = await doctorPortalApi.safetyCheck(token, names);
      setSafety(res);
    } catch (err) {
      setRxMsg({ tone: "error", text: err?.message || "Safety check failed." });
    } finally {
      setCheckingSafety(false);
    }
  };

  const submitPrescription = async (e) => {
    e.preventDefault();
    if (!rxForm.title.trim()) {
      setRxMsg({ tone: "error", text: "Enter a prescription title or diagnosis." });
      return;
    }
    if (medicines.length === 0) {
      setRxMsg({ tone: "error", text: "Add at least one medicine before saving." });
      return;
    }
    setSavingRx(true);
    setRxMsg(null);
    try {
      const res = await doctorPortalApi.createPrescription(token, {
        ...rxForm,
        title: rxForm.title.trim(),
        diagnosis: rxForm.diagnosis.trim(),
        notes: rxForm.notes.trim(),
        medicines,
      });
      setSafety(res.safety || null);
      // Reload full record so the new prescription immediately appears in previous prescriptions
      const refreshed = await doctorPortalApi.records(token);
      setRecord(refreshed.record);
      setRxForm({
        title: "",
        diagnosis: "",
        date: todayIso(),
        followUpDate: "",
        notes: "",
        addToHistory: true,
      });
      setMedicines([]);
      setRxMsg({
        tone: "success",
        text: "Prescription saved to patient's HealthORE record and immediately visible on their QR Health Card.",
      });
    } catch (err) {
      setRxMsg({ tone: "error", text: err?.message || "Could not save prescription." });
    } finally {
      setSavingRx(false);
    }
  };

  /* ---------------- STEP 1: AUTHORIZATION GATE ---------------- */
  if (!authorized || !record) {
    return (
      <PublicCardShell maxWidth="max-w-lg">
        <div className="app-panel-elevated relative overflow-hidden p-5 sm:p-8">
          <SpecularTopLine tone="blue" />
          <div className="flex items-center justify-between gap-2">
            <Link
              href={`/u/${encodeURIComponent(token)}`}
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Emergency QR Card</span>
            </Link>
            <StatusBadge tone="blue" dot>
              No Account Required
            </StatusBadge>
          </div>

          <div className="mt-5 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-blue-500/25 bg-blue-500/[0.1] text-blue-600 dark:text-blue-400">
              <Stethoscope className="h-6 w-6" />
            </span>
            <h1 className="mt-3 font-landing-headline text-[22px] font-semibold tracking-[-0.025em] text-zinc-950 dark:text-white">
              HealthORE Doctor Portal
            </h1>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-zinc-500 dark:text-zinc-400">
              Authorize access for{" "}
              <strong className="text-zinc-950 dark:text-white">{patientSummary.name}</strong>
              {patientSummary.bloodGroup ? ` (${patientSummary.bloodGroup})` : ""} using the exact
              patient-authorized password.
            </p>
          </div>

          <form onSubmit={handleUnlock} className="mt-6 space-y-3.5">
            <FormField label="Doctor Full Name *">
              <input
                required
                className="app-input"
                placeholder="e.g. Dr. Farhana Rahman"
                value={authForm.doctorName}
                onChange={(e) => setAuthForm((f) => ({ ...f, doctorName: e.target.value }))}
              />
            </FormField>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Registration / License No." hint="Optional">
                <input
                  className="app-input app-mono"
                  placeholder="e.g. BMDC-A-48219"
                  value={authForm.doctorRegNo}
                  onChange={(e) => setAuthForm((f) => ({ ...f, doctorRegNo: e.target.value }))}
                />
              </FormField>
              <FormField label="Specialty" hint="Optional">
                <input
                  className="app-input"
                  placeholder="e.g. Internal Medicine"
                  value={authForm.doctorSpecialty}
                  onChange={(e) => setAuthForm((f) => ({ ...f, doctorSpecialty: e.target.value }))}
                />
              </FormField>
            </div>

            <FormField label="Hospital / Clinic Name" hint="Optional">
              <input
                className="app-input"
                placeholder="e.g. Evercare Hospital, Dhaka"
                value={authForm.doctorClinic}
                onChange={(e) => setAuthForm((f) => ({ ...f, doctorClinic: e.target.value }))}
              />
            </FormField>

            <FormField label="Patient-Authorized Doctor Password *">
              <input
                type="password"
                required
                autoComplete="off"
                className="app-input app-mono"
                placeholder="Enter exact password provided by patient"
                value={authForm.password}
                onChange={(e) => setAuthForm((f) => ({ ...f, password: e.target.value }))}
              />
            </FormField>

            {authError && (
              <p className="flex items-center gap-1.5 rounded-xl border border-rose-500/25 bg-rose-500/[0.08] px-3 py-2 text-[12.5px] font-medium text-rose-700 dark:text-rose-300">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{authError}</span>
              </p>
            )}

            <button
              type="submit"
              disabled={authBusy}
              className="app-btn-primary w-full px-5 py-3 text-[13.5px]"
            >
              <KeyRound className="h-4 w-4" />
              <span>{authBusy ? "Verifying…" : "Unlock Patient Records & Prescription Pad"}</span>
            </button>
          </form>

          <div className="app-inset mt-5 space-y-1 p-3.5 text-[11.5px] text-zinc-500 dark:text-zinc-400">
            <p className="font-semibold text-zinc-700 dark:text-zinc-200">
              Doctor Portal Security &amp; Permissions
            </p>
            <p>• Full read access to history, allergies, vitals, documents, and previous Rx.</p>
            <p>• Write new prescriptions directly into the patient&apos;s digital record.</p>
            <p>• Modifying or deleting existing patient records is strictly prohibited.</p>
          </div>
        </div>
      </PublicCardShell>
    );
  }

  /* ---------------- STEP 2: AUTHORIZED CLINICAL WORKSPACE ---------------- */
  const latestVitalsList = Object.values(record.latestVitals || {});

  return (
    <div className="mx-auto max-w-[1320px] px-4 py-7 sm:px-6">
      {/* Top Clinical Session Bar */}
      <div className="no-print app-panel-elevated relative mb-6 overflow-hidden px-5 py-4">
        <SpecularTopLine tone="blue" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-600 text-white">
              <Stethoscope className="h-5 w-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-landing-headline text-[18px] font-semibold text-zinc-950 dark:text-white">
                  Doctor Direct Portal · {record.name}
                </h1>
                <StatusBadge tone="emerald" dot>
                  Authorized Session
                </StatusBadge>
              </div>
              <p className="text-[12px] text-zinc-500 dark:text-zinc-400">
                Signed in as <strong>Dr. {doctor?.name}</strong>
                {doctor?.specialty ? ` · ${doctor.specialty}` : ""}
                {doctor?.clinic ? ` · ${doctor.clinic}` : ""}
                {doctor?.regNo ? ` · Reg ${doctor.regNo}` : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/u/${encodeURIComponent(token)}`}
              className="app-btn-secondary px-3.5 py-1.5 text-[12px]"
            >
              <span>Public QR Card</span>
            </Link>
            <button
              type="button"
              onClick={() => window.print()}
              className="app-btn-secondary px-3.5 py-1.5 text-[12px]"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={handleEndSession}
              className="app-btn-danger-soft px-3.5 py-1.5 text-[12px]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>End Session</span>
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT 7 COLS: READ-ONLY COMPREHENSIVE PATIENT RECORD */}
        <div className="min-w-0 space-y-5 lg:col-span-7">
          {/* Patient Identity + Warnings + Allergies */}
          <section className="app-panel p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.07] pb-4 dark:border-white/[0.08]">
              <div className="flex items-center gap-3">
                {record.photoDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={record.photoDataUrl}
                    alt={record.name}
                    className="h-14 w-14 rounded-2xl border border-black/10 object-cover"
                  />
                ) : (
                  <span className="grid h-14 w-14 place-items-center rounded-2xl bg-violet-600 font-landing-headline text-[18px] font-bold text-white">
                    {(record.name || "P").slice(0, 2).toUpperCase()}
                  </span>
                )}
                <div>
                  <p className="font-landing-headline text-[18px] font-semibold text-zinc-950 dark:text-white">
                    {record.name}
                  </p>
                  <p className="text-[12.5px] text-zinc-500 dark:text-zinc-400">
                    {[
                      record.age != null ? `${record.age} yrs` : null,
                      record.gender || null,
                      record.phone || null,
                      record.bmi ? `BMI ${record.bmi.value} (${record.bmi.category})` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
              </div>
              {record.bloodGroup && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-600 px-3.5 py-1.5 text-center text-white">
                  <span className="block text-[9.5px] font-semibold uppercase text-rose-100">
                    Blood
                  </span>
                  <span className="app-mono text-[19px] font-bold">{record.bloodGroup}</span>
                </div>
              )}
            </div>

            {record.criticalWarnings?.length > 0 && (
              <div className="mt-4 rounded-xl border border-amber-500/35 bg-amber-500/[0.1] p-3.5">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>Critical Medical Warnings</span>
                </p>
                <p className="mt-1 text-[13px] font-semibold text-amber-950 dark:text-amber-100">
                  {record.criticalWarnings.join(" · ")}
                </p>
              </div>
            )}

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="app-tile border-rose-500/20 p-3">
                <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                  Allergies
                </p>
                <p className="mt-1 text-[13px] font-semibold text-zinc-950 dark:text-white">
                  {record.allergies?.length ? record.allergies.join(", ") : "None recorded"}
                </p>
              </div>
              <div className="app-tile p-3">
                <p className="text-[11px] font-semibold text-zinc-500">Chronic Conditions</p>
                <p className="mt-1 text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                  {record.conditions?.length ? record.conditions.join(", ") : "None recorded"}
                </p>
              </div>
              <div className="app-tile p-3">
                <p className="text-[11px] font-semibold text-zinc-500">Current Medications</p>
                <p className="mt-1 text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                  {record.medications?.length ? record.medications.join(", ") : "None recorded"}
                </p>
              </div>
            </div>
          </section>

          {/* Latest Vitals */}
          {latestVitalsList.length > 0 && (
            <section className="app-panel p-5">
              <h2 className="flex items-center gap-2 font-landing-headline text-[15px] font-semibold text-zinc-950 dark:text-white">
                <Activity className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <span>Patient Vitals</span>
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {latestVitalsList.map((v) => (
                  <div key={v.type} className="app-inset p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-zinc-500">
                        {VITAL_LABELS[v.type] || v.type}
                      </span>
                      <StatusBadge
                        tone={v.risk === "high" ? "rose" : v.risk === "elevated" ? "amber" : "emerald"}
                      >
                        {v.risk || "normal"}
                      </StatusBadge>
                    </div>
                    <p className="app-mono mt-1 text-[15px] font-bold text-zinc-950 dark:text-white">
                      {v.type === "bp" ? `${v.systolic}/${v.diastolic} mmHg` : `${v.value} ${v.unit}`}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Previous Prescriptions (Strictly Read-Only — No Edit/Delete) */}
          <section className="app-panel p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-landing-headline text-[15px] font-semibold text-zinc-950 dark:text-white">
                <Pill className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                <span>Previous Prescriptions</span>
              </h2>
              <StatusBadge tone="neutral">
                <Lock className="h-3 w-3" /> Read-Only ({record.prescriptions?.length || 0})
              </StatusBadge>
            </div>
            {!record.prescriptions?.length ? (
              <p className="mt-3 text-[13px] text-zinc-500">No previous prescriptions.</p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {record.prescriptions.map((rx, idx) => (
                  <div key={rx.id || idx} className="app-inset p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-zinc-950 dark:text-white">
                          {rx.title}
                        </span>
                        {rx.source === "doctor_portal" && (
                          <StatusBadge tone="blue">
                            <UserCheck className="h-3 w-3" /> Dr. {rx.prescribedBy?.name}
                          </StatusBadge>
                        )}
                      </div>
                      <span className="app-mono text-[11px] text-zinc-500">{rx.date}</span>
                    </div>
                    {rx.diagnosis && (
                      <p className="mt-1 text-[12px] text-zinc-600 dark:text-zinc-300">
                        Diagnosis: {rx.diagnosis}
                      </p>
                    )}
                    <ul className="mt-2 space-y-1 text-[12.5px]">
                      {(rx.medicines || []).map((m, mi) => (
                        <li key={mi} className="flex justify-between gap-2">
                          <span className="font-medium text-zinc-900 dark:text-zinc-100">
                            {m.name} {m.dose && <span className="app-mono text-zinc-500">{m.dose}</span>}
                          </span>
                          <span className="text-[11.5px] text-zinc-500">
                            {[m.when, m.meal, m.duration].filter(Boolean).join(" · ")}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {rx.notes && (
                      <p className="mt-1.5 text-[11.5px] text-zinc-500">Notes: {rx.notes}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Medical History & Medical Documents */}
          {(record.medHistory?.length > 0 || record.medicalDocuments?.length > 0) && (
            <section className="app-panel p-5">
              <h2 className="flex items-center gap-2 font-landing-headline text-[15px] font-semibold text-zinc-950 dark:text-white">
                <ClipboardList className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <span>Medical History &amp; Uploaded Documents</span>
              </h2>

              {record.medHistory?.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {record.medHistory.slice(0, 10).map((h, i) => (
                    <li key={h.id || i} className="app-inset p-3 text-[12.5px]">
                      <div className="flex justify-between gap-2">
                        <span className="font-semibold text-zinc-950 dark:text-white">
                          {h.problems || "Visit"}
                        </span>
                        <span className="app-mono text-[11px] text-zinc-500">{h.date}</span>
                      </div>
                      {h.solutions && <p className="mt-1 text-zinc-600 dark:text-zinc-300">{h.solutions}</p>}
                    </li>
                  ))}
                </ul>
              )}

              {record.medicalDocuments?.length > 0 && (
                <div className="mt-4 border-t border-black/[0.06] pt-3 dark:border-white/[0.07]">
                  <p className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold text-zinc-600 dark:text-zinc-300">
                    <FileText className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Uploaded Medical Documents</span>
                  </p>
                  <ul className="space-y-2">
                    {record.medicalDocuments.map((doc) => (
                      <li
                        key={doc.id}
                        className="app-inset flex items-center justify-between gap-2 px-3 py-2 text-[12.5px]"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-zinc-950 dark:text-white">
                            {doc.title}
                          </span>
                          <span className="ml-2 text-[11px] text-zinc-500">
                            {doc.category} {doc.date ? `· ${doc.date}` : ""}
                          </span>
                        </div>
                        {doc.hasFile && (
                          <a
                            href={`/api/users/card/${encodeURIComponent(token)}/documents/${encodeURIComponent(doc.id)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="app-btn-secondary px-2.5 py-1 text-[11.5px]"
                          >
                            <span>Open</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {/* Emergency Contacts */}
          {(record.guardian || record.contacts?.length > 0) && (
            <section className="app-panel p-5">
              <h2 className="flex items-center gap-2 font-landing-headline text-[15px] font-semibold text-zinc-950 dark:text-white">
                <Phone className="h-4 w-4 text-teal-600" />
                <span>Emergency Contacts</span>
              </h2>
              <div className="mt-2.5 space-y-1.5 text-[12.5px]">
                {record.guardian && (
                  <div className="app-inset flex justify-between px-3 py-2">
                    <span>{record.guardian.name} (Guardian)</span>
                    <span className="app-mono font-semibold">{record.guardian.phone}</span>
                  </div>
                )}
                {(record.contacts || []).map((c, i) => (
                  <div key={i} className="app-inset flex justify-between px-3 py-2">
                    <span>
                      {c.name} {c.relation ? `(${c.relation})` : ""}
                    </span>
                    <span className="app-mono font-semibold">{c.phone}</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* RIGHT 5 COLS: WRITE NEW PRESCRIPTION PAD (APPEND-ONLY) */}
        <div className="no-print min-w-0 lg:sticky lg:top-6 lg:col-span-5 lg:self-start">
          <section className="app-panel-elevated relative overflow-hidden p-5">
            <SpecularTopLine tone="blue" />
            <div className="flex items-center justify-between gap-2 border-b border-black/[0.07] pb-3.5 dark:border-white/[0.08]">
              <div>
                <h2 className="font-landing-headline text-[16.5px] font-semibold text-zinc-950 dark:text-white">
                  Write New Prescription
                </h2>
                <p className="text-[12px] text-zinc-500 dark:text-zinc-400">
                  Saved directly to patient&apos;s Care Vault &amp; QR Health Card.
                </p>
              </div>
              <StatusBadge tone="blue">Append-Only</StatusBadge>
            </div>

            <form onSubmit={submitPrescription} className="mt-4 space-y-3.5">
              <FormField label="Visit / Prescription Title *">
                <input
                  required
                  className="app-input"
                  placeholder="e.g. Acute Bronchitis Follow-up"
                  value={rxForm.title}
                  onChange={(e) => setRxForm((f) => ({ ...f, title: e.target.value }))}
                />
              </FormField>

              <FormField label="Diagnosis">
                <input
                  className="app-input"
                  placeholder="e.g. Upper respiratory tract infection"
                  value={rxForm.diagnosis}
                  onChange={(e) => setRxForm((f) => ({ ...f, diagnosis: e.target.value }))}
                />
              </FormField>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Date">
                  <input
                    type="date"
                    className="app-input app-mono"
                    value={rxForm.date}
                    onChange={(e) => setRxForm((f) => ({ ...f, date: e.target.value }))}
                  />
                </FormField>
                <FormField label="Follow-up Date" hint="Optional">
                  <input
                    type="date"
                    className="app-input app-mono"
                    value={rxForm.followUpDate}
                    onChange={(e) => setRxForm((f) => ({ ...f, followUpDate: e.target.value }))}
                  />
                </FormField>
              </div>

              {/* Add Medicine Sub-form */}
              <div className="app-inset p-3.5">
                <p className="mb-2.5 text-[12.5px] font-semibold text-zinc-950 dark:text-white">
                  Add Medicine
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    className="app-input"
                    placeholder="Medicine name *"
                    value={medDraft.name}
                    onChange={(e) => setMedDraft((m) => ({ ...m, name: e.target.value }))}
                  />
                  <input
                    className="app-input"
                    placeholder="Dose (e.g. 500mg)"
                    value={medDraft.dose}
                    onChange={(e) => setMedDraft((m) => ({ ...m, dose: e.target.value }))}
                  />
                  <select
                    className="app-select"
                    value={medDraft.when}
                    onChange={(e) => setMedDraft((m) => ({ ...m, when: e.target.value }))}
                  >
                    {WHEN_OPTS.map((w) => (
                      <option key={w}>{w}</option>
                    ))}
                  </select>
                  <select
                    className="app-select"
                    value={medDraft.meal}
                    onChange={(e) => setMedDraft((m) => ({ ...m, meal: e.target.value }))}
                  >
                    {MEAL_OPTS.map((ml) => (
                      <option key={ml}>{ml}</option>
                    ))}
                  </select>
                  <input
                    className="app-input"
                    placeholder="Duration (e.g. 7 days)"
                    value={medDraft.duration}
                    onChange={(e) => setMedDraft((m) => ({ ...m, duration: e.target.value }))}
                  />
                  <label className="flex items-center gap-1.5 text-[11.5px] text-zinc-500">
                    <span className="shrink-0">Alert</span>
                    <input
                      type="time"
                      className="app-input app-mono flex-1"
                      value={medDraft.time}
                      onChange={(e) => setMedDraft((m) => ({ ...m, time: e.target.value }))}
                    />
                  </label>
                </div>
                <button
                  type="button"
                  onClick={addMedicine}
                  className="app-btn-secondary mt-2.5 w-full px-3 py-1.5 text-[12px]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Medicine to Rx</span>
                </button>

                {medicines.length > 0 && (
                  <ul className="mt-3 space-y-1.5 border-t border-black/[0.07] pt-2.5 dark:border-white/[0.08]">
                    {medicines.map((m, idx) => (
                      <li
                        key={idx}
                        className="flex items-center justify-between gap-2 rounded-lg bg-white/80 px-2.5 py-1.5 text-[12px] dark:bg-white/[0.04]"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-zinc-950 dark:text-white">
                            {m.name} {m.dose}
                          </span>
                          <span className="block text-[11px] text-zinc-500">
                            {[m.when, m.meal, m.duration, m.time ? `Push ${m.time}` : ""]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeMedicine(idx)}
                          aria-label={`Remove ${m.name}`}
                          className="cursor-pointer text-zinc-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Automated Allergy & Interaction Safety Check */}
              {medicines.length > 0 && (
                <div>
                  <button
                    type="button"
                    disabled={checkingSafety}
                    onClick={runSafetyCheck}
                    className="app-btn-secondary w-full px-3.5 py-2 text-[12px]"
                  >
                    <ShieldAlert className="h-3.5 w-3.5 text-blue-600" />
                    <span>
                      {checkingSafety
                        ? "Checking allergies & interactions…"
                        : "Check Against Patient Allergies & Current Meds"}
                    </span>
                  </button>
                  {safety && (
                    <div className="mt-2">
                      {safety.warnings?.length === 0 ? (
                        <p className="flex items-center gap-1.5 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] px-3 py-2 text-[12px] text-emerald-700 dark:text-emerald-300">
                          <ShieldCheck className="h-4 w-4 shrink-0" />
                          <span>No allergy or duplicate-ingredient conflicts detected.</span>
                        </p>
                      ) : (
                        <ul className="space-y-1.5">
                          {safety.warnings.map((w, i) => (
                            <li
                              key={i}
                              className="rounded-xl border border-rose-500/30 bg-rose-500/[0.09] px-3 py-2 text-[12px] text-rose-700 dark:text-rose-200"
                            >
                              <strong>{w.title}:</strong> {w.detail}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              )}

              <FormField label="Clinical Advice / Notes" hint="Optional">
                <textarea
                  rows={2}
                  className="app-textarea"
                  placeholder="Rest, hydration, lab tests, red-flag return precautions…"
                  value={rxForm.notes}
                  onChange={(e) => setRxForm((f) => ({ ...f, notes: e.target.value }))}
                />
              </FormField>

              <label className="flex cursor-pointer items-center gap-2 text-[12px] text-zinc-600 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={rxForm.addToHistory}
                  onChange={(e) => setRxForm((f) => ({ ...f, addToHistory: e.target.checked }))}
                />
                <span>Also append visit entry to patient&apos;s Medical History</span>
              </label>

              {rxMsg && (
                <p
                  className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-[12px] font-medium ${
                    rxMsg.tone === "success"
                      ? "border border-emerald-500/25 bg-emerald-500/[0.09] text-emerald-700 dark:text-emerald-300"
                      : "border border-rose-500/25 bg-rose-500/[0.09] text-rose-700 dark:text-rose-300"
                  }`}
                >
                  {rxMsg.tone === "success" ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                  )}
                  <span>{rxMsg.text}</span>
                </p>
              )}

              <button
                type="submit"
                disabled={savingRx}
                className="app-btn-primary w-full px-5 py-2.5 text-[13px]"
              >
                <Pill className="h-4 w-4" />
                <span>{savingRx ? "Saving Prescription…" : "Save Prescription to HealthORE"}</span>
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
