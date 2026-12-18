"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  CalendarCheck,
  CheckCircle2,
  Clock,
  ExternalLink,
  Settings,
  Stethoscope,
  UserPlus,
  Video,
  XCircle,
} from "lucide-react";
import { appointmentApi, doctorDirectoryApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/lib/toast";
import {
  EmptyState,
  MetricTile,
  PageHeader,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";

const STATUS_TONE = {
  pending: "amber",
  confirmed: "blue",
  completed: "emerald",
  cancelled: "neutral",
};

export default function DoctorDashboardPage() {
  const { user } = useAuth();
  const { push } = useToast();

  const [doctor, setDoctor] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [drafts, setDrafts] = useState({});
  const [busyId, setBusyId] = useState(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [docRes, apptRes] = await Promise.all([
        doctorDirectoryApi.me(),
        appointmentApi.list({ role: "doctor" }),
      ]);
      setDoctor(docRes.doctor || null);
      setAppointments(apptRes.appointments || []);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    Promise.all([
      doctorDirectoryApi.me(),
      appointmentApi.list({ role: "doctor" }),
    ])
      .then(([docRes, apptRes]) => {
        if (cancelled) return;
        setDoctor(docRes.doctor || null);
        setAppointments(apptRes.appointments || []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const updateAppt = async (appt, status) => {
    setBusyId(appt.id);
    const d = drafts[appt.id] || {};
    try {
      await appointmentApi.update(appt.id, {
        status,
        ...(d.doctorNotes !== undefined ? { doctorNotes: d.doctorNotes } : {}),
        ...(d.meetingLink !== undefined ? { meetingLink: d.meetingLink } : {}),
      });
      push({ variant: "success", title: `Appointment ${status}` });
      await loadData();
    } catch (err) {
      push({ variant: "emergency", title: "Update failed", body: err?.message });
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1280px] space-y-5 px-4 py-8 sm:px-6">
        <div className="h-14 w-64 animate-pulse rounded-2xl bg-slate-950/[0.06] dark:bg-white/[0.06]" />
        <div className="app-panel h-64 animate-pulse" />
      </div>
    );
  }

  if (!doctor) {
    return (
      <div className="mx-auto max-w-[960px] px-4 py-10 sm:px-6">
        <EmptyState
          icon={Stethoscope}
          iconTone="blue"
          title="You haven't registered a Doctor Profile yet"
          description="Set up your specialty, consultation fee, chamber address, and weekly slots to appear in the Doctors Directory and receive bookings."
          action={
            <Link href="/appointments/register" className="app-btn-primary px-5 py-2.5 text-[13px]">
              <UserPlus className="h-4 w-4" />
              <span>Register as a Doctor</span>
            </Link>
          }
        />
      </div>
    );
  }

  const pendingCount = appointments.filter((a) => a.status === "pending").length;
  const confirmedCount = appointments.filter((a) => a.status === "confirmed").length;
  const completedCount = appointments.filter((a) => a.status === "completed").length;

  const visible =
    filter === "all" ? appointments : appointments.filter((a) => a.status === filter);

  return (
    <div className="mx-auto max-w-[1280px] px-3.5 py-5 sm:px-6 sm:py-7">
      <div className="mb-4">
        <Link href="/appointments" className="app-btn-secondary px-3.5 py-1.5 text-[12px]">
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Directory</span>
        </Link>
      </div>

      <PageHeader
        title={`Practice Dashboard · ${doctor.fullName}`}
        meta={
          <div className="flex items-center gap-2">
            {doctor.photoDataUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={doctor.photoDataUrl}
                alt={doctor.fullName}
                className="h-8 w-8 rounded-full border border-black/10 object-cover dark:border-white/15"
              />
            )}
            <StatusBadge tone="blue">{doctor.specialty}</StatusBadge>
          </div>
        }
        description="Confirm incoming patient requests, add telehealth links, attach clinical notes, and review attached 24h patient summaries."
        actions={
          <Link href="/appointments/register" className="app-btn-secondary px-4 py-2 text-[12.5px]">
            <Settings className="h-3.5 w-3.5" />
            <span>Edit Schedule &amp; Profile</span>
          </Link>
        }
      />

      <div className="mt-5 grid grid-cols-3 gap-3">
        <MetricTile icon={Clock} tone="purple" label="Pending" value={String(pendingCount)} />
        <MetricTile
          icon={CalendarCheck}
          tone="blue"
          label="Confirmed"
          value={String(confirmedCount)}
        />
        <MetricTile
          icon={CheckCircle2}
          tone="blue"
          label="Completed"
          value={String(completedCount)}
        />
      </div>

      <div className="mt-5 flex flex-wrap gap-1.5">
        {["all", "pending", "confirmed", "completed", "cancelled"].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setFilter(s)}
            className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-[12px] font-medium capitalize transition-colors ${
              filter === s
                ? "border-blue-500 bg-blue-600 text-white"
                : "border-black/[0.09] bg-white text-zinc-700 dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-zinc-300"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="mt-5">
        {visible.length === 0 ? (
          <EmptyState
            icon={CalendarCheck}
            iconTone="blue"
            title="No appointments in this queue"
            description="Patient bookings will appear here in real time."
          />
        ) : (
          <ul className="space-y-3.5">
            {visible.map((a) => {
              const draft = drafts[a.id] || {};
              return (
                <li key={a.id} className="app-panel space-y-3 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-landing-headline text-[16px] font-semibold text-zinc-950 dark:text-white">
                          {a.patientName}
                        </p>
                        <StatusBadge tone="neutral">{a.patientRelation}</StatusBadge>
                        <StatusBadge tone={STATUS_TONE[a.status] || "neutral"}>
                          {a.status}
                        </StatusBadge>
                      </div>
                      <p className="app-mono mt-0.5 text-[12px] text-zinc-600 dark:text-zinc-300">
                        {a.dateKey} · {a.startTime}–{a.endTime} ·{" "}
                        {a.mode === "online" ? "Online" : "In-Person"}
                        {a.patientPhone ? ` · ${a.patientPhone}` : ""}
                      </p>
                      {a.reason && (
                        <p className="mt-1 text-[13px] text-zinc-700 dark:text-zinc-300">
                          <strong>Reason:</strong> {a.reason}
                        </p>
                      )}
                    </div>

                    {a.summaryToken && (
                      <a
                        href={`/summary/${encodeURIComponent(a.summaryToken)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="app-btn-blue px-3.5 py-1.5 text-[12px]"
                      >
                        <span>View 24h Patient Summary</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>

                  {(a.status === "pending" || a.status === "confirmed") && (
                    <div className="grid grid-cols-1 gap-2.5 border-t border-black/[0.06] pt-3 sm:grid-cols-2 dark:border-white/[0.07]">
                      {a.mode === "online" && (
                        <input
                          className="app-input text-[12.5px]"
                          placeholder="Online video link (Google Meet / Zoom)"
                          value={draft.meetingLink ?? a.meetingLink ?? ""}
                          onChange={(e) =>
                            setDrafts((cur) => ({
                              ...cur,
                              [a.id]: { ...cur[a.id], meetingLink: e.target.value },
                            }))
                          }
                        />
                      )}
                      <input
                        className={`app-input text-[12.5px] ${a.mode === "online" ? "" : "sm:col-span-2"}`}
                        placeholder="Clinical notes / instructions for patient"
                        value={draft.doctorNotes ?? a.doctorNotes ?? ""}
                        onChange={(e) =>
                          setDrafts((cur) => ({
                            ...cur,
                            [a.id]: { ...cur[a.id], doctorNotes: e.target.value },
                          }))
                        }
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    {a.status === "pending" && (
                      <button
                        type="button"
                        disabled={busyId === a.id}
                        onClick={() => updateAppt(a, "confirmed")}
                        className="app-btn-primary px-4 py-1.5 text-[12.5px]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Confirm</span>
                      </button>
                    )}
                    {(a.status === "pending" || a.status === "confirmed") && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === a.id}
                          onClick={() => updateAppt(a, "completed")}
                          className="app-btn-emerald px-4 py-1.5 text-[12.5px]"
                        >
                          <Video className="h-3.5 w-3.5" />
                          <span>Mark Completed</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === a.id}
                          onClick={() => updateAppt(a, "cancelled")}
                          className="app-btn-danger-soft px-3.5 py-1.5 text-[12.5px]"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Cancel</span>
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
