"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Sparkles,
  Send,
  X,
  Trash2,
  PhoneCall,
  ShieldAlert,
  Maximize2,
  User,
} from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import { KEYS, useLocalState } from "@/lib/storage";
import { aiApi } from "@/lib/api";
import { useActiveMember } from "@/lib/activeMember";
import { useCopilot } from "@/lib/copilot";
import { useAuth } from "@/lib/auth";
import { SpecularTopLine, StatusBadge } from "@/components/ui/WorkspacePrimitives";

const QUICK_PROMPTS = [
  "Summarize the active health profile and key precautions",
  "First aid steps for severe bleeding",
  "What questions should I ask a doctor about current prescriptions?",
];

export default function CopilotDrawer() {
  const { status } = useAuth();
  const { open, setOpen } = useCopilot();
  const { activeMember } = useActiveMember();
  const [prescriptions] = useLocalState(KEYS.prescriptions, []);
  const [messages, setMessages] = useLocalState(KEYS.profile + ":agent", []);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [aiOn, setAiOn] = useState(null);
  const scrollRef = useRef(null);

  useEffect(() => {
    if (status !== "authed" || !open) return;
    let alive = true;
    aiApi
      .status()
      .then((s) => alive && setAiOn(Boolean(s?.enabled)))
      .catch(() => alive && setAiOn(false));
    return () => {
      alive = false;
    };
  }, [status, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  useEffect(() => {
    if (!open) return;
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, sending, open]);

  const enrichedProfile = useMemo(() => {
    const p = activeMember?.profile || {};
    const medNames = activeMember?.isSelf
      ? (Array.isArray(prescriptions) ? prescriptions : [])
          .flatMap((rx) => (Array.isArray(rx.medicines) ? rx.medicines : []))
          .map((m) => (m.dose ? `${m.name} (${m.dose})` : m.name))
          .filter(Boolean)
      : [];
    return {
      ...p,
      ...(medNames.length ? { prescriptions: medNames.slice(0, 20) } : {}),
    };
  }, [activeMember, prescriptions]);

  if (status !== "authed" || !open) return null;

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
              ? "Live AI Copilot requires OPENROUTER_API_KEY on the server. For urgent help, call 999 or open Offline First Aid."
              : err?.message || "Live AI is temporarily unreachable. Please try again.",
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close AI Care Copilot"
        onClick={() => setOpen(false)}
        className="fixed inset-0 bg-slate-950/40 backdrop-blur-[4px]"
      />
      <aside
        role="dialog"
        aria-label="AI Care Copilot"
        className="app-panel-elevated relative z-10 flex h-dvh w-full max-w-[420px] flex-col overflow-hidden rounded-none border-y-0 border-r-0 sm:rounded-l-[24px]"
      >
        <SpecularTopLine />

        {/* Seamless Liquid-Glass Header */}
        <div className="flex items-center justify-between gap-2 border-b border-black/[0.07] px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3.5 sm:px-5 sm:py-4 dark:border-white/[0.08]">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-violet-500/20 bg-violet-500/[0.08] text-violet-600 dark:border-violet-400/25 dark:bg-violet-500/[0.14] dark:text-violet-300">
              <Sparkles className="h-4 w-4" strokeWidth={1.9} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate font-landing-headline text-[14.5px] font-semibold tracking-[-0.02em] text-zinc-950 dark:text-white">
                  AI Care Copilot
                </h2>
                <StatusBadge tone={aiOn ? "blue" : "neutral"} dot mono>
                  {aiOn === null ? "Checking" : aiOn ? "Live" : "Offline"}
                </StatusBadge>
              </div>
              <p className="truncate text-[11.5px] text-zinc-500 dark:text-zinc-400">
                Context:{" "}
                {activeMember.isSelf
                  ? "Myself"
                  : `${activeMember.name} · ${activeMember.relation}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages([])}
                title="Clear conversation"
                aria-label="Clear conversation"
                className="grid h-8 w-8 cursor-pointer place-items-center rounded-full text-zinc-500 transition-colors hover:bg-black/[0.05] hover:text-rose-600 dark:text-zinc-400 dark:hover:bg-white/[0.08] dark:hover:text-rose-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <Link
              href="/ai-assistant"
              onClick={() => setOpen(false)}
              title="Open full screen"
              aria-label="Open full screen"
              className="grid h-8 w-8 place-items-center rounded-full text-zinc-500 transition-colors hover:bg-black/[0.05] hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close"
              className="grid h-8 w-8 cursor-pointer place-items-center rounded-full text-zinc-500 transition-colors hover:bg-black/[0.05] hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Transcript */}
        <div ref={scrollRef} className="flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-4 py-4">
          {messages.length === 0 ? (
            <div className="flex min-h-full flex-col justify-center">
              <div className="app-inset p-5 text-center">
                <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl border border-black/[0.08] bg-white dark:border-white/[0.1] dark:bg-white/[0.05]">
                  <BrandLogo className="h-6.5 w-auto shrink-0 object-contain" />
                </span>
                <p className="mt-3 font-landing-headline text-[14.5px] font-semibold text-zinc-950 dark:text-white">
                  Context-aware clinical guidance
                </p>
                <p className="mt-1 text-[12.5px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                  Using {activeMember.isSelf ? "your" : `${activeMember.name}'s`} saved profile,
                  allergies, and medications.
                </p>
              </div>
              <div className="mt-4 space-y-2">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => send(q)}
                    className="app-tile app-tile-interactive w-full cursor-pointer px-3.5 py-2.5 text-left text-[12.5px] font-medium text-slate-800 dark:text-slate-200"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m, i) => {
              const isUser = m.role === "user";
              return (
                <div key={i} className={`flex items-end gap-2 ${isUser ? "flex-row-reverse" : ""}`}>
                  <span
                    className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border ${
                      isUser
                        ? "border-violet-500/20 bg-violet-500/[0.09] text-violet-600 dark:border-violet-400/25 dark:bg-violet-500/[0.14] dark:text-violet-300"
                        : "border-blue-500/20 bg-blue-500/[0.08] dark:border-blue-400/25 dark:bg-blue-500/[0.12]"
                    }`}
                  >
                    {isUser ? (
                      <User className="h-3.5 w-3.5" />
                    ) : (
                      <BrandLogo className="h-3.5 w-auto shrink-0 object-contain" />
                    )}
                  </span>
                  <div
                    className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                      isUser
                        ? "rounded-br-sm bg-violet-600 text-white"
                        : "app-inset rounded-bl-sm text-zinc-900 dark:text-zinc-100"
                    }`}
                  >
                    {m.text}
                    {m.unavailable && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-black/[0.08] pt-2.5 dark:border-white/[0.08]">
                        <Link
                          href="/emergency#first-aid"
                          onClick={() => setOpen(false)}
                          className="app-btn-secondary px-2.5 py-1 text-[11px]"
                        >
                          <ShieldAlert className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                          First Aid
                        </Link>
                        <a
                          href="tel:999"
                          className="app-btn-danger px-2.5 py-1 text-[11px]"
                        >
                          <PhoneCall className="h-3 w-3" />
                          Call 999
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex items-center gap-2 text-[12px] text-slate-500 dark:text-slate-400">
              <span className="grid h-6.5 w-6.5 place-items-center rounded-full border border-violet-500/25 bg-violet-600/[0.08] dark:border-violet-400/25 dark:bg-violet-500/[0.14]">
                <BrandLogo className="h-3.5 w-auto shrink-0 object-contain" />
              </span>
              <span>Thinking…</span>
            </div>
          )}
        </div>

        {/* Composer */}
        <div className="border-t border-black/[0.07] px-3.5 pt-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] dark:border-white/[0.08]">
          <div className="flex items-end gap-2">
            <textarea
              rows={1}
              value={input}
              disabled={sending}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              placeholder="Ask about symptoms, prescriptions, or first aid…"
              className="app-textarea max-h-28 flex-1 resize-none sm:text-[13px] disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => send()}
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="app-btn-accent h-10 w-10 shrink-0 p-0"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-2 text-center text-[11px] text-slate-500 dark:text-slate-400">
            Informational guidance only · Call{" "}
            <a href="tel:999" className="font-medium text-rose-700 hover:underline dark:text-rose-400">
              999
            </a>{" "}
            in emergencies
          </p>
        </div>
      </aside>
    </div>
  );
}
