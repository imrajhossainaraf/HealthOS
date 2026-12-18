"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  HeartPulse,
  Phone,
  Search,
  ShieldAlert,
  Siren,
  Volume2,
  VolumeX,
  WifiOff,
  XCircle,
} from "lucide-react";
import { FIRST_AID_PLAYBOOKS } from "@/lib/firstAidPlaybooks";
import { useI18n } from "@/lib/i18n";
import {
  PageHeader,
  PanelHeader,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";

export default function FirstAidPage() {
  const { lang, setLang } = useI18n();
  const [query, setQuery] = useState("");
  const [severity, setSeverity] = useState("all");
  const [selectedId, setSelectedId] = useState(FIRST_AID_PLAYBOOKS[0].id);
  const [checkedSteps, setCheckedSteps] = useState({});

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FIRST_AID_PLAYBOOKS.filter((pb) => {
      if (severity !== "all" && pb.severity !== severity) return false;
      if (!q) return true;
      const content = pb[lang] || pb.en;
      return (
        content.title.toLowerCase().includes(q) ||
        content.summary.toLowerCase().includes(q) ||
        pb.category.toLowerCase().includes(q) ||
        pb.code.toLowerCase().includes(q)
      );
    });
  }, [query, severity, lang]);

  const activePlaybook = useMemo(
    () => filtered.find((p) => p.id === selectedId) || filtered[0] || FIRST_AID_PLAYBOOKS[0],
    [filtered, selectedId]
  );

  const copy = activePlaybook[lang] || activePlaybook.en;

  const toggleStep = (pbId, idx) => {
    const key = `${pbId}:${idx}`;
    setCheckedSteps((cur) => ({ ...cur, [key]: !cur[key] }));
  };

  return (
    <div className="mx-auto max-w-[1280px] px-3.5 py-5 sm:px-6 sm:py-7">
      <PageHeader
        title={lang === "bn" ? "অফলাইন প্রাথমিক চিকিৎসা প্লেবুক" : "Offline First-Aid Playbooks"}
        meta={
          <StatusBadge tone="emerald" dot>
            <WifiOff className="h-3 w-3" />
            <span>{lang === "bn" ? "অফলাইনেও কাজ করে" : "Works Offline"}</span>
          </StatusBadge>
        }
        description={
          lang === "bn"
            ? "ইন্টারনেট না থাকলেও জরুরি মুহূর্তে ধাপে ধাপে জীবনরক্ষাকারী নির্দেশনা।"
            : "Instant, zero-network emergency action guides with CPR metronome, step checklists, and critical myth-busters."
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
            <a href="tel:999" className="app-btn-danger px-4 py-2 text-[12.5px]">
              <Phone className="h-3.5 w-3.5" />
              <span>Call 999</span>
            </a>
            <Link href="/emergency?sos=1" className="app-btn-secondary px-3.5 py-2 text-[12.5px]">
              <Siren className="h-3.5 w-3.5 text-rose-600" />
              <span>Trigger SOS</span>
            </Link>
          </div>
        }
      />

      {/* Search & Severity Filter */}
      <section className="app-panel mt-5 flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            className="app-input pl-9"
            placeholder={
              lang === "bn"
                ? "জরুরি অবস্থা খুঁজুন (যেমন CPR, পোড়া, ডেঙ্গু, সাপ)…"
                : "Search emergency (CPR, choking, burns, dengue, snakebite)…"
            }
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="app-pill-tabs">
          {[
            { id: "all", label: lang === "bn" ? "সবগুলো" : "All (10)" },
            { id: "critical", label: lang === "bn" ? "অতি জরুরি" : "Critical" },
            { id: "urgent", label: lang === "bn" ? "দ্রুত" : "Urgent" },
          ].map((s) => (
            <button
              key={s.id}
              type="button"
              data-active={severity === s.id}
              onClick={() => setSeverity(s.id)}
              className="app-pill-tab"
            >
              {s.label}
            </button>
          ))}
        </div>
      </section>

      {/* Main Split: Playbook Selector (4 cols) + Active Guide (8 cols) */}
      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
        <aside className="space-y-2 lg:col-span-4">
          {filtered.map((pb) => {
            const c = pb[lang] || pb.en;
            const active = activePlaybook.id === pb.id;
            return (
              <button
                key={pb.id}
                type="button"
                onClick={() => setSelectedId(pb.id)}
                className={`app-panel flex w-full cursor-pointer items-center justify-between gap-3 p-3.5 text-left transition-colors ${
                  active
                    ? "border-blue-500/45 bg-blue-500/[0.06] ring-1 ring-blue-500/20 dark:border-violet-400/45 dark:bg-violet-500/[0.12]"
                    : "hover:border-black/[0.18] dark:hover:border-white/[0.18]"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="app-mono rounded-md border border-blue-500/25 bg-blue-500/[0.08] px-1.5 py-0.5 text-[10px] font-bold text-blue-700 dark:text-blue-300">
                      {pb.code}
                    </span>
                    <StatusBadge tone={pb.severity === "critical" ? "rose" : "amber"}>
                      {pb.severity}
                    </StatusBadge>
                  </div>
                  <p className="mt-1.5 truncate font-landing-headline text-[14px] font-semibold text-zinc-950 dark:text-white">
                    {c.title}
                  </p>
                  <p className="truncate text-[12px] text-zinc-500 dark:text-zinc-400">
                    {c.summary}
                  </p>
                </div>
              </button>
            );
          })}
        </aside>

        <section className="app-panel space-y-5 p-5 sm:p-6 lg:col-span-8">
          <PanelHeader
            icon={HeartPulse}
            iconTone={activePlaybook.severity === "critical" ? "rose" : "blue"}
            title={copy.title}
            subtitle={copy.summary}
            action={
              <StatusBadge tone={activePlaybook.severity === "critical" ? "rose" : "amber"}>
                {activePlaybook.category}
              </StatusBadge>
            }
          />

          {/* When to Call 999 Immediately */}
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/[0.08] p-4 text-[13px] text-rose-800 dark:text-rose-200">
            <p className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{lang === "bn" ? "কখন তৎক্ষণাৎ ৯৯৯-এ কল করবেন" : "When to Call 999 Immediately"}</span>
            </p>
            <p className="mt-1 leading-relaxed">{copy.whenToCall999}</p>
          </div>

          {/* Built-in 110 BPM CPR Metronome */}
          {activePlaybook.hasCprMetronome && <CprMetronome lang={lang} />}

          {/* Checkable Action Steps */}
          <div>
            <h3 className="mb-3 font-landing-headline text-[15px] font-semibold text-zinc-950 dark:text-white">
              {lang === "bn" ? "করণীয় ধাপসমূহ (ট্যাপ করে টিক দিন)" : "Action Steps (Tap to Check Off)"}
            </h3>
            <ol className="space-y-2.5">
              {copy.steps.map((step, idx) => {
                const done = Boolean(checkedSteps[`${activePlaybook.id}:${idx}`]);
                return (
                  <li key={idx}>
                    <button
                      type="button"
                      onClick={() => toggleStep(activePlaybook.id, idx)}
                      className={`app-inset flex w-full cursor-pointer items-start gap-3 p-3.5 text-left transition-colors ${
                        done ? "border-emerald-500/35 bg-emerald-500/[0.06]" : ""
                      }`}
                    >
                      <span
                        className={`app-mono mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold ${
                          done
                            ? "bg-emerald-600 text-white"
                            : "bg-blue-600/12 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300"
                        }`}
                      >
                        {done ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                      </span>
                      <span
                        className={`text-[13.5px] leading-relaxed ${
                          done
                            ? "text-zinc-500 line-through dark:text-zinc-400"
                            : "text-zinc-800 dark:text-zinc-100"
                        }`}
                      >
                        {step}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>

          {/* Do vs Never Do Myth-Busters */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="app-inset border-emerald-500/25 bg-emerald-500/[0.05] p-4">
              <p className="flex items-center gap-1.5 text-[13px] font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                <span>{lang === "bn" ? "অবশ্যই করবেন" : "Do"}</span>
              </p>
              <ul className="mt-2 space-y-1.5 text-[12.5px] text-zinc-700 dark:text-zinc-300">
                {copy.dos.map((d, i) => (
                  <li key={i}>• {d}</li>
                ))}
              </ul>
            </div>

            <div className="app-inset border-rose-500/25 bg-rose-500/[0.05] p-4">
              <p className="flex items-center gap-1.5 text-[13px] font-semibold text-rose-700 dark:text-rose-300">
                <XCircle className="h-4 w-4" />
                <span>{lang === "bn" ? "কখনোই করবেন না" : "Never Do"}</span>
              </p>
              <ul className="mt-2 space-y-1.5 text-[12.5px] text-zinc-700 dark:text-zinc-300">
                {copy.donts.map((d, i) => (
                  <li key={i}>• {d}</li>
                ))}
              </ul>
            </div>
          </div>

          <p className="flex items-center gap-1.5 text-[11.5px] text-zinc-500 dark:text-zinc-400">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
            <span>
              {lang === "bn"
                ? "এই নির্দেশিকা জরুরি প্রাথমিক সহায়তার জন্য — সর্বদা পেশাদার চিকিৎসা সেবা নিন।"
                : "Emergency reference guide — always call 999 or seek qualified medical care as soon as possible."}
            </span>
          </p>
        </section>
      </div>
    </div>
  );
}

function CprMetronome({ lang }) {
  const [running, setRunning] = useState(false);
  const [beat, setBeat] = useState(false);
  const audioCtxRef = useRef(null);

  useEffect(() => {
    if (!running) {
      return undefined;
    }
    const intervalMs = Math.round(60_000 / 110); // 110 BPM
    const tick = () => {
      setBeat((b) => !b);
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        if (!audioCtxRef.current) audioCtxRef.current = new Ctx();
        const ctx = audioCtxRef.current;
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = 880;
        gain.gain.setValueAtTime(0.18, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.07);
      } catch {
        /* ignore audio restrictions */
      }
    };
    tick();
    const id = setInterval(tick, intervalMs);
    return () => clearInterval(id);
  }, [running]);

  useEffect(() => {
    return () => {
      audioCtxRef.current?.close?.().catch(() => {});
    };
  }, []);

  return (
    <div className="app-inset flex flex-wrap items-center justify-between gap-3 border-blue-500/30 bg-blue-500/[0.06] p-4">
      <div className="flex items-center gap-3">
        <span
          className={`grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 transition-transform duration-100 ${
            running && beat
              ? "scale-110 border-rose-500 bg-rose-600 text-white"
              : "border-blue-500/35 bg-white text-blue-600 dark:bg-white/[0.05] dark:text-blue-300"
          }`}
        >
          <HeartPulse className="h-5 w-5" />
        </span>
        <div>
          <p className="font-landing-headline text-[14px] font-semibold text-zinc-950 dark:text-white">
            {lang === "bn" ? "১১০ BPM সিপিআর মেট্রোনোম" : "110 BPM CPR Compression Metronome"}
          </p>
          <p className="text-[12px] text-zinc-500 dark:text-zinc-400">
            {lang === "bn"
              ? "প্রতি বিটে বুকের মাঝখানে ৫–৬ সেমি চাপ দিন।"
              : "Push hard & fast on every beat (100–120 compressions/min target)."}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setRunning((r) => !r)}
        className={`px-4 py-2 text-[12.5px] ${running ? "app-btn-danger" : "app-btn-primary"}`}
      >
        {running ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        <span>
          {running
            ? lang === "bn"
              ? "থামান"
              : "Stop Beat"
            : lang === "bn"
            ? "বিট চালু করুন"
            : "Start 110 BPM"}
        </span>
      </button>
    </div>
  );
}
