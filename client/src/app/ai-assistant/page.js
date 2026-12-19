"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  PhoneCall,
  Pill,
  Send,
  ShieldAlert,
  ShieldPlus,
  Siren,
  Stethoscope,
  Thermometer,
  Trash2,
  User,
} from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import { KEYS, useLocalState } from "@/lib/storage";
import { aiApi } from "@/lib/api";
import { SpecularTopLine, StatusBadge } from "@/components/ui/WorkspacePrimitives";

const SUGGESTIONS = [
  {
    Icon: Siren,
    tone: "border-rose-500/20 bg-rose-500/[0.08] text-rose-600 dark:border-rose-400/25 dark:bg-rose-500/[0.12] dark:text-rose-400",
    text: "What do I do if someone is choking?",
  },
  {
    Icon: ShieldPlus,
    tone: "border-rose-500/20 bg-rose-500/[0.08] text-rose-600 dark:border-rose-400/25 dark:bg-rose-500/[0.12] dark:text-rose-400",
    text: "First aid for a deep cut that won't stop bleeding",
  },
  {
    Icon: Pill,
    tone: "border-blue-500/20 bg-blue-500/[0.08] text-blue-600 dark:border-blue-400/25 dark:bg-blue-500/[0.12] dark:text-blue-400",
    text: "Explain my saved prescriptions and what to ask my doctor",
  },
  {
    Icon: Stethoscope,
    tone: "border-violet-500/20 bg-violet-500/[0.08] text-violet-600 dark:border-violet-400/25 dark:bg-violet-500/[0.12] dark:text-violet-400",
    text: "Summarize my health profile",
  },
  {
    Icon: Thermometer,
    tone: "border-violet-500/20 bg-violet-500/[0.08] text-violet-600 dark:border-violet-400/25 dark:bg-violet-500/[0.12] dark:text-violet-400",
    text: "I have a fever and body aches — when should I see a doctor?",
  },
  {
    Icon: Activity,
    tone: "border-blue-500/20 bg-blue-500/[0.08] text-blue-600 dark:border-blue-400/25 dark:bg-blue-500/[0.12] dark:text-blue-400",
    text: "How do I recognize a stroke using FAST?",
  },
];

export default function AIAssistantPage() {
  const [profile] = useLocalState(KEYS.profile, {});
  const [prescriptions] = useLocalState(KEYS.prescriptions, []);
  const [messages, setMessages] = useLocalState(KEYS.profile + ":agent", []);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [aiOn, setAiOn] = useState(null);
  const scrollRef = useRef(null);

  useEffect(() => {
    let alive = true;
    aiApi
      .status()
      .then((s) => alive && setAiOn(Boolean(s?.enabled)))
      .catch(() => alive && setAiOn(false));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, sending]);

  const enrichedProfile = useMemo(() => {
    const medNames = (Array.isArray(prescriptions) ? prescriptions : [])
      .flatMap((p) => (Array.isArray(p.medicines) ? p.medicines : []))
      .map((m) => (m.dose ? `${m.name} (${m.dose})` : m.name))
      .filter(Boolean);
    return {
      ...profile,
      prescriptions: medNames.slice(0, 20),
    };
  }, [profile, prescriptions]);

  const send = async (text) => {
    const q = (text ?? input).trim();
    if (!q || sending) return;
    setInput("");

    const withUser = [...messages, { role: "user", text: q }];
    setMessages(withUser);
    setSending(true);

    try {
      const cleanHistory = withUser
        .filter((m) => !m.unavailable)
        .map((m) => ({
          role: m.role === "user" ? "user" : "bot",
          text: String(m.text || "").trim().slice(0, 1950),
        }))
        .filter((m) => m.text.length > 0)
        .slice(-20);
      const res = await aiApi.chat({
        copilot: "assistant",
        messages: cleanHistory,
        profile: enrichedProfile,
      });
      const reply = res?.reply?.trim();
      if (!reply) throw new Error("Empty AI response");
      setMessages((m) => [...m, { role: "bot", text: reply }]);
    } catch (err) {
      setMessages((m) => [
        ...m,
        {
          role: "bot",
          unavailable: true,
          text:
            err?.status === 503 || aiOn === false
              ? "Live AI Copilot is not configured on this server (missing OPENROUTER_API_KEY). For urgent help, call 999 or open the offline First Aid Library."
              : err?.message ||
                "Live AI is temporarily unreachable. Please try again, or use offline First Aid / call 999.",
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const clear = () => setMessages([]);
  const empty = messages.length === 0;

  return (
    <div className="mx-auto max-w-[920px] px-3 py-3 sm:px-6 sm:py-6">
      <div className="app-panel-elevated relative flex h-[calc(100dvh-10rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] max-h-[820px] min-h-[420px] flex-col overflow-hidden rounded-[20px] md:h-[calc(100dvh-10.75rem-env(safe-area-inset-bottom,0px))] lg:h-[calc(100dvh-8.5rem)]">
        <SpecularTopLine />

        {/* Clean Liquid-Glass Header */}
        <div className="flex items-center gap-2.5 border-b border-black/[0.07] px-3.5 py-3 sm:gap-3 sm:px-5 sm:py-4 dark:border-white/[0.08]">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-violet-500/20 bg-violet-500/[0.08] dark:border-violet-400/25 dark:bg-violet-500/[0.14]">
            <BrandLogo className="h-6 w-auto shrink-0 object-contain" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate font-landing-headline text-[16px] font-semibold tracking-[-0.02em] text-zinc-950 sm:text-[17px] dark:text-white">
                HealthORE Care Copilot
              </h1>
              <StatusBadge tone={aiOn ? "blue" : "neutral"} dot mono>
                {aiOn === null ? "Checking…" : aiOn ? "Live AI" : "Offline"}
              </StatusBadge>
            </div>
            <p className="truncate text-[12px] text-zinc-500 dark:text-zinc-400">
              First aid · family care · prescriptions · your health profile
            </p>
          </div>
          {!empty && (
            <button
              type="button"
              onClick={clear}
              className="app-btn-secondary px-3 py-1.5 text-[12px]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>

        {aiOn === false && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-violet-500/20 bg-violet-500/[0.07] px-5 py-2.5 text-[12px] text-violet-700 dark:text-violet-300">
            <span>
              Live AI requires OPENROUTER_API_KEY on the server. Offline First Aid &amp; 999 remain
              available.
            </span>
            <div className="flex gap-3">
              <Link href="/emergency#first-aid" className="font-semibold underline">
                First Aid
              </Link>
              <a
                href="tel:999"
                className="font-semibold text-rose-700 underline dark:text-rose-400"
              >
                Call 999
              </a>
            </div>
          </div>
        )}

        {/* Messages */}
        <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-3.5 py-4 sm:px-5 sm:py-5">
          {empty ? (
            <div className="flex min-h-full flex-col items-center justify-center py-2 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-2xl border border-slate-900/[0.08] bg-white shadow-xs sm:h-14 sm:w-14 dark:border-white/[0.1] dark:bg-white/[0.05]">
                <BrandLogo className="h-7 w-auto shrink-0 object-contain sm:h-8" />
              </span>
              <h2 className="mt-3.5 font-landing-headline text-[19px] font-semibold tracking-[-0.025em] text-slate-950 sm:mt-4 sm:text-[21px] dark:text-white">
                How can I help you today?
              </h2>
              <p className="mt-1.5 max-w-[48ch] text-[13px] leading-relaxed text-slate-500 sm:text-[13.5px] dark:text-slate-400">
                Ask about first aid steps, emergency precautions, your saved prescriptions, or your
                family health profile.
              </p>
              <div className="mt-5 grid w-full max-w-2xl grid-cols-1 gap-2 sm:mt-6 sm:grid-cols-2 sm:gap-2.5">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s.text}
                    type="button"
                    onClick={() => send(s.text)}
                    className="app-tile app-tile-interactive flex cursor-pointer items-center gap-2.5 px-3.5 py-2.5 text-left text-[12.5px] font-medium text-slate-800 sm:gap-3 sm:px-4 sm:py-3 sm:text-[13px] dark:text-slate-200"
                  >
                    <span
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border ${s.tone}`}
                    >
                      <s.Icon className="h-4 w-4" strokeWidth={2} />
                    </span>
                    <span>{s.text}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m, i) => (
              <Bubble key={i} role={m.role} text={m.text} unavailable={m.unavailable} />
            ))
          )}

          {sending && (
            <div className="flex items-end gap-2.5">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-violet-500/20 bg-violet-600/[0.08] dark:border-violet-400/25 dark:bg-violet-500/[0.14]">
                <BrandLogo className="h-4 w-auto shrink-0 object-contain" />
              </span>
              <span className="app-inset inline-flex items-center gap-1.5 rounded-2xl rounded-bl-sm px-3.5 py-3">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-violet-600/70 dark:bg-violet-400/70" />
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-violet-600/70 [animation-delay:160ms] dark:bg-violet-400/70" />
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-violet-600/70 [animation-delay:320ms] dark:bg-violet-400/70" />
              </span>
            </div>
          )}
        </div>

        {/* Composer */}
        <div className="border-t border-black/[0.07] px-3 py-3 sm:px-5 sm:py-3.5 dark:border-white/[0.08]">
          <div className="flex items-end gap-2.5">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              rows={1}
              disabled={sending}
              placeholder={sending ? "Thinking…" : "Message HealthORE Care Copilot…"}
              className="app-textarea max-h-32 flex-1 resize-none disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => send()}
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="app-btn-accent h-10.5 w-10.5 shrink-0 p-0"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-500 dark:text-slate-400">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            <span>
              General guidance only — not a substitute for a doctor. In an emergency, call{" "}
              <a
                href="tel:999"
                className="font-medium text-rose-700 hover:underline dark:text-rose-400"
              >
                999
              </a>
              .
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}

function Bubble({ role, text, unavailable }) {
  const isUser = role === "user";
  return (
    <div className={`flex items-end gap-2.5 ${isUser ? "flex-row-reverse" : ""}`}>
      <span
        className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border text-xs ${
          isUser
            ? "border-violet-500/20 bg-violet-500/[0.08] text-violet-600 dark:border-violet-400/25 dark:bg-violet-500/[0.14] dark:text-violet-300"
            : "border-blue-500/20 bg-blue-500/[0.08] dark:border-blue-400/25 dark:bg-blue-500/[0.12]"
        }`}
      >
        {isUser ? (
          <User className="h-3.5 w-3.5" />
        ) : (
          <BrandLogo className="h-4 w-auto shrink-0 object-contain" />
        )}
      </span>
      <div
        className={`inline-block max-w-[82%] whitespace-pre-line rounded-2xl px-4 py-2.5 text-[13.5px] leading-relaxed ${
          isUser
            ? "rounded-br-sm bg-violet-600 text-white"
            : "app-inset rounded-bl-sm text-zinc-900 dark:text-zinc-100"
        }`}
      >
        {renderRich(text)}
        {unavailable && (
          <div className="mt-2.5 flex flex-wrap gap-2 border-t border-black/[0.08] pt-2.5 dark:border-white/[0.08]">
            <Link href="/emergency#first-aid" className="app-btn-secondary px-3 py-1 text-[11.5px]">
              <ShieldAlert className="h-3 w-3 text-blue-600 dark:text-blue-400" />
              <span>Offline First Aid</span>
            </Link>
            <a href="tel:999" className="app-btn-danger px-3 py-1 text-[11.5px]">
              <PhoneCall className="h-3 w-3" />
              <span>Call 999</span>
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

function renderRich(text) {
  return String(text)
    .split(/(\*\*[^*]+\*\*)/g)
    .map((part, i) =>
      part.startsWith("**") && part.endsWith("**") ? (
        <strong key={i}>{part.slice(2, -2)}</strong>
      ) : (
        <span key={i}>{part}</span>
      )
    );
}
