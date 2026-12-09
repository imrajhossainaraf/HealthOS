"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ClipboardList, Clock, Download, Lock, Phone, Siren, X } from "lucide-react";
import { KEYS, useLocalState } from "@/lib/storage";
import {
  EmptyState,
  FormField,
  MetricTile,
  PageHeader,
  PropertyRow,
  SpecularTopLine,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";

const TYPE_META = {
  "SOS Activated": { Icon: Siren, tone: "rose" },
  "First Aid Accessed": { Icon: ClipboardList, tone: "indigo" },
  "Emergency Contact Called": { Icon: Phone, tone: "teal" },
};
const OUTCOMES = ["Resolved", "Hospital Visit", "Ongoing", "False Alarm"];

export default function EmergencyHistoryPage() {
  const [history, setHistory, hydrated] = useLocalState(KEYS.emergencyHistory, []);
  const [typeFilter, setTypeFilter] = useState("All");
  const [outcomeFilter, setOutcomeFilter] = useState("All");
  const [range, setRange] = useState({ from: "", to: "" });
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    if (!selected) return;
    const onKey = (e) => {
      if (e.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected]);

  const filtered = useMemo(
    () =>
      history.filter((e) => {
        const ts = new Date(e.timestamp).getTime();
        const fromOk = !range.from || ts >= new Date(range.from).getTime();
        const toOk = !range.to || ts <= new Date(range.to).getTime() + 86400000;
        return (
          (typeFilter === "All" || e.type === typeFilter) &&
          (outcomeFilter === "All" || e.outcome === outcomeFilter) &&
          fromOk &&
          toOk
        );
      }),
    [history, typeFilter, outcomeFilter, range]
  );

  const stats = useMemo(() => {
    const sos = history.filter((e) => e.type === "SOS Activated");
    const last = sos[0];
    return {
      sosThisYear: sos.filter(
        (e) => new Date(e.timestamp).getFullYear() === new Date().getFullYear()
      ).length,
      lastAgo: last ? relTime(last.timestamp) : "never",
      total: history.length,
    };
  }, [history]);

  const updateOutcome = (id, outcome) =>
    setHistory((h) => h.map((e) => (e.id === id ? { ...e, outcome } : e)));

  const remove = (id) => {
    setHistory((h) => h.filter((e) => e.id !== id));
    setSelected(null);
  };

  const exportJSON = () => {
    const blob = new Blob([JSON.stringify(history, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `healthore-emergency-timeline-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!hydrated) {
    return (
      <div className="mx-auto max-w-[1040px] space-y-5 px-4 py-8 sm:px-6">
        <div className="h-14 w-64 animate-pulse rounded-2xl bg-slate-950/[0.06] dark:bg-white/[0.06]" />
        <div className="grid gap-3.5 sm:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="app-panel h-24 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1040px] px-3.5 py-5 sm:px-6 sm:py-7">
      <PageHeader
        title="Incident Log"
        meta={
          <StatusBadge tone="neutral" mono>
            {history.length} total
          </StatusBadge>
        }
        description="Timestamped audit timeline of every SOS activation, first aid lookup, and emergency contact action stored in your account vault."
        actions={
          <button
            type="button"
            onClick={exportJSON}
            disabled={history.length === 0}
            className="app-btn-secondary px-4 py-2 text-[12.5px]"
          >
            <Download className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <span>Export JSON</span>
          </button>
        }
      />

      {/* KPI Strip */}
      <div className="mt-5 grid grid-cols-1 gap-3 sm:mt-6 sm:grid-cols-3 sm:gap-4">
        <MetricTile
          icon={Siren}
          tone="rose"
          label="SOS activations this year"
          value={String(stats.sosThisYear)}
        />
        <MetricTile
          icon={Clock}
          tone="purple"
          label="Last activation"
          value={stats.lastAgo}
        />
        <MetricTile
          icon={ClipboardList}
          tone="blue"
          label="Total logged events"
          value={String(stats.total)}
        />
      </div>

      {/* Filter Bar */}
      <div className="app-panel mt-5 grid grid-cols-2 gap-2 p-3 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5 sm:p-3.5">
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          aria-label="Filter by event type"
          className="app-select py-2 sm:w-auto sm:text-[13px]"
        >
          {["All", ...Object.keys(TYPE_META)].map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
        <select
          value={outcomeFilter}
          onChange={(e) => setOutcomeFilter(e.target.value)}
          aria-label="Filter by outcome"
          className="app-select py-2 sm:w-auto sm:text-[13px]"
        >
          {["All", ...OUTCOMES].map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
        <input
          type="date"
          value={range.from}
          onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))}
          title="From date"
          aria-label="From date"
          className="app-input app-mono py-2 sm:w-auto sm:text-[13px]"
        />
        <input
          type="date"
          value={range.to}
          onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))}
          title="To date"
          aria-label="To date"
          className="app-input app-mono py-2 sm:w-auto sm:text-[13px]"
        />
        {(range.from || range.to) && (
          <button
            type="button"
            onClick={() => setRange({ from: "", to: "" })}
            className="app-btn-secondary col-span-2 px-3 py-1.5 text-[12px] sm:col-span-1"
          >
            Clear dates
          </button>
        )}
      </div>

      {/* Timeline */}
      {filtered.length === 0 ? (
        <EmptyState
          className="mt-6 py-12"
          icon={Siren}
          iconTone="rose"
          title="No incidents logged"
          description="Activating an SOS beacon or logging emergency events from the Emergency console records timestamped entries here."
          action={
            <Link href="/emergency" className="app-btn-danger px-4 py-2 text-[12.5px]">
              Open Emergency Console
            </Link>
          }
        />
      ) : (
        <ol className="mt-6 ml-2 space-y-3 border-l border-black/[0.1] pl-5 sm:ml-0 dark:border-white/[0.1]">
          {filtered.map((e) => {
            const meta = TYPE_META[e.type];
            const Icon = meta?.Icon || ClipboardList;
            const nodeStyle =
              meta?.tone === "rose"
                ? "border-rose-500/30 bg-white text-rose-600 dark:border-rose-400/30 dark:bg-[#0e1017] dark:text-rose-400"
                : meta?.tone === "indigo"
                ? "border-violet-500/30 bg-white text-violet-600 dark:border-violet-400/30 dark:bg-[#0e1017] dark:text-violet-400"
                : "border-blue-500/30 bg-white text-blue-600 dark:border-blue-400/30 dark:bg-[#0e1017] dark:text-blue-400";
            return (
              <li key={e.id} className="relative">
                <span
                  className={`absolute -left-[1.72rem] top-4 grid h-6 w-6 place-items-center rounded-full border ${nodeStyle}`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <button
                  type="button"
                  onClick={() => setSelected(e)}
                  className="app-panel block w-full cursor-pointer p-4 text-left transition-[border-color] duration-150 hover:border-blue-300 dark:hover:border-blue-700"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-landing-headline text-[14.5px] font-semibold text-slate-950 dark:text-white">
                        {e.type}
                      </span>
                      <StatusBadge tone={outcomeTone(e.outcome)}>{e.outcome}</StatusBadge>
                    </div>
                    <span className="app-mono text-[11.5px] text-slate-500 dark:text-slate-400">
                      {fmt(e.timestamp)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[13px] text-slate-600 dark:text-slate-400">
                    {e.reason}
                    {e.beaconLevels?.length ? (
                      <span className="app-mono ml-1.5">
                        · Stage L{Math.max(...e.beaconLevels)}
                      </span>
                    ) : null}
                  </p>
                </button>
              </li>
            );
          })}
        </ol>
      )}

      <p className="mt-6 flex items-center gap-1.5 text-[12px] text-slate-500 dark:text-slate-400">
        <Lock className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
        <span>All incident logs stay private inside your encrypted account vault.</span>
      </p>

      {/* Detail Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close incident details"
            onClick={() => setSelected(null)}
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[4px]"
          />
          <div
            role="dialog"
            aria-label="Incident details"
            className="app-panel-elevated relative z-10 w-full max-w-md overflow-hidden p-6"
          >
            <SpecularTopLine />
            <div className="mb-4 flex items-start justify-between gap-3 border-b border-black/[0.07] pb-3.5 dark:border-white/[0.08]">
              <div>
                <h3 className="font-landing-headline text-[16.5px] font-semibold text-zinc-950 dark:text-white">
                  {selected.type}
                </h3>
                <p className="app-mono mt-0.5 text-[11.5px] text-zinc-500 dark:text-zinc-400">
                  {fmt(selected.timestamp)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close"
                className="grid h-8 w-8 cursor-pointer place-items-center rounded-full text-zinc-500 hover:bg-black/[0.05] hover:text-zinc-950 dark:hover:bg-white/[0.08] dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <dl className="app-inset divide-y divide-black/[0.06] px-3.5 py-1.5 dark:divide-white/[0.07]">
              <PropertyRow label="Reason" value={selected.reason || "—"} />
              <PropertyRow label="Location" value={selected.location || "—"} mono />
              <PropertyRow
                label="Beacon stages"
                value={selected.beaconLevels?.join(", ") || "—"}
                mono
              />
            </dl>

            <FormField label="Outcome" className="mt-4">
              <select
                value={selected.outcome}
                onChange={(e) => {
                  updateOutcome(selected.id, e.target.value);
                  setSelected({ ...selected, outcome: e.target.value });
                }}
                className="app-select"
              >
                {OUTCOMES.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </FormField>

            <div className="mt-5 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => remove(selected.id)}
                className="cursor-pointer text-[13px] font-medium text-rose-700 hover:underline dark:text-rose-400"
              >
                Delete entry
              </button>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="app-btn-primary px-5 py-2 text-[13px]"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function outcomeTone(outcome) {
  if (outcome === "Resolved") return "emerald";
  if (outcome === "Ongoing" || outcome === "Hospital Visit") return "rose";
  return "neutral";
}

function fmt(iso) {
  const d = new Date(iso);
  return isNaN(d) ? "—" : d.toLocaleString();
}

function relTime(iso) {
  const days = Math.floor((Date.now() - new Date(iso)) / 86400000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 14) return `${days}d ago`;
  return `${Math.floor(days / 7)}w ago`;
}
