"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  ClipboardPaste,
  ExternalLink,
  HeartPulse,
  ImageUp,
  QrCode,
  ShieldCheck,
  WifiOff,
} from "lucide-react";
import { parseAnyQrPayload } from "@/lib/offlineQr";
import { useAuth } from "@/lib/auth";
import OfflineHealthCardView from "@/components/OfflineHealthCardView";
import {
  BrandWordmark,
  PageHeader,
  SpecularTopLine,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";

const TABS = [
  { id: "camera", label: "Camera", Icon: Camera },
  { id: "upload", label: "Upload PNG / Photo", Icon: ImageUp },
  { id: "paste", label: "Paste QR Link / Text", Icon: ClipboardPaste },
];

export default function ScanHealthQrPage() {
  const { status } = useAuth();
  const isAuthed = status === "authed";

  const [mode, setMode] = useState("camera");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [pasteText, setPasteText] = useState("");
  const [scanResult, setScanResult] = useState(null);
  const [rawInputError, setRawInputError] = useState("");

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const loopTimerRef = useRef(null);

  const stopCamera = useCallback(() => {
    if (loopTimerRef.current) {
      clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
    }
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

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const handleDecodedRaw = useCallback(
    (raw) => {
      const parsed = parseAnyQrPayload(raw);
      stopCamera();
      if (parsed.ok && parsed.snapshot) {
        setRawInputError("");
        setScanResult(parsed);
        return true;
      }
      if (parsed.kind === "online_only_url") {
        setScanResult(parsed);
        setRawInputError("");
        return true;
      }
      setScanResult(null);
      setRawInputError(
        `Scanned QR does not contain a HealthORE Emergency Card (${String(raw).slice(0, 90)}${
          String(raw).length > 90 ? "…" : ""
        }).`
      );
      return false;
    },
    [stopCamera]
  );

  const startCamera = async () => {
    setCameraError("");
    setRawInputError("");
    setScanResult(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraError(
        "Camera access is unavailable in this browser or context. Use Upload PNG / Photo instead."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      setCameraActive(true);

      let detector = null;
      if (typeof window !== "undefined" && "BarcodeDetector" in window) {
        try {
          const formats =
            typeof window.BarcodeDetector.getSupportedFormats === "function"
              ? await window.BarcodeDetector.getSupportedFormats()
              : ["qr_code"];
          if (formats.includes("qr_code")) {
            detector = new window.BarcodeDetector({ formats: ["qr_code"] });
          }
        } catch {
          detector = null;
        }
      }

      const attachAndScan = async () => {
        const video = videoRef.current;
        if (!streamRef.current) return;
        if (video && video.srcObject !== streamRef.current) {
          video.srcObject = streamRef.current;
          try {
            await video.play();
          } catch {
            /* autoplay might require muted playsInline which is set */
          }
        }

        if (video && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
          try {
            if (detector) {
              const codes = await detector.detect(video);
              const val = codes?.find((c) => c?.rawValue)?.rawValue;
              if (val) {
                handleDecodedRaw(val);
                return;
              }
            } else {
              const canvas = canvasRef.current || document.createElement("canvas");
              canvasRef.current = canvas;
              const maxW = 720;
              const scale = Math.min(1, maxW / video.videoWidth);
              const w = Math.max(1, Math.round(video.videoWidth * scale));
              const h = Math.max(1, Math.round(video.videoHeight * scale));
              canvas.width = w;
              canvas.height = h;
              const ctx = canvas.getContext("2d", { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(video, 0, 0, w, h);
                const imgData = ctx.getImageData(0, 0, w, h);
                const code = jsQR(imgData.data, w, h, {
                  inversionAttempts: "dontInvert",
                });
                if (code?.data) {
                  handleDecodedRaw(code.data);
                  return;
                }
              }
            }
          } catch {
            /* ignore single-frame decode errors */
          }
        }

        if (streamRef.current) {
          loopTimerRef.current = setTimeout(attachAndScan, 180);
        }
      };

      loopTimerRef.current = setTimeout(attachAndScan, 150);
    } catch (err) {
      stopCamera();
      const msg =
        err?.name === "NotAllowedError"
          ? "Camera permission denied. Allow camera access or use Upload PNG / Photo below."
          : err?.name === "NotFoundError"
          ? "No camera device found. Use Upload PNG / Photo or Paste instead."
          : "Could not start camera. Try Upload PNG / Photo instead.";
      setCameraError(msg);
    }
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setRawInputError("");
    setScanResult(null);

    try {
      let source = null;
      let width = 0;
      let height = 0;
      let closeFn = null;

      if (typeof createImageBitmap === "function") {
        const bitmap = await createImageBitmap(file);
        source = bitmap;
        width = bitmap.width;
        height = bitmap.height;
        closeFn = () => bitmap.close?.();
      } else {
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        const img = await new Promise((resolve, reject) => {
          const el = new window.Image();
          el.onload = () => resolve(el);
          el.onerror = reject;
          el.src = dataUrl;
        });
        source = img;
        width = img.naturalWidth || img.width;
        height = img.naturalHeight || img.height;
      }

      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(width, height));
      const w = Math.max(1, Math.round(width * scale));
      const h = Math.max(1, Math.round(height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) {
        closeFn?.();
        setRawInputError("Canvas 2D context is unavailable in this browser.");
        return;
      }
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(source, 0, 0, w, h);
      closeFn?.();

      const imgData = ctx.getImageData(0, 0, w, h);
      const decoded = jsQR(imgData.data, w, h, {
        inversionAttempts: "attemptBoth",
      });
      if (!decoded?.data) {
        setRawInputError(
          "No QR code found in this image. Ensure the QR square on the Health Card or Lock-Screen PNG is clear and unobstructed."
        );
        return;
      }
      handleDecodedRaw(decoded.data);
    } catch {
      setRawInputError("Could not read this image file. Please try another PNG, JPEG, or screenshot.");
    }
  };

  const handlePasteSubmit = (e) => {
    e.preventDefault();
    if (!pasteText.trim()) return;
    handleDecodedRaw(pasteText);
  };

  const resetScanner = () => {
    setScanResult(null);
    setRawInputError("");
    setCameraError("");
  };

  return (
    <div className="mx-auto max-w-[1040px] px-3.5 py-5 sm:px-6 sm:py-8">
      {!isAuthed && (
        <div className="app-navbar mb-5 flex items-center justify-between gap-2 rounded-full px-3.5 py-2 sm:mb-6">
          <BrandWordmark href="/" size="sm" />
          <div className="flex items-center gap-2">
            <Link href="/first-aid" className="app-btn-secondary px-3 py-1.5 text-[12px]">
              <HeartPulse className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
              <span>First Aid</span>
            </Link>
            <Link href="/login" className="app-btn-primary px-3.5 py-1.5 text-[12px]">
              Sign in
            </Link>
          </div>
        </div>
      )}

      <PageHeader
        title="Offline QR Health Scanner"
        meta={
          <StatusBadge tone="blue" dot>
            <WifiOff className="h-3 w-3" />
            Works Without Internet
          </StatusBadge>
        }
        description="Scan any HealthORE Health Card QR or Lock-Screen PNG with your camera or uploaded photo. Embedded medical data decodes 100% locally on this device."
        actions={
          <Link href="/first-aid" className="app-btn-secondary px-4 py-2 text-[12.5px]">
            <HeartPulse className="h-4 w-4 text-rose-600 dark:text-rose-400" />
            <span>First-Aid Playbooks</span>
          </Link>
        }
      />

      {scanResult?.ok && scanResult.snapshot ? (
        <div className="mt-6">
          <OfflineHealthCardView
            snapshot={scanResult.snapshot}
            token={scanResult.token}
            sourceKind={scanResult.kind}
            onScanAnother={resetScanner}
          />
        </div>
      ) : scanResult?.kind === "online_only_url" ? (
        <div className="app-panel-elevated relative mt-6 overflow-hidden p-6">
          <SpecularTopLine tone="rose" />
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-amber-500/30 bg-amber-500/[0.1] text-amber-700 dark:text-amber-300">
              <AlertTriangle className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-landing-headline text-[17px] font-semibold text-zinc-950 dark:text-white">
                Online-Only QR Detected
              </h2>
              <p className="mt-1 text-[13.5px] text-zinc-600 dark:text-zinc-300">
                This older QR only contains a live URL (<span className="app-mono">/u/{scanResult.token}</span>) and does not embed an offline medical snapshot yet.
              </p>
              <div className="mt-4 flex flex-wrap gap-2.5">
                <a
                  href={`/u/${encodeURIComponent(scanResult.token)}`}
                  className="app-btn-primary px-4 py-2 text-[12.5px]"
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>Open Live Card (Requires Internet)</span>
                </a>
                <button
                  type="button"
                  onClick={resetScanner}
                  className="app-btn-secondary px-4 py-2 text-[12.5px]"
                >
                  <QrCode className="h-4 w-4" />
                  <span>Scan Another QR</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <section className="app-panel-elevated relative mt-6 overflow-hidden p-4.5 sm:p-6">
          <SpecularTopLine />

          {/* Mode Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.07] pb-4 dark:border-white/[0.08]">
            <div className="app-pill-tabs flex-wrap p-1">
              {TABS.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  data-active={mode === id}
                  onClick={() => {
                    if (id !== "camera") stopCamera();
                    setMode(id);
                    setRawInputError("");
                  }}
                  className="app-pill-tab inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12.5px]"
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <span className="inline-flex items-center gap-1.5 text-[12px] text-zinc-500 dark:text-zinc-400">
              <ShieldCheck className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <span>Ephemeral · Nothing stored or uploaded</span>
            </span>
          </div>

          {rawInputError && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/[0.08] px-3.5 py-3 text-[13px] text-rose-700 dark:text-rose-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{rawInputError}</span>
            </div>
          )}

          {mode === "camera" && (
            <div className="mt-5 space-y-4">
              {cameraError && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.09] px-3.5 py-3 text-[13px] text-amber-900 dark:text-amber-200">
                  {cameraError}
                </div>
              )}

              <div className="relative mx-auto aspect-4/3 max-w-md overflow-hidden rounded-2xl border border-black/10 bg-zinc-950 dark:border-white/15">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className={`h-full w-full object-cover ${cameraActive ? "block" : "hidden"}`}
                />
                {cameraActive ? (
                  <div className="pointer-events-none absolute inset-0 grid place-items-center">
                    <div className="h-52 w-52 rounded-2xl border-2 border-blue-400/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
                  </div>
                ) : (
                  <div className="grid h-full place-items-center p-6 text-center text-white">
                    <div className="space-y-3">
                      <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-white/10 text-blue-400">
                        <QrCode className="h-6 w-6" />
                      </span>
                      <p className="text-[13.5px] font-medium text-zinc-200">
                        Point your rear camera at any printed HealthORE card or phone lock-screen QR.
                      </p>
                      <button
                        type="button"
                        onClick={startCamera}
                        className="app-btn-primary px-5 py-2.5 text-[13px]"
                      >
                        <Camera className="h-4 w-4" />
                        <span>Start Camera Scanner</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {cameraActive && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="app-btn-secondary px-4 py-2 text-[12.5px]"
                  >
                    <CameraOff className="h-4 w-4" />
                    <span>Stop Camera</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {mode === "upload" && (
            <div className="mt-5">
              <label className="app-inset flex cursor-pointer flex-col items-center justify-center border-dashed px-6 py-12 text-center transition-colors hover:border-blue-500/40">
                <span className="grid h-12 w-12 place-items-center rounded-2xl border border-blue-500/20 bg-blue-500/[0.08] text-blue-600 dark:text-blue-400">
                  <ImageUp className="h-5 w-5" />
                </span>
                <p className="mt-3 font-landing-headline text-[15px] font-semibold text-zinc-950 dark:text-white">
                  Choose a Health Card Photo or Lock-Screen PNG
                </p>
                <p className="mt-1 max-w-md text-[12.5px] text-zinc-500 dark:text-zinc-400">
                  Decodes QR data locally using pure JS — works completely offline with zero image upload.
                </p>
                <span className="app-btn-primary mt-4 px-5 py-2 text-[12.5px]">
                  Select Image File
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="sr-only"
                />
              </label>
            </div>
          )}

          {mode === "paste" && (
            <form onSubmit={handlePasteSubmit} className="mt-5 space-y-3">
              <textarea
                rows={4}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder="Paste a Smart Hybrid QR URL (https://.../u/...#h=...) or HEALTHORE EMERGENCY ID text..."
                className="app-textarea app-mono text-[12.5px]"
              />
              <button type="submit" className="app-btn-primary px-5 py-2.5 text-[13px]">
                <QrCode className="h-4 w-4" />
                <span>Decode Health Card Offline</span>
              </button>
            </form>
          )}
        </section>
      )}
    </div>
  );
}
