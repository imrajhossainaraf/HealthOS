"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Pill,
  Send,
  ShieldPlus,
  Siren,
  Stethoscope,
  Thermometer,
  User,
} from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import { KEYS, useLocalState } from "@/lib/storage";
import { aiApi } from "@/lib/api";

const SUGGESTIONS = [
  { Icon: Siren, text: "What do I do if someone is choking?" },
  { Icon: ShieldPlus, text: "First aid for a deep cut that won't stop bleeding" },
  { Icon: Pill, text: "Explain my saved prescriptions and what to ask my doctor" },
  { Icon: Stethoscope, text: "Summarize my health profile" },
  { Icon: Thermometer, text: "I have a fever and body aches — when should I see a doctor?" },
  { Icon: Activity, text: "How do I recognize a stroke using FAST?" },
];

export default function AIAssistantPage() {
  const [profile] = useLocalState(KEYS.profile, {});
  const [prescriptions] = useLocalState(KEYS.prescriptions, []);
  const [messages, setMessages] = useLocalState(KEYS.profile + ":agent", []);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [aiOn, setAiOn] = useState(null); // null while loading, true/false after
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
              ? "Live AI Copilot is not configured on this server (missing OPENROUTER_API_KEY). For urgent help, call 999 or open the offline First Aid Library."
              : err?.message || "Live AI is temporarily unreachable. Please try again, or use offline First Aid / call 999.",
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const clear = () => setMessages([]);
  const empty = messages.length === 0;

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
      <div className="glass flex h-[calc(100vh-7rem)] max-h-[820px] min-h-[480px] flex-col overflow-hidden rounded-3xl">
        <div className="flex items-center gap-3 border-b border-border px-4 py-3 sm:px-5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary/10 ring-1 ring-primary/20">
            <BrandLogo className="h-6 w-auto shrink-0 object-contain" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h1 className="truncate font-display text-base font-bold sm:text-lg">HealthORE Care Copilot</h1>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  aiOn ? "bg-success/10 text-success" : "bg-surface-2 text-muted"
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${aiOn ? "bg-success" : "bg-muted"}`} />
                {aiOn === null ? "Checking…" : aiOn ? "Live AI" : "AI Unconfigured"}
              </span>
            </div>
            <p className="truncate text-xs text-muted">First aid · family care · prescriptions · your health profile</p>
          </div>
          {!empty && (
            <button
              type="button"
              onClick={clear}
              className="shrink-0 rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted hover:border-emergency/50 hover:text-emergency"
            >
              Clear
            </button>
          )}
        </div>

        {aiOn === false && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-warning/30 bg-warning/10 px-4 py-2.5 text-xs text-warning">
            <span>Live AI requires OPENROUTER_API_KEY on the server. Offline First Aid &amp; 999 remain available.</span>
            <div className="flex gap-2">
              <Link href="/emergency#first-aid" className="font-semibold underline">First Aid</Link>
              <a href="tel:999" className="font-semibold text-emergency underline">Call 999</a>
            </div>
          </div>
        )}

        <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-5">
          {empty ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-primary/10">
                <BrandLogo className="h-8 w-auto shrink-0 object-contain" />
              </span>
              <h2 className="mt-3 font-display text-xl font-bold">How can I help you today?</h2>
              <p className="mt-1 max-w-md text-sm text-muted">
                Ask me about first aid &amp; emergencies, your saved prescriptions, or your health profile.
              </p>
              <div className="mt-5 grid w-full max-w-xl gap-2 sm:grid-cols-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s.text}
                    type="button"
                    onClick={() => send(s.text)}
                    className="glass-hover flex items-center gap-3 rounded-xl border border-border bg-surface px-3 py-2.5 text-left text-sm hover:border-primary/40"
                  >
                    <s.Icon className="h-4 w-4 shrink-0 text-primary" />
                    <span className="text-text">{s.text}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m, i) => <Bubble key={i} role={m.role} text={m.text} unavailable={m.unavailable} />)
          )}

          {sending && (
            <div className="flex items-end gap-2">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary/10">
                <BrandLogo className="h-4 w-auto shrink-0 object-contain" />
              </span>
              <span className="inline-flex items-center gap-1 rounded-2xl rounded-bl-sm border border-border bg-surface px-3 py-3">
                <span className="h-2 w-2 animate-bounce rounded-full bg-muted [animation-delay:-0.3s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-muted [animation-delay:-0.15s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-muted" />
              </span>
            </div>
          )}
        </div>

        <div className="border-t border-border px-3 py-3 sm:px-4">
          <div className="flex items-end gap-2">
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
              className="max-h-32 flex-1 resize-none rounded-2xl border border-border bg-surface px-4 py-2.5 text-sm outline-none focus:border-primary/50 disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => send()}
              disabled={sending || !input.trim()}
              aria-label="Send"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary text-white transition-transform hover:scale-105 disabled:scale-100 disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[11px] text-muted">
            <AlertTriangle className="h-3.5 w-3.5 text-warning" />
            General guidance only — not a substitute for a doctor. In an emergency, call 999.
          </p>
        </div>
      </div>
    </div>
  );
}

function Bubble({ role, text, unavailable }) {
  const isUser = role === "user";
  return (
    <div className={`flex items-end gap-2 ${isUser ? "flex-row-reverse" : ""}`}>
      <span
        className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs ${
          isUser ? "bg-surface-2 text-muted" : "bg-primary/10"
        }`}
      >
        {isUser ? <User className="h-3.5 w-3.5" /> : <BrandLogo className="h-4 w-auto shrink-0 object-contain" />}
      </span>
      <div
        className={`inline-block max-w-[82%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
          isUser ? "rounded-br-sm bg-primary text-white" : "rounded-bl-sm border border-border bg-surface"
        }`}
      >
        {renderRich(text)}
        {unavailable && (
          <div className="mt-2 flex flex-wrap gap-2 border-t border-border pt-2 text-xs">
            <Link href="/emergency#first-aid" className="rounded-lg bg-primary/10 px-2.5 py-1 font-semibold text-primary">
              Offline First Aid
            </Link>
            <a href="tel:999" className="rounded-lg bg-emergency px-2.5 py-1 font-semibold text-white">
              Call 999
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
