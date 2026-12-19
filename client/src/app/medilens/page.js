"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  ClipboardPaste,
  FilePlus2,
  FlaskConical,
  HelpCircle,
  ImageUp,
  Pill,
  RefreshCw,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { aiApi } from "@/lib/api";
import { useActiveMember } from "@/lib/activeMember";
import { useI18n } from "@/lib/i18n";
import { matchesMember, normalizeMemberId } from "@/lib/memberScope";
import { compressProfilePhotoFile } from "@/lib/photoUpload";
import { KEYS, useLocalState } from "@/lib/storage";
import { useToast } from "@/lib/toast";
import {
  EmptyState,
  PageHeader,
  PanelHeader,
  SpecularTopLine,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";

const CAPTURE_TABS = [
  { id: "camera", label: "Live Camera", labelBn: "লাইভ ক্যামেরা", Icon: Camera },
  { id: "upload", label: "Upload Photo", labelBn: "ছবি আপলোড", Icon: ImageUp },
  { id: "text", label: "Text / Fair Samples", labelBn: "টেক্সট / নমুনা", Icon: ClipboardPaste },
];

const SCAN_MODES = [
  { id: "auto", label: "Auto-Detect", labelBn: "অটো" },
  { id: "medicine_strip", label: "Medicine Strip", labelBn: "ওষুধের পাতা" },
  { id: "prescription", label: "Prescription", labelBn: "প্রেসক্রিপশন" },
  { id: "lab_report", label: "Lab Report", labelBn: "ল্যাব রিপোর্ট" },
];

const FAIR_SAMPLES = [
  {
    id: "strip-conflict",
    mode: "medicine_strip",
    label: "Sample: Napa Extra + Clofenac",
    labelBn: "নমুনা: নাপা এক্সট্রা + ক্লোফেনাক",
    text: `Rx Medicine Check
Napa Extra 500mg (Paracetamol + Caffeine) 1+0+1 After meal
Clofenac 50mg (Diclofenac NSAID) 1+0+1 After meal
Ecosprin 75mg (Aspirin) 0+1+0 After meal`,
  },
  {
    id: "dengue-cbc",
    mode: "lab_report",
    label: "Sample: Dengue CBC Report",
    labelBn: "নমুনা: ডেঙ্গু সিবিসি রিপোর্ট",
    text: `CBC & Dengue Screening Report
Dengue NS1 Antigen: Positive
Hemoglobin (Hb): 13.8 g/dL (Ref: 13.0-17.0)
WBC Count: 3.1 K/uL (Ref: 4.0-11.0)
Platelets (PLT): 62 K/uL (Ref: 150-450)
Hematocrit (HCT): 45.2% (Ref: 38-46%)`,
  },
];

const LAB_STATUS_TONE = {
  normal: "emerald",
  high: "amber",
  low: "amber",
  critical: "rose",
};

const DETECTED_LABELS = {
  medicine_strip: { en: "Medicine Strip", bn: "ওষুধের পাতা" },
  prescription: { en: "Prescription", bn: "প্রেসক্রিপশন" },
  lab_report: { en: "Lab Report", bn: "ল্যাব রিপোর্ট" },
  other: { en: "Health Document", bn: "স্বাস্থ্য ডকুমেন্ট" },
};

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export default function MediLensPage() {
  const { lang, setLang } = useI18n();
  const isBn = lang === "bn";
  const { push } = useToast();
  const { activeMember, activeMemberId } = useActiveMember();
  const memberId = normalizeMemberId(activeMemberId);

  const [profile] = useLocalState(KEYS.profile, {});
  const [prescriptions, setPrescriptions] = useLocalState(KEYS.prescriptions, []);

  const [captureTab, setCaptureTab] = useState("camera");
  const [scanMode, setScanMode] = useState("auto");
  const [rawText, setRawText] = useState("");
  const [previewDataUrl, setPreviewDataUrl] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraFacing, setCameraFacing] = useState("environment");
  const [cameraError, setCameraError] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const [aiMeta, setAiMeta] = useState({ enabled: null, visionModel: null });
  const [savedToVault, setSavedToVault] = useState(false);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const memberProfile = useMemo(
    () => (memberId === "self" ? profile : activeMember?.profile || {}),
    [memberId, profile, activeMember]
  );

  const currentMedicines = useMemo(() => {
    const profileMeds = Array.isArray(memberProfile?.medications)
      ? memberProfile.medications
      : typeof memberProfile?.medications === "string"
      ? memberProfile.medications.split(/[,;\n]+/)
      : [];
    const rxMeds = (Array.isArray(prescriptions) ? prescriptions : [])
      .filter((p) => matchesMember(p, memberId))
      .flatMap((p) => (Array.isArray(p.medicines) ? p.medicines : []))
      .map((m) => m?.name)
      .filter(Boolean);
    return [...new Set([...profileMeds, ...rxMeds].map((s) => String(s || "").trim()).filter(Boolean))].slice(0, 30);
  }, [memberProfile, prescriptions, memberId]);

  useEffect(() => {
    let alive = true;
    aiApi
      .status()
      .then((res) => {
        if (alive) {
          setAiMeta({ enabled: Boolean(res?.enabled), visionModel: res?.visionModel || null });
        }
      })
      .catch(() => {
        if (alive) setAiMeta({ enabled: false, visionModel: null });
      });
    return () => {
      alive = false;
    };
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          /* ignore */
        }
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.srcObject = null;
      } catch {
        /* ignore */
      }
    }
    setCameraActive(false);
  }, []);

  const stopSpeech = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* ignore */
      }
    }
    setSpeaking(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
      stopSpeech();
    };
  }, [stopCamera, stopSpeech]);

  const startCamera = async (facing = cameraFacing) => {
    setCameraError("");
    stopCamera();
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraError(
        isBn
          ? "এই ব্রাউজারে ক্যামেরা পাওয়া যায়নি। ছবি আপলোড ব্যবহার করুন।"
          : "Camera access is unavailable in this browser or context. Use Upload Photo instead."
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch {
      setCameraError(
        isBn
          ? "ক্যামেরার অনুমতি দেওয়া হয়নি বা ডিভাইসটি ব্যস্ত। ছবি আপলোড ব্যবহার করুন।"
          : "Camera permission was denied or no camera was found. Try Upload Photo instead."
      );
    }
  };

  const switchCamera = () => {
    const next = cameraFacing === "environment" ? "user" : "environment";
    setCameraFacing(next);
    if (cameraActive) startCamera(next);
  };

  const runAnalysis = useCallback(
    async ({ imageDataUrl = "", text = "", modeOverride = "" } = {}) => {
      stopSpeech();
      setErrorMsg("");
      setSavedToVault(false);
      setAnalyzing(true);
      try {
        const res = await aiApi.mediLens({
          mode: modeOverride || scanMode,
          ...(imageDataUrl ? { imageDataUrl } : {}),
          ...(text.trim() ? { rawText: text.trim() } : {}),
          lang,
          allergies: memberProfile?.allergies || "",
          conditions: memberProfile?.conditions || "",
          currentMedicines,
        });
        setAnalysis(res?.analysis || null);
      } catch (err) {
        setErrorMsg(
          err?.message ||
            (isBn
              ? "বিশ্লেষণ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।"
              : "Could not analyze this scan. Please try again.")
        );
      } finally {
        setAnalyzing(false);
      }
    },
    [scanMode, lang, memberProfile, currentMedicines, isBn, stopSpeech]
  );

  const captureAndAnalyze = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !video.videoWidth) return;

    const maxSize = 1280;
    const scale = Math.min(maxSize / video.videoWidth, maxSize / video.videoHeight, 1);
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.84);
    setPreviewDataUrl(dataUrl);
    stopCamera();
    await runAnalysis({ imageDataUrl: dataUrl });
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg("");
    try {
      const dataUrl = await compressProfilePhotoFile(file, { maxSize: 1280, quality: 0.84 });
      setPreviewDataUrl(dataUrl);
      await runAnalysis({ imageDataUrl: dataUrl });
    } catch (err) {
      setErrorMsg(err?.message || "Could not read selected image.");
    } finally {
      e.target.value = "";
    }
  };

  const toggleReadAloud = () => {
    if (!analysis) return;
    if (speaking) {
      stopSpeech();
      return;
    }
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      push({
        variant: "info",
        title: "Audio unavailable",
        body: "This browser does not support voice playback.",
      });
      return;
    }
    const text = isBn
      ? analysis.readAloudBn || analysis.summaryBn || analysis.summaryEn
      : analysis.readAloudEn || analysis.summaryEn || analysis.summaryBn;
    if (!text) return;

    stopSpeech();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = isBn ? "bn-BD" : "en-US";
    utter.rate = 0.96;
    const voices = window.speechSynthesis.getVoices?.() || [];
    const match = voices.find((v) =>
      v.lang?.toLowerCase().startsWith(isBn ? "bn" : "en")
    );
    if (match) utter.voice = match;
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const saveMedicinesToVault = () => {
    if (!analysis?.medicines?.length) return;
    const entry = {
      id: uid(),
      memberId,
      memberName: activeMember?.name || memberProfile?.name || "Myself",
      title: analysis.title || "MediLens Scan",
      date: new Date().toISOString().slice(0, 10),
      notes: isBn ? analysis.summaryBn || analysis.summaryEn : analysis.summaryEn,
      medicines: analysis.medicines.map((m) => ({
        name: m.genericName ? `${m.name} (${m.genericName})` : m.name,
        dose: m.strength || "",
        when: m.when || m.howToTake || "As directed",
        meal: m.meal || "",
        time: "",
      })),
      createdAt: new Date().toISOString(),
    };
    setPrescriptions((cur) => [entry, ...(Array.isArray(cur) ? cur : [])]);
    setSavedToVault(true);
    push({
      variant: "success",
      title: isBn ? "কেয়ার ভল্টে সংরক্ষিত" : "Saved to Care Vault",
      body: isBn
        ? `${entry.medicines.length}টি ওষুধ আপনার তালিকায় যুক্ত হয়েছে।`
        : `${entry.medicines.length} medicine(s) added to ${entry.memberName}'s prescriptions.`,
    });
  };

  const allergyCount = Array.isArray(memberProfile?.allergies)
    ? memberProfile.allergies.filter(Boolean).length
    : String(memberProfile?.allergies || "").trim()
    ? 1
    : 0;

  const warnings = analysis?.safety?.warnings || [];
  const highRiskCount = warnings.filter((w) => w.severity === "high").length;

  return (
    <div className="mx-auto max-w-[1280px] px-3.5 py-5 sm:px-6 sm:py-7">
      <PageHeader
        title={isBn ? "মেডিলেন্স AI স্ক্যানার" : "MediLens AI Explainer"}
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={aiMeta.enabled ? "emerald" : "amber"} dot>
              {aiMeta.enabled
                ? aiMeta.visionModel || "openrouter/free"
                : aiMeta.enabled === false
                ? "Offline parser mode"
                : "Checking AI…"}
            </StatusBadge>
            <StatusBadge tone={allergyCount > 0 ? "rose" : "blue"}>
              {allergyCount > 0
                ? isBn
                  ? `অ্যালার্জি চেক সক্রিয় (${allergyCount})`
                  : `Safety check: ${allergyCount} allergy`
                : isBn
                ? `${currentMedicines.length}টি ওষুধের সাথে মিলবে`
                : `Safety check: ${currentMedicines.length} saved meds`}
            </StatusBadge>
          </div>
        }
        description={
          isBn
            ? "ওষুধের পাতা, প্রেসক্রিপশন বা ল্যাব রিপোর্টের ছবি তুলুন — সহজ বাংলা ও ইংরেজিতে ব্যাখ্যা, অডিও পাঠ ও অ্যালার্জি সতর্কতা পাবেন।"
            : "Point your camera at a medicine strip, handwritten prescription, or lab report for instant EN/বাংলা explanations, audio playback, and allergy/drug conflict alerts."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="app-pill-tabs p-0.5">
              <button
                type="button"
                data-active={lang === "en"}
                onClick={() => setLang("en")}
                className="app-pill-tab px-3 py-1 text-[11.5px]"
              >
                EN
              </button>
              <button
                type="button"
                data-active={lang === "bn"}
                onClick={() => setLang("bn")}
                className="app-pill-tab px-3 py-1 text-[11.5px]"
              >
                বাংলা
              </button>
            </div>
            <Link href="/docs" className="app-btn-secondary px-3.5 py-2 text-[12px]">
              <span>{isBn ? "কেয়ার ভল্ট" : "Care Vault"}</span>
            </Link>
          </div>
        }
      />

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left 5 Cols: Capture Controls */}
        <section className="app-panel-elevated relative overflow-hidden p-4.5 sm:p-5 lg:col-span-5">
          <SpecularTopLine tone="blue" />
          <PanelHeader
            icon={ScanLine}
            iconTone="emerald"
            title={isBn ? "স্ক্যান ও ইনপুট" : "Capture or Upload"}
            subtitle={
              isBn
                ? "ভালো আলোতে স্পষ্ট ছবি তুলুন বা নিচের নমুনা চেষ্টা করুন।"
                : "Use clear lighting or tap a fair sample below."
            }
          />

          {/* Capture Method Tabs */}
          <div className="app-pill-tabs grid grid-cols-3 p-1">
            {CAPTURE_TABS.map(({ id, label, labelBn, Icon }) => (
              <button
                key={id}
                type="button"
                data-active={captureTab === id}
                onClick={() => {
                  setCaptureTab(id);
                  if (id !== "camera") stopCamera();
                }}
                className="app-pill-tab inline-flex items-center justify-center gap-1.5 px-2 py-2 text-[11.5px]"
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{isBn ? labelBn : label}</span>
              </button>
            ))}
          </div>

          {/* Scan Category Chips */}
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {SCAN_MODES.map((m) => {
              const active = scanMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setScanMode(m.id)}
                  className={`rounded-full px-3 py-1 text-[11.5px] font-medium transition ${
                    active
                      ? "bg-emerald-600 text-white shadow-sm"
                      : "app-inset text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                  }`}
                >
                  {isBn ? m.labelBn : m.label}
                </button>
              );
            })}
          </div>

          {/* Active Input Area */}
          <div className="mt-4">
            {captureTab === "camera" && (
              <div className="space-y-3">
                <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-black/[0.08] bg-zinc-950 dark:border-white/[0.1]">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className={`h-full w-full object-cover ${cameraActive ? "block" : "hidden"}`}
                  />
                  {!cameraActive && previewDataUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={previewDataUrl}
                      alt="Captured scan"
                      className="h-full w-full object-contain"
                    />
                  )}
                  {!cameraActive && !previewDataUrl && (
                    <div className="grid h-full place-items-center p-6 text-center text-zinc-400">
                      <div>
                        <Camera className="mx-auto h-9 w-9 opacity-60" />
                        <p className="mt-2 text-[12.5px]">
                          {isBn
                            ? "ওষুধের পাতা বা রিপোর্ট স্ক্যান করতে ক্যামেরা চালু করুন।"
                            : "Tap Start Camera to scan a medicine strip or lab report."}
                        </p>
                      </div>
                    </div>
                  )}
                  <canvas ref={canvasRef} className="hidden" />
                </div>

                {cameraError && (
                  <p className="rounded-xl border border-amber-500/30 bg-amber-500/[0.08] px-3 py-2 text-[12px] text-amber-800 dark:text-amber-200">
                    {cameraError}
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  {!cameraActive ? (
                    <button
                      type="button"
                      onClick={() => startCamera(cameraFacing)}
                      className="app-btn-primary flex-1 px-4 py-2.5 text-[12.5px]"
                    >
                      <Camera className="h-4 w-4" />
                      <span>{isBn ? "ক্যামেরা চালু করুন" : "Start Camera"}</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={analyzing}
                        onClick={captureAndAnalyze}
                        className="app-btn-emerald flex-1 px-4 py-2.5 text-[12.5px]"
                      >
                        <Sparkles className="h-4 w-4" />
                        <span>{analyzing ? "Analyzing…" : isBn ? "ছবি তুলে বিশ্লেষণ করুন" : "Capture & Explain"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={switchCamera}
                        className="app-btn-secondary px-3 py-2.5 text-[12px]"
                        aria-label="Switch camera"
                      >
                        <RefreshCw className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="app-btn-secondary px-3 py-2.5 text-[12px]"
                        aria-label="Stop camera"
                      >
                        <CameraOff className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}

            {captureTab === "upload" && (
              <div className="space-y-3">
                <label className="app-inset flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-black/[0.12] px-5 py-8 text-center transition hover:border-emerald-500/50 dark:border-white/[0.15]">
                  <ImageUp className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
                  <span className="mt-2 text-[13px] font-semibold text-zinc-900 dark:text-white">
                    {isBn ? "ওষুধ বা রিপোর্টের ছবি নির্বাচন করুন" : "Choose medicine strip or lab report photo"}
                  </span>
                  <span className="mt-1 text-[11.5px] text-zinc-500 dark:text-zinc-400">
                    JPG, PNG, or WEBP · Compressed automatically on device
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleFileUpload}
                  />
                </label>
                {previewDataUrl && (
                  <div className="overflow-hidden rounded-2xl border border-black/[0.08] bg-zinc-950/5 dark:border-white/[0.1]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={previewDataUrl}
                      alt="Uploaded document preview"
                      className="max-h-56 w-full object-contain"
                    />
                  </div>
                )}
              </div>
            )}

            {captureTab === "text" && (
              <div className="space-y-3">
                <textarea
                  rows={5}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  className="app-input w-full resize-y text-[12.5px]"
                  placeholder={
                    isBn
                      ? "ওষুধের নাম বা ল্যাব রিপোর্টের লেখা এখানে পেস্ট করুন…"
                      : "Paste medicine strip text, prescription lines, or lab values (e.g., Platelets: 62 K/uL)…"
                  }
                />
                <button
                  type="button"
                  disabled={analyzing || rawText.trim().length < 2}
                  onClick={() => runAnalysis({ text: rawText })}
                  className="app-btn-emerald w-full px-4 py-2.5 text-[12.5px]"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>{analyzing ? "Analyzing…" : isBn ? "বিশ্লেষণ করুন" : "Explain & Check Safety"}</span>
                </button>
              </div>
            )}
          </div>

          {/* Fair Demo Sample Presets */}
          <div className="mt-5 border-t border-black/[0.07] pt-4 dark:border-white/[0.08]">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              {isBn ? "তাৎক্ষণিক ডেমো নমুনা" : "Quick Fair Demo Samples"}
            </p>
            <div className="mt-2 flex flex-col gap-2">
              {FAIR_SAMPLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  disabled={analyzing}
                  onClick={() => {
                    setCaptureTab("text");
                    setScanMode(s.mode);
                    setRawText(s.text);
                    runAnalysis({ text: s.text, modeOverride: s.mode });
                  }}
                  className="app-inset flex items-center justify-between gap-2 px-3 py-2 text-left text-[12px] font-medium text-zinc-800 transition hover:border-emerald-500/40 dark:text-zinc-200"
                >
                  <span>{isBn ? s.labelBn : s.label}</span>
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                </button>
              ))}
            </div>
          </div>

          {errorMsg && (
            <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/[0.08] p-3 text-[12.5px] text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}
        </section>

        {/* Right 7 Cols: Live Bilingual Explanation & Safety Results */}
        <section className="space-y-5 lg:col-span-7">
          {!analysis && !analyzing && (
            <div className="app-panel p-6 sm:p-10">
              <EmptyState
                icon={ScanLine}
                title={isBn ? "স্ক্যান করার জন্য প্রস্তুত" : "Ready to explain medicines & labs"}
                description={
                  isBn
                    ? "একটি ওষুধের পাতা, প্রেসক্রিপশন বা ডেঙ্গু/সিবিসি ল্যাব রিপোর্ট স্ক্যান করুন। ফলাফল বাংলা ও ইংরেজিতে দেখাবে এবং আপনার অ্যালার্জির সাথে স্বয়ংক্রিয়ভাবে যাচাই হবে।"
                    : "Scan a physical medicine strip, prescription, or Dengue/CBC lab report. MediLens explains it in plain EN/বাংলা, reads it aloud, and cross-checks your real allergies & medications."
                }
              />
            </div>
          )}

          {analyzing && (
            <div className="app-panel-elevated relative overflow-hidden p-8 text-center">
              <SpecularTopLine tone="blue" />
              <Sparkles className="mx-auto h-8 w-8 animate-pulse text-emerald-600 dark:text-emerald-400" />
              <p className="mt-3 font-landing-headline text-[16px] font-semibold text-zinc-950 dark:text-white">
                {isBn ? "মেডিলেন্স বিশ্লেষণ করছে…" : "MediLens is reading & verifying safety…"}
              </p>
              <p className="mt-1 text-[12.5px] text-zinc-500 dark:text-zinc-400">
                {isBn
                  ? "ওপেনরাউটার ফ্রি ভিশন মডেল ও অ্যালার্জি চেকার চলছে।"
                  : "Running OpenRouter free vision router + deterministic allergy & drug conflict check."}
              </p>
            </div>
          )}

          {analysis && !analyzing && (
            <>
              {/* Summary + Read Aloud */}
              <div className="app-panel-elevated relative overflow-hidden p-4.5 sm:p-5">
                <SpecularTopLine tone={highRiskCount > 0 ? "rose" : "blue"} />
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge tone="emerald">
                        {(DETECTED_LABELS[analysis.detectedType] || DETECTED_LABELS.other)[
                          isBn ? "bn" : "en"
                        ]}
                      </StatusBadge>
                      <StatusBadge tone={analysis.source === "ai" ? "blue" : "amber"} mono>
                        {analysis.modelUsed || analysis.source}
                      </StatusBadge>
                    </div>
                    <h2 className="mt-2 font-landing-headline text-[19px] font-semibold text-zinc-950 dark:text-white">
                      {analysis.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={toggleReadAloud}
                    className={
                      speaking
                        ? "app-btn-danger-soft px-3.5 py-2 text-[12px]"
                        : "app-btn-secondary px-3.5 py-2 text-[12px]"
                    }
                  >
                    {speaking ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />}
                    <span>{speaking ? (isBn ? "থামান" : "Stop Audio") : isBn ? "পড়ে শোনান" : "Read Aloud"}</span>
                  </button>
                </div>

                <p className="mt-3 text-[13.5px] leading-relaxed text-zinc-800 dark:text-zinc-200">
                  {isBn
                    ? analysis.summaryBn || analysis.summaryEn
                    : analysis.summaryEn || analysis.summaryBn}
                </p>

                {analysis.summaryBn && analysis.summaryEn && (
                  <p className="mt-2 border-t border-black/[0.06] pt-2 text-[12.5px] leading-relaxed text-zinc-500 dark:border-white/[0.08] dark:text-zinc-400">
                    {isBn ? analysis.summaryEn : analysis.summaryBn}
                  </p>
                )}
              </div>

              {/* Deterministic Safety / Allergy Warnings */}
              <div className="app-panel p-4.5 sm:p-5">
                <PanelHeader
                  icon={warnings.length > 0 ? ShieldAlert : ShieldCheck}
                  iconTone={highRiskCount > 0 ? "rose" : warnings.length > 0 ? "amber" : "emerald"}
                  title={isBn ? "অ্যালার্জি ও ওষুধের নিরাপত্তা যাচাই" : "Allergy & Drug Conflict Check"}
                  subtitle={`Cross-checked ${analysis.safety?.checkedCount || 0} item(s) against active profile.`}
                  action={
                    <StatusBadge
                      tone={highRiskCount > 0 ? "rose" : warnings.length > 0 ? "amber" : "emerald"}
                    >
                      {warnings.length > 0 ? `${warnings.length} alert(s)` : "No conflicts"}
                    </StatusBadge>
                  }
                />

                {warnings.length === 0 ? (
                  <div className="app-inset flex items-center gap-2.5 p-3 text-[12.5px] text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      {isBn
                        ? "আপনার রেকর্ডকৃত অ্যালার্জি বা ওষুধের সাথে কোনো স্পষ্ট দ্বন্দ্ব পাওয়া যায়নি।"
                        : "No known conflicts detected against your recorded allergies, conditions, or saved medicines."}
                    </span>
                  </div>
                ) : (
                  <ul className="space-y-2.5">
                    {warnings.map((w, idx) => (
                      <li
                        key={idx}
                        className={`rounded-xl border p-3.5 text-[12.5px] ${
                          w.severity === "high"
                            ? "border-rose-500/35 bg-rose-500/[0.09] text-rose-950 dark:text-rose-100"
                            : "border-amber-500/35 bg-amber-500/[0.09] text-amber-950 dark:text-amber-100"
                        }`}
                      >
                        <p className="flex items-center gap-1.5 font-bold">
                          <AlertTriangle className="h-4 w-4 shrink-0" />
                          <span>{w.title}</span>
                        </p>
                        <p className="mt-1 opacity-90">{w.detail}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Extracted Medicines + Save to Care Vault */}
              {analysis.medicines?.length > 0 && (
                <div className="app-panel p-4.5 sm:p-5">
                  <PanelHeader
                    icon={Pill}
                    iconTone="blue"
                    title={isBn ? "শনাক্তকৃত ওষুধসমূহ" : "Detected Medicines"}
                    action={
                      <button
                        type="button"
                        disabled={savedToVault}
                        onClick={saveMedicinesToVault}
                        className={
                          savedToVault
                            ? "app-btn-secondary px-3 py-1.5 text-[11.5px] text-emerald-600"
                            : "app-btn-primary px-3 py-1.5 text-[11.5px]"
                        }
                      >
                        {savedToVault ? <CheckCircle2 className="h-3.5 w-3.5" /> : <FilePlus2 className="h-3.5 w-3.5" />}
                        <span>
                          {savedToVault
                            ? isBn
                              ? "সংরক্ষিত হয়েছে"
                              : "Saved to Vault"
                            : isBn
                            ? "কেয়ার ভল্টে সংরক্ষণ করুন"
                            : "Save to Care Vault"}
                        </span>
                      </button>
                    }
                  />
                  <div className="space-y-2.5">
                    {analysis.medicines.map((m, i) => (
                      <div key={i} className="app-inset p-3.5 text-[12.5px]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-semibold text-zinc-950 dark:text-white">
                              {m.name}
                            </span>
                            {m.strength && (
                              <span className="app-mono ml-2 text-[11.5px] text-zinc-500">
                                {m.strength}
                              </span>
                            )}
                            {m.genericName && (
                              <p className="text-[11.5px] text-zinc-500 dark:text-zinc-400">
                                Generic: {m.genericName}
                              </p>
                            )}
                          </div>
                          {(m.when || m.meal) && (
                            <StatusBadge tone="blue" mono>
                              {[m.when, m.meal].filter(Boolean).join(" · ")}
                            </StatusBadge>
                          )}
                        </div>
                        {m.purpose && (
                          <p className="mt-1.5 text-zinc-700 dark:text-zinc-300">{m.purpose}</p>
                        )}
                        {m.cautions && (
                          <p className="mt-1 text-[11.5px] text-amber-700 dark:text-amber-300">
                            Caution: {m.cautions}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Lab Biomarker Findings */}
              {analysis.labFindings?.length > 0 && (
                <div className="app-panel p-4.5 sm:p-5">
                  <PanelHeader
                    icon={FlaskConical}
                    iconTone="purple"
                    title={isBn ? "ল্যাব রিপোর্ট বিশ্লেষণ" : "Lab Biomarker Breakdown"}
                    action={
                      <StatusBadge tone="purple" mono>
                        {analysis.labFindings.length} tests
                      </StatusBadge>
                    }
                  />
                  <div className="space-y-2.5">
                    {analysis.labFindings.map((f, i) => (
                      <div key={i} className="app-inset p-3.5 text-[12.5px]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-semibold text-zinc-950 dark:text-white">
                              {f.test}
                            </span>
                            {f.referenceRange && (
                              <span className="ml-2 text-[11.5px] text-zinc-500">
                                Ref: {f.referenceRange}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="app-mono font-bold text-zinc-950 dark:text-white">
                              {f.value}
                            </span>
                            <StatusBadge tone={LAB_STATUS_TONE[f.status] || "neutral"}>
                              {f.status.toUpperCase()}
                            </StatusBadge>
                          </div>
                        </div>
                        <p className="mt-1.5 text-zinc-600 dark:text-zinc-300">
                          {isBn
                            ? f.explanationBn || f.explanationEn
                            : f.explanationEn || f.explanationBn}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Red Flags & Doctor Questions */}
              {(analysis.redFlags?.length > 0 || analysis.doctorQuestions?.length > 0) && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {analysis.redFlags?.length > 0 && (
                    <div className="app-panel border-rose-500/30 p-4">
                      <p className="flex items-center gap-1.5 text-[12px] font-bold text-rose-600 dark:text-rose-400">
                        <AlertTriangle className="h-4 w-4" />
                        <span>{isBn ? "জরুরি সতর্কতা" : "Urgent Red Flags"}</span>
                      </p>
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-[12px] text-zinc-700 dark:text-zinc-300">
                        {analysis.redFlags.map((flag, i) => (
                          <li key={i}>{flag}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {analysis.doctorQuestions?.length > 0 && (
                    <div className="app-panel p-4">
                      <p className="flex items-center gap-1.5 text-[12px] font-bold text-blue-600 dark:text-blue-400">
                        <HelpCircle className="h-4 w-4" />
                        <span>{isBn ? "ডাক্তারকে যা জিজ্ঞাসা করবেন" : "Questions for Your Doctor"}</span>
                      </p>
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-[12px] text-zinc-700 dark:text-zinc-300">
                        {analysis.doctorQuestions.map((q, i) => (
                          <li key={i}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              <p className="app-inset px-4 py-2.5 text-[11.5px] text-zinc-500 dark:text-zinc-400">
                {analysis.disclaimer ||
                  "Informational aid only — confirm doses and lab interpretations with a licensed doctor or pharmacist."}
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
