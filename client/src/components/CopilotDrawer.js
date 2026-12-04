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
      const res = await aiApi.chat({
        copilot: "assistant",
        messages: withUser.slice(-20),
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
        className="fixed inset-0 bg-slate-950/40 backdrop-blur-[2px]"
      />
      <aside
        role="dialog"
        aria-label="AI Care Copilot"
        className="glass-sidebar relative z-10 flex h-full w-full max-w-md flex-col border-l border-border shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <Sparkles className="h-4 w-4" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate font-display text-sm font-bold text-text">
                  AI Care Copilot
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    aiOn ? "bg-success/10 text-success" : "bg-surface-2 text-muted"
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${aiOn ? "bg-success" : "bg-muted"}`} />
                  {aiOn === null ? "Checking" : aiOn ? "Live" : "Unconfigured"}
                </span>
              </div>
              <p className="truncate text-[11px] text-muted">
                Context: {activeMember.isSelf ? "Myself" : `${activeMember.name} · ${activeMember.relation}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages([])}
                title="Clear conversation"
                className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-emergency"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <Link
              href="/ai-assistant"
              onClick={() => setOpen(false)}
              title="Open full screen"
              className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-text"
            >
              <Maximize2 className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close"
              className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-text"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Transcript */}
        <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col justify-center">
              <div className="rounded-2xl border border-border bg-base p-4 text-center">
                <BrandLogo className="mx-auto h-8 w-auto shrink-0 object-contain" />
                <p className="mt-2 font-display text-sm font-semibold text-text">
                  Context-aware guidance
                </p>
                <p className="mt-1 text-xs text-muted">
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
                    className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-left text-xs font-medium text-text transition hover:border-primary/40 hover:bg-base"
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
                    className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${
                      isUser ? "bg-surface-2 text-muted" : "bg-primary/10"
                    }`}
                  >
                    {isUser ? <User className="h-3.5 w-3.5" /> : <BrandLogo className="h-3.5 w-auto shrink-0 object-contain" />}
                  </span>
                  <div
                    className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                      isUser
                        ? "rounded-br-sm bg-primary text-white"
                        : "rounded-bl-sm border border-border bg-base text-text"
                    }`}
                  >
                    {m.text}
                    {m.unavailable && (
                      <div className="mt-2 flex flex-wrap gap-1.5 border-t border-border pt-2">
                        <Link
                          href="/emergency#first-aid"
                          onClick={() => setOpen(false)}
                          className="inline-flex items-center gap-1 rounded-lg bg-primary/10 px-2 py-1 text-[11px] font-semibold text-primary"
                        >
                          <ShieldAlert className="h-3 w-3" /> First Aid
                        </Link>
                        <a
                          href="tel:999"
                          className="inline-flex items-center gap-1 rounded-lg bg-emergency px-2 py-1 text-[11px] font-semibold text-white"
                        >
                          <PhoneCall className="h-3 w-3" /> Call 999
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex items-center gap-2 text-xs text-muted">
              <span className="grid h-6 w-6 place-items-center rounded-full bg-primary/10">
                <BrandLogo className="h-3.5 w-auto shrink-0 object-contain" />
              </span>
              <span>Thinking…</span>
            </div>
          )}
        </div>

        {/* Composer */}
        <div className="border-t border-border p-3">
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
              className="max-h-28 flex-1 resize-none rounded-xl border border-border bg-base px-3 py-2 text-xs outline-none focus:border-primary/60 disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => send()}
              disabled={sending || !input.trim()}
              aria-label="Send"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary text-white disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-1.5 text-center text-[10px] text-muted">
            Informational guidance only · Call 999 in emergencies
          </p>
        </div>
      </aside>
    </div>
  );
}
