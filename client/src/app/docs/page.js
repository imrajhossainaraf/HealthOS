"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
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
  X,
} from "lucide-react";
import { KEYS, useLocalState } from "@/lib/storage";
import { aiApi, prescriptionApi, summaryApi, vitalsApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useActiveMember } from "@/lib/activeMember";
import { useToast } from "@/lib/toast";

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
  const { activeMember } = useActiveMember();
  const { push } = useToast();

  const [summaryUrl, setSummaryUrl] = useState(null);
  const [sharingSummary, setSharingSummary] = useState(false);

  const addToHistory = (presc) => {
    const entry = {
      id: uid(),
      date: today(),
      problems: "",
      solutions: presc.title ? `Prescribed: ${presc.title}` : "Prescription",
      prescriptionId: presc.id,
      createdAt: new Date().toISOString(),
    };
    setHistory((h) => [entry, ...h]);
    setTab("history");
    push({ variant: "success", title: "Added to history", body: "Edit diagnosis & visit details in History." });
  };

  const shareDoctorSummary = async () => {
    setSharingSummary(true);
    try {
      const res = await summaryApi.create({
        profile: { ...profile, emergencyContacts: contacts },
        prescriptions,
        includeVitals: true,
        memberName: activeMember?.name || profile.name || user?.name || "Patient",
      });
      const url = `${window.location.origin}/summary/${res.token}`;
      setSummaryUrl(url);
      navigator.clipboard?.writeText(url).catch(() => {});
      push({ variant: "success", title: "24h Doctor Summary ready", body: "Link copied to clipboard." });
    } catch (err) {
      push({ variant: "emergency", title: "Failed", body: err?.message || "Could not generate summary." });
    } finally {
      setSharingSummary(false);
    }
  };

  if (!hydrated) {
    return <div className="mx-auto max-w-6xl px-4 py-16 text-muted">Loading…</div>;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-primary/10 text-primary">
            <FileText className="h-6 w-6" />
          </span>
          <div>
            <h1 className="font-display text-2xl font-bold sm:text-3xl">Care Vault</h1>
            <p className="text-sm text-muted">
              Prescriptions, AI Rx scanner, medication safety checks, visit history, and vitals.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={sharingSummary}
          onClick={shareDoctorSummary}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
        >
          <Share2 className="h-4 w-4" />
          {sharingSummary ? "Creating…" : "Share 24h Doctor Summary"}
        </button>
      </div>

      {summaryUrl && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-xs">
          <span className="break-all font-medium text-text">{summaryUrl}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(summaryUrl)}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 font-medium"
            >
              <Copy className="h-3 w-3" /> Copy
            </button>
            <a
              href={summaryUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1 font-semibold text-white"
            >
              Open <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="mt-6 inline-flex flex-wrap rounded-xl border border-border bg-surface p-1">
        <TabBtn active={tab === "prescriptions"} onClick={() => setTab("prescriptions")} icon={Pill}>
          Prescriptions &amp; Safety
        </TabBtn>
        <TabBtn active={tab === "history"} onClick={() => setTab("history")} icon={ClipboardList}>
          Medical History
        </TabBtn>
        <TabBtn active={tab === "vitals"} onClick={() => setTab("vitals")} icon={Activity}>
          Vitals Log
        </TabBtn>
      </div>

      <div className="mt-6">
        {tab === "prescriptions" && (
          <Prescriptions
            profile={profile}
            prescriptions={prescriptions}
            setPrescriptions={setPrescriptions}
            onAddToHistory={addToHistory}
            push={push}
          />
        )}
        {tab === "history" && (
          <History
            history={history}
            setHistory={setHistory}
            prescriptions={prescriptions}
          />
        )}
        {tab === "vitals" && <VitalsLog push={push} />}
      </div>
    </div>
  );
}

/* ================= PRESCRIPTIONS + SCANNER + SAFETY ================= */

function Prescriptions({ profile, prescriptions, setPrescriptions, onAddToHistory, push }) {
  const [form, setForm] = useState({ title: "", date: today(), notes: "" });
  const [meds, setMeds] = useState([]);
  const [med, setMed] = useState({ name: "", dose: "", when: WHEN[0], meal: MEAL[1], time: "" });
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
      push({ variant: "emergency", title: "Safety check failed", body: err?.message || "Try again." });
    } finally {
      setCheckingSafety(false);
    }
  };

  const handleImagePick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      push({ variant: "emergency", title: "Image too large", body: "Please choose an image under 15 MB." });
      return;
    }

    // Resize & JPEG-compress client-side (max 1600px, quality 0.82) so uploads
    // stay fast on mobile networks and safely under Vercel's 4.5 MB body limit.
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
      /* fall through to FileReader fallback for older browsers */
    }

    if (file.size > 2.8 * 1024 * 1024) {
      push({ variant: "emergency", title: "Image too large", body: "Please upload an image under 2.8 MB." });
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
      push({ variant: "info", title: "Nothing to scan", body: "Upload a photo or paste prescription text." });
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
      push({ variant: "emergency", title: "Scan failed", body: err?.message || "Could not extract medicines." });
    } finally {
      setScanning(false);
    }
  };

  const addMed = () => {
    if (!med.name.trim()) return;
    setMeds((m) => [...m, { ...med, id: uid(), name: med.name.trim() }]);
    setMed({ name: "", dose: "", when: WHEN[0], meal: MEAL[1], time: "" });
  };

  const savePrescription = () => {
    if (!form.title.trim() && meds.length === 0) return;
    const presc = {
      id: uid(),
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
      push({ variant: "emergency", title: "Couldn’t email", body: e?.message || "Try again later." });
    } finally {
      setEmailing(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Safety Check + AI Rx Scanner Row */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-surface p-5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            <h2 className="font-display text-base font-semibold">AI Prescription Scanner</h2>
          </div>
          <p className="mt-1 text-xs text-muted">
            Upload a prescription photo or paste prescription text to extract medicines automatically.
          </p>
          <textarea
            rows={3}
            className={`${inp} mt-3`}
            placeholder="Paste prescription lines, e.g.:&#10;Tab. Napa 500mg 1+0+1 after meal&#10;Cap. Sergel 20mg 1+0+0 before meal"
            value={scanText}
            onChange={(e) => setScanText(e.target.value)}
          />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-base px-3 py-2 text-xs font-medium hover:border-primary/50">
              <Camera className="h-3.5 w-3.5 text-primary" />
              {scanImage ? "Photo attached" : "Upload Rx Photo"}
              <input type="file" accept="image/*" onChange={handleImagePick} className="hidden" />
            </label>
            {scanImage && (
              <button
                type="button"
                onClick={() => setScanImage("")}
                className="text-xs text-emergency hover:underline"
              >
                Remove photo
              </button>
            )}
            <button
              type="button"
              disabled={scanning}
              onClick={runScan}
              className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {scanning ? "Extracting…" : "Scan & Extract"}
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-surface p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-warning" />
              <h2 className="font-display text-base font-semibold">Medication Safety &amp; Allergy Check</h2>
            </div>
            <button
              type="button"
              disabled={checkingSafety}
              onClick={() => runSafetyCheck()}
              className="rounded-lg border border-border bg-base px-3 py-1.5 text-xs font-semibold hover:border-primary/50 disabled:opacity-50"
            >
              {checkingSafety ? "Checking…" : `Run Check (${allMedNames.length})`}
            </button>
          </div>
          <p className="mt-1 text-xs text-muted">
            Cross-checks saved &amp; draft medicines against allergies, duplicate ingredients, and interactions.
          </p>

          {!safetyResult ? (
            <div className="mt-4 rounded-xl border border-dashed border-border bg-base p-4 text-xs text-muted">
              Click <b>Run Check</b> anytime to verify your prescriptions against{" "}
              {profile.allergies?.length ? `allergies (${profile.allergies.join(", ")})` : "recorded allergies & conditions"}.
            </div>
          ) : safetyResult.warnings?.length === 0 ? (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-success/30 bg-success/5 p-3.5 text-xs text-success">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>No conflicts or duplicate ingredients detected across {safetyResult.checkedCount} medicine(s). Always confirm with your doctor.</span>
            </div>
          ) : (
            <ul className="mt-3 max-h-48 space-y-2 overflow-y-auto">
              {safetyResult.warnings.map((w, idx) => (
                <li
                  key={idx}
                  className={`rounded-xl border p-3 text-xs ${
                    w.severity === "high"
                      ? "border-emergency/40 bg-emergency/5"
                      : "border-warning/40 bg-warning/5"
                  }`}
                >
                  <p className={`flex items-center gap-1.5 font-semibold ${w.severity === "high" ? "text-emergency" : "text-warning"}`}>
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    {w.title}
                  </p>
                  <p className="mt-1 text-muted">{w.detail}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Editor + Saved List */}
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <section className="glass rounded-2xl p-5">
          <h2 className="mb-4 font-display text-lg font-semibold">New prescription</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Title / Doctor">
              <input className={inp} placeholder="e.g. Fever — Dr. Karim" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </Field>
            <Field label="Date">
              <input type="date" className={inp} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </Field>
          </div>
          <Field label="Notes (optional)" className="mt-3">
            <textarea rows={2} className={inp} placeholder="Advice, diagnosis, dosage notes…" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>

          <div className="mt-4 rounded-xl border border-border bg-surface p-4">
            <p className="mb-2 text-sm font-semibold">Add medicine</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <input className={inp} placeholder="Medicine name" value={med.name} onChange={(e) => setMed({ ...med, name: e.target.value })} />
              <input className={inp} placeholder="Dose (e.g. 1 tablet, 500mg)" value={med.dose} onChange={(e) => setMed({ ...med, dose: e.target.value })} />
              <select className={inp} value={med.when} onChange={(e) => setMed({ ...med, when: e.target.value })}>
                {WHEN.map((w) => <option key={w}>{w}</option>)}
              </select>
              <select className={inp} value={med.meal} onChange={(e) => setMed({ ...med, meal: e.target.value })}>
                {MEAL.map((m) => <option key={m}>{m}</option>)}
              </select>
              <label className="flex items-center gap-2 text-sm text-muted">
                Reminder time
                <input type="time" className={`${inp} flex-1`} value={med.time} onChange={(e) => setMed({ ...med, time: e.target.value })} />
              </label>
              <button type="button" onClick={addMed} className="flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white">
                <Plus className="h-4 w-4" /> Add medicine
              </button>
            </div>

            {meds.length > 0 && (
              <ul className="mt-3 space-y-1.5">
                {meds.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm">
                    <span className="min-w-0">
                      <Pill className="mr-1.5 inline h-3.5 w-3.5 text-primary" />
                      <b>{m.name}</b> {m.dose && <span className="text-muted">· {m.dose}</span>}
                      <span className="block text-xs text-muted">{[m.when, m.meal, m.time].filter(Boolean).join(" · ")}</span>
                    </span>
                    <button type="button" onClick={() => setMeds((x) => x.filter((y) => y.id !== m.id))} className="text-muted hover:text-emergency" aria-label="Remove">
                      <X className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button type="button" onClick={savePrescription} className="mt-4 w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white">
            Save prescription
          </button>
        </section>

        <section>
          <h2 className="mb-3 font-display text-lg font-semibold">Saved prescriptions</h2>
          {prescriptions.length === 0 ? (
            <p className="glass rounded-2xl p-5 text-sm text-muted">No prescriptions yet. Scan or create one on the left.</p>
          ) : (
            <ul className="space-y-3">
              {prescriptions.map((p) => (
                <li key={p.id} className="glass rounded-2xl p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-display font-semibold">{p.title}</p>
                      <p className="text-xs text-muted">{p.date} · {p.medicines.length} medicine{p.medicines.length === 1 ? "" : "s"}</p>
                    </div>
                    <button type="button" onClick={() => remove(p.id)} className="text-muted hover:text-emergency" aria-label="Delete">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  {p.medicines.length > 0 && (
                    <ul className="mt-2 space-y-1 text-sm">
                      {p.medicines.map((m) => (
                        <li key={m.id} className="text-muted">
                          <b className="text-text">{m.name}</b> {m.dose && `· ${m.dose}`} {(m.when || m.time) && `— ${[m.when, m.meal, m.time].filter(Boolean).join(", ")}`}
                        </li>
                      ))}
                    </ul>
                  )}
                  {p.notes && <p className="mt-2 text-xs text-muted">{p.notes}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={() => emailPrescription(p)} disabled={emailing === p.id} className="flex items-center gap-1.5 rounded-lg bg-info px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60">
                      <Mail className="h-3.5 w-3.5" /> {emailing === p.id ? "Sending…" : "Email schedule"}
                    </button>
                    <button type="button" onClick={() => onAddToHistory(p)} className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:border-primary/50">
                      <ClipboardList className="h-3.5 w-3.5" /> Add to history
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

function History({ history, setHistory, prescriptions }) {
  const [form, setForm] = useState({ date: today(), problems: "", solutions: "", prescriptionId: "" });

  const add = () => {
    if (!form.problems.trim() && !form.solutions.trim()) return;
    setHistory((h) => [{ id: uid(), ...form, createdAt: new Date().toISOString() }, ...h]);
    setForm({ date: today(), problems: "", solutions: "", prescriptionId: "" });
  };

  const remove = (id) => setHistory((h) => h.filter((x) => x.id !== id));
  const prescById = (id) => prescriptions.find((p) => p.id === id);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
      <section className="glass rounded-2xl p-5">
        <h2 className="mb-4 font-display text-lg font-semibold">Add to history</h2>
        <Field label="Date">
          <input type="date" className={inp} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
        </Field>
        <Field label="Problem" className="mt-3">
          <textarea rows={2} className={inp} placeholder="e.g. High fever, body ache for 3 days" value={form.problems} onChange={(e) => setForm({ ...form, problems: e.target.value })} />
        </Field>
        <Field label="Solution / notes" className="mt-3">
          <textarea rows={2} className={inp} placeholder="e.g. Rest, fluids, paracetamol" value={form.solutions} onChange={(e) => setForm({ ...form, solutions: e.target.value })} />
        </Field>
        <Field label="Link a prescription" className="mt-3">
          <select className={inp} value={form.prescriptionId} onChange={(e) => setForm({ ...form, prescriptionId: e.target.value })}>
            <option value="">None</option>
            {prescriptions.map((p) => (
              <option key={p.id} value={p.id}>{p.title} ({p.date})</option>
            ))}
          </select>
        </Field>
        <button type="button" onClick={add} className="mt-4 w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white">
          Save entry
        </button>
      </section>

      <section>
        <h2 className="mb-3 font-display text-lg font-semibold">Medical history</h2>
        {history.length === 0 ? (
          <p className="glass rounded-2xl p-5 text-sm text-muted">No history yet. Add an entry on the left, or “Add to history” from a prescription.</p>
        ) : (
          <ul className="space-y-3">
            {history.map((h) => {
              const presc = prescById(h.prescriptionId);
              return (
                <li key={h.id} className="glass rounded-2xl p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-medium text-primary">{h.date}</p>
                    <button type="button" onClick={() => remove(h.id)} className="text-muted hover:text-emergency" aria-label="Delete">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  {h.problems && <p className="mt-1 text-sm"><span className="text-muted">Problem:</span> {h.problems}</p>}
                  {h.solutions && <p className="mt-0.5 text-sm"><span className="text-muted">Solution:</span> {h.solutions}</p>}
                  {presc && (
                    <div className="mt-2 rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs">
                      <p className="flex items-center gap-1.5 font-semibold text-primary"><Pill className="h-3.5 w-3.5" /> {presc.title}</p>
                      <ul className="mt-1 space-y-0.5 text-muted">
                        {presc.medicines.map((m) => (
                          <li key={m.id}><b className="text-text">{m.name}</b> {m.dose && `· ${m.dose}`} {(m.when || m.time) && `— ${[m.when, m.meal, m.time].filter(Boolean).join(", ")}`}</li>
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

function VitalsLog({ push }) {
  const [vitals, setVitals] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    vitalsApi
      .list({ limit: 80 })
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
  }, []);

  const removeVital = async (id) => {
    try {
      await vitalsApi.remove(id);
      setVitals((prev) => prev.filter((v) => v.id !== id));
    } catch {
      push({ variant: "emergency", title: "Delete failed", body: "Could not delete reading." });
    }
  };

  return (
    <section className="rounded-2xl border border-border bg-surface p-5">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="font-display text-lg font-semibold">Clinical Vitals Log</h2>
          <p className="text-xs text-muted">Full history of blood pressure, sugar, oxygen, temperature, and heart rate.</p>
        </div>
      </div>
      {loading ? (
        <p className="text-sm text-muted">Loading vitals…</p>
      ) : vitals.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-base p-5 text-sm text-muted">
          No vitals logged yet. Log BP, sugar, SpO2, or fever readings from Today Dashboard.
        </p>
      ) : (
        <div className="divide-y divide-border rounded-xl border border-border bg-base">
          {vitals.map((v) => (
            <div key={v.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
              <div>
                <p className="font-medium capitalize text-text">
                  {v.type === "bp" ? `Blood Pressure: ${v.systolic}/${v.diastolic} mmHg` : `${v.type}: ${v.value} ${v.unit}`}
                  {v.risk !== "normal" && (
                    <span
                      className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        v.risk === "high" ? "bg-emergency/10 text-emergency" : "bg-warning/10 text-warning"
                      }`}
                    >
                      {v.risk}
                    </span>
                  )}
                </p>
                <p className="text-xs text-muted">
                  {new Date(v.recordedAt).toLocaleString()} · {v.context} {v.note ? `· ${v.note}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => removeVital(v.id)}
                className="text-muted hover:text-emergency"
                aria-label="Delete vital"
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

const inp = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text outline-none focus:border-primary/60";

function TabBtn({ active, onClick, icon: Icon, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
        active ? "bg-primary text-white" : "text-muted hover:text-text"
      }`}
    >
      <Icon className="h-4 w-4" /> {children}
    </button>
  );
}

function Field({ label, className = "", children }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-muted">{label}</span>
      {children}
    </label>
  );
}
