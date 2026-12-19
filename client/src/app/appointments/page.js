"use client";

import Link from "next/link";
import { Suspense, useDeferredValue, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  BadgeCheck,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  Phone,
  Search,
  Sparkles,
  Stethoscope,
  UserPlus,
  UsersRound,
  Video,
  X,
} from "lucide-react";
import { DOCTOR_SPECIALTIES } from "@/lib/doctorSpecialties";
import { KEYS, useLocalState } from "@/lib/storage";
import { matchesMember, normalizeMemberId } from "@/lib/memberScope";
import { appointmentApi, doctorDirectoryApi, summaryApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useActiveMember } from "@/lib/activeMember";
import { useLocation } from "@/lib/location";
import { useToast } from "@/lib/toast";
import {
  EmptyState,
  FormField,
  PageHeader,
  SpecularTopLine,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";

const APPT_TONE = {
  pending: "amber",
  confirmed: "blue",
  completed: "emerald",
  cancelled: "neutral",
};

function next7Days() {
  const out = [];
  const base = new Date();
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(base.getTime() + i * 86_400_000);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    out.push({
      dateKey: `${y}-${m}-${day}`,
      label:
        i === 0
          ? "Today"
          : i === 1
          ? "Tomorrow"
          : d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }),
    });
  }
  return out;
}

export default function AppointmentsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1280px] space-y-5 px-4 py-7 sm:px-6">
          <div className="h-14 w-64 animate-pulse rounded-2xl bg-slate-950/[0.06] dark:bg-white/[0.06]" />
          <div className="app-panel h-64 animate-pulse" />
        </div>
      }
    >
      <AppointmentsHub />
    </Suspense>
  );
}

function AppointmentsHub() {
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { members, activeMemberId } = useActiveMember();
  const { coords } = useLocation();
  const { push } = useToast();

  const [profile] = useLocalState(KEYS.profile, {});
  const [contacts] = useLocalState(KEYS.emergencyContacts, []);
  const [prescriptions] = useLocalState(KEYS.prescriptions, []);

  const preselectMemberId = searchParams.get("memberId");
  const preselectDoctorId = searchParams.get("doctorId");
  const preselectSpecialty = searchParams.get("specialty");
  const initialSpecialty =
    preselectSpecialty && DOCTOR_SPECIALTIES.includes(preselectSpecialty)
      ? preselectSpecialty
      : "All";

  const [tab, setTab] = useState("directory");
  const [myDoctor, setMyDoctor] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [loadingDoctors, setLoadingDoctors] = useState(true);
  const [bookings, setBookings] = useState([]);
  const [loadingBookings, setLoadingBookings] = useState(false);

  const [q, setQ] = useState("");
  const deferredQ = useDeferredValue(q);
  const [specialty, setSpecialty] = useState(initialSpecialty);
  const [modeFilter, setModeFilter] = useState("all");
  const [areaFilter, setAreaFilter] = useState("");
  const deferredArea = useDeferredValue(areaFilter);

  const [bookingDoctor, setBookingDoctor] = useState(null);

  useEffect(() => {
    if (!user?.id) return;
    doctorDirectoryApi
      .me()
      .then((res) => setMyDoctor(res.doctor || null))
      .catch(() => {});
  }, [user?.id]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setLoadingDoctors(true);
    });
    doctorDirectoryApi
      .list({
        q: deferredQ,
        specialty,
        mode: modeFilter,
        area: deferredArea,
        ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
      })
      .then((res) => {
        if (!cancelled) setDoctors(res.doctors || []);
      })
      .catch(() => {
        if (!cancelled) setDoctors([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingDoctors(false);
      });
    return () => {
      cancelled = true;
    };
  }, [deferredQ, specialty, modeFilter, deferredArea, coords]);

  useEffect(() => {
    if (!preselectDoctorId || doctors.length === 0) return;
    const match = doctors.find((d) => d.id === preselectDoctorId);
    if (match) {
      queueMicrotask(() => setBookingDoctor(match));
    }
  }, [preselectDoctorId, doctors]);

  const loadBookings = () => {
    if (!user?.id) return;
    setLoadingBookings(true);
    appointmentApi
      .list({ role: "patient" })
      .then((res) => setBookings(res.appointments || []))
      .catch(() => {})
      .finally(() => setLoadingBookings(false));
  };

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setLoadingBookings(true);
    });
    appointmentApi
      .list({ role: "patient" })
      .then((res) => {
        if (!cancelled) setBookings(res.appointments || []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingBookings(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const cancelBooking = async (id) => {
    try {
      await appointmentApi.update(id, { status: "cancelled", cancelReason: "Cancelled by patient" });
      push({ variant: "info", title: "Appointment cancelled" });
      loadBookings();
    } catch (err) {
      push({ variant: "emergency", title: "Could not cancel", body: err?.message });
    }
  };

  return (
    <div className="mx-auto max-w-[1280px] px-3.5 py-5 sm:px-6 sm:py-7">
      <PageHeader
        title="Doctors & Appointments"
        meta={
          <StatusBadge tone="emerald" mono>
            {doctors.length} doctor{doctors.length === 1 ? "" : "s"}
          </StatusBadge>
        }
        description="Browse registered physicians, book in-person or online consultations for yourself or any family member, and manage your practice."
        actions={
          myDoctor ? (
            <>
              <Link href="/appointments/doctor" className="app-btn-primary px-4 py-2 text-[12.5px]">
                <CalendarCheck className="h-3.5 w-3.5" />
                <span>Doctor Dashboard</span>
              </Link>
              <Link href="/appointments/register" className="app-btn-secondary px-3.5 py-2 text-[12.5px]">
                <span>Edit My Practice</span>
              </Link>
            </>
          ) : (
            <Link href="/appointments/register" className="app-btn-accent px-4 py-2 text-[12.5px]">
              <UserPlus className="h-3.5 w-3.5" />
              <span>Register as a Doctor</span>
            </Link>
          )
        }
      />

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" className="app-pill-tabs">
          <button
            role="tab"
            type="button"
            aria-selected={tab === "directory"}
            data-active={tab === "directory"}
            onClick={() => setTab("directory")}
            className="app-pill-tab"
          >
            <Stethoscope className="h-3.5 w-3.5" />
            <span>Find a Doctor</span>
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={tab === "bookings"}
            data-active={tab === "bookings"}
            onClick={() => setTab("bookings")}
            className="app-pill-tab"
          >
            <CalendarCheck className="h-3.5 w-3.5" />
            <span>My Bookings ({bookings.length})</span>
          </button>
        </div>
      </div>

      {tab === "directory" && (
        <>
          {/* Filter Bar */}
          <section className="app-panel mt-5 space-y-3 p-4 sm:p-5">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  className="app-input pl-9"
                  placeholder="Doctor name, clinic, or degree…"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>
              <select
                className="app-select"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                aria-label="Filter by specialty"
              >
                <option value="All">All Specialties</option>
                {DOCTOR_SPECIALTIES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <input
                className="app-input"
                placeholder="Area / City (e.g. Dhanmondi)"
                value={areaFilter}
                onChange={(e) => setAreaFilter(e.target.value)}
              />
              <select
                className="app-select"
                value={modeFilter}
                onChange={(e) => setModeFilter(e.target.value)}
                aria-label="Consultation mode"
              >
                <option value="all">In-Person &amp; Online</option>
                <option value="in_person">In-Person Chamber</option>
                <option value="online">Online Video / Tele</option>
              </select>
            </div>
          </section>

          {/* Doctor Grid */}
          <div className="mt-5">
            {loadingDoctors ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="app-panel h-56 animate-pulse" />
                ))}
              </div>
            ) : doctors.length === 0 ? (
              <EmptyState
                icon={Stethoscope}
                iconTone="emerald"
                title="No registered doctors match your filters"
                description="Try clearing filters, or register a doctor profile to appear immediately in this directory."
                action={
                  <Link href="/appointments/register" className="app-btn-primary px-5 py-2.5 text-[13px]">
                    <UserPlus className="h-4 w-4" />
                    <span>Register as a Doctor</span>
                  </Link>
                }
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {doctors.map((doc) => (
                  <article
                    key={doc.id}
                    className="app-panel flex flex-col justify-between p-5 transition-[border-color] hover:border-blue-500/35"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex min-w-0 items-start gap-3">
                          {doc.photoDataUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={doc.photoDataUrl}
                              alt={doc.fullName}
                              className="h-13 w-13 shrink-0 rounded-2xl border border-black/10 object-cover dark:border-white/15"
                            />
                          ) : (
                            <span className="grid h-13 w-13 shrink-0 place-items-center rounded-2xl border border-blue-500/20 bg-blue-500/[0.08] font-landing-headline text-[15px] font-bold text-blue-700 dark:border-blue-400/25 dark:bg-blue-500/[0.14] dark:text-blue-300">
                              {(doc.fullName || "DR")
                                .replace(/^dr\.?\s+/i, "")
                                .trim()
                                .split(/\s+/)
                                .slice(0, 2)
                                .map((p) => p[0]?.toUpperCase() || "")
                                .join("") || "DR"}
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <StatusBadge tone="blue">{doc.specialty}</StatusBadge>
                              <StatusBadge tone="emerald">
                                <BadgeCheck className="h-3 w-3" />
                                {doc.verificationStatus === "verified" ? "Verified" : "Registered"}
                              </StatusBadge>
                            </div>
                            <h2 className="mt-1.5 truncate font-landing-headline text-[17px] font-semibold text-zinc-950 dark:text-white">
                              {doc.fullName}
                            </h2>
                            {doc.qualifications && (
                              <p className="truncate text-[12px] text-zinc-500 dark:text-zinc-400">
                                {doc.qualifications}
                              </p>
                            )}
                          </div>
                        </div>
                        <span className="app-mono shrink-0 rounded-full border border-black/[0.08] bg-black/[0.03] px-2.5 py-1 text-[12px] font-semibold text-zinc-950 dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-white">
                          {doc.feeBdt > 0 ? `৳${doc.feeBdt}` : "Free"}
                        </span>
                      </div>

                      <div className="mt-3 space-y-1 text-[12.5px] text-zinc-600 dark:text-zinc-300">
                        <p className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                          <span className="truncate">
                            {[doc.chamberName, doc.area].filter(Boolean).join(" · ")}
                          </span>
                          {typeof doc.distanceKm === "number" && (
                            <span className="app-mono ml-auto shrink-0 text-[11px] text-blue-600 dark:text-blue-400">
                              {doc.distanceKm.toFixed(1)} km
                            </span>
                          )}
                        </p>
                        <p className="flex flex-wrap items-center gap-2 text-[11.5px] text-zinc-500 dark:text-zinc-400">
                          {doc.experienceYears > 0 && <span>{doc.experienceYears} yrs exp</span>}
                          <span>·</span>
                          <span>
                            {doc.consultationModes
                              .map((m) => (m === "online" ? "Online" : "In-Person"))
                              .join(" & ")}
                          </span>
                          <span>·</span>
                          <span>{doc.slotDurationMin}m slots</span>
                        </p>
                      </div>

                      {doc.bio && (
                        <p className="mt-2.5 line-clamp-2 text-[12px] text-zinc-500 dark:text-zinc-400">
                          {doc.bio}
                        </p>
                      )}
                    </div>

                    <div className="mt-4 flex items-center gap-2 border-t border-black/[0.06] pt-3.5 dark:border-white/[0.07]">
                      <button
                        type="button"
                        disabled={!doc.acceptingBookings}
                        onClick={() => setBookingDoctor(doc)}
                        className="app-btn-primary flex-1 px-4 py-2 text-[12.5px]"
                      >
                        <Calendar className="h-3.5 w-3.5" />
                        <span>{doc.acceptingBookings ? "Book Slot" : "Bookings Paused"}</span>
                      </button>
                      {doc.phone && (
                        <a
                          href={`tel:${doc.phone.replace(/\s/g, "")}`}
                          className="app-btn-secondary px-3 py-2 text-[12px]"
                          aria-label={`Call ${doc.fullName}`}
                        >
                          <Phone className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {tab === "bookings" && (
        <section className="mt-5">
          {loadingBookings ? (
            <div className="app-panel h-48 animate-pulse" />
          ) : bookings.length === 0 ? (
            <EmptyState
              icon={CalendarCheck}
              iconTone="blue"
              title="No booked appointments yet"
              description="Browse the Doctor Directory to book an in-person or online slot for yourself or a family member."
              action={
                <button
                  type="button"
                  onClick={() => setTab("directory")}
                  className="app-btn-primary px-5 py-2.5 text-[13px]"
                >
                  Browse Doctors
                </button>
              }
            />
          ) : (
            <ul className="space-y-3">
              {bookings.map((b) => (
                <li key={b.id} className="app-panel flex flex-wrap items-start justify-between gap-4 p-4.5">
                  <div className="flex min-w-0 items-start gap-3">
                    {b.doctorPhotoDataUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={b.doctorPhotoDataUrl}
                        alt={b.doctorName}
                        className="mt-0.5 h-11 w-11 shrink-0 rounded-xl border border-black/10 object-cover dark:border-white/15"
                      />
                    )}
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-landing-headline text-[15.5px] font-semibold text-zinc-950 dark:text-white">
                          {b.doctorName}
                        </p>
                        <StatusBadge tone="purple">{b.doctorSpecialty}</StatusBadge>
                        <StatusBadge tone={APPT_TONE[b.status] || "neutral"}>{b.status}</StatusBadge>
                      </div>
                      <p className="app-mono text-[12px] text-zinc-600 dark:text-zinc-300">
                        {b.dateKey} · {b.startTime}–{b.endTime} ·{" "}
                        {b.mode === "online" ? "Online" : "In-Person"} · Patient:{" "}
                        <strong>{b.patientName}</strong> ({b.patientRelation})
                      </p>
                      {b.chamberName && (
                        <p className="text-[12px] text-zinc-500">
                          {b.chamberName} {b.area ? `· ${b.area}` : ""}
                        </p>
                      )}
                      {b.reason && (
                        <p className="text-[12.5px] text-zinc-600 dark:text-zinc-300">
                          Reason: {b.reason}
                        </p>
                      )}
                      {b.doctorNotes && (
                        <p className="rounded-xl bg-blue-500/[0.08] px-3 py-1.5 text-[12px] text-blue-700 dark:text-blue-300">
                          <strong>Doctor Note:</strong> {b.doctorNotes}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {b.meetingLink && b.status === "confirmed" && (
                      <a
                        href={b.meetingLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="app-btn-blue px-3.5 py-1.5 text-[12px]"
                      >
                        <Video className="h-3.5 w-3.5" />
                        <span>Join Call</span>
                      </a>
                    )}
                    {b.summaryToken && (
                      <a
                        href={`/summary/${encodeURIComponent(b.summaryToken)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="app-btn-secondary px-3 py-1.5 text-[12px]"
                      >
                        <span>24h Summary</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    <Link
                      href={`/family/${encodeURIComponent(b.memberId || "self")}?tab=appointments`}
                      className="app-btn-secondary px-3 py-1.5 text-[12px]"
                    >
                      <UsersRound className="h-3.5 w-3.5" />
                      <span>Member Page</span>
                    </Link>
                    {(b.status === "pending" || b.status === "confirmed") && (
                      <button
                        type="button"
                        onClick={() => cancelBooking(b.id)}
                        className="app-btn-danger-soft px-3 py-1.5 text-[12px]"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {bookingDoctor && (
        <BookingModal
          doctor={bookingDoctor}
          members={members}
          initialMemberId={preselectMemberId || activeMemberId}
          profile={profile}
          contacts={contacts}
          prescriptions={prescriptions}
          user={user}
          onClose={() => setBookingDoctor(null)}
          onBooked={() => {
            setBookingDoctor(null);
            setTab("bookings");
            loadBookings();
          }}
          push={push}
        />
      )}
    </div>
  );
}

function BookingModal({
  doctor,
  members,
  initialMemberId,
  profile,
  contacts,
  prescriptions,
  user,
  onClose,
  onBooked,
  push,
}) {
  const days = useMemo(() => next7Days(), []);
  const [selectedMemberId, setSelectedMemberId] = useState(
    normalizeMemberId(initialMemberId)
  );
  const [dateKey, setDateKey] = useState(days[0].dateKey);
  const [mode, setMode] = useState(doctor.consultationModes?.[0] || "in_person");
  const [slots, setSlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(true);
  const [startTime, setStartTime] = useState("");
  const [phone, setPhone] = useState(user?.phone || profile?.phone || "");
  const [reason, setReason] = useState("");
  const [attachSummary, setAttachSummary] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const selectedMember = useMemo(
    () => members.find((m) => m.id === selectedMemberId) || members[0],
    [members, selectedMemberId]
  );

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        setLoadingSlots(true);
        setStartTime("");
      }
    });
    doctorDirectoryApi
      .getById(doctor.id, dateKey)
      .then((res) => {
        if (!cancelled) setSlots(res.slots || []);
      })
      .catch(() => {
        if (!cancelled) setSlots([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingSlots(false);
      });
    return () => {
      cancelled = true;
    };
  }, [doctor.id, dateKey]);

  const compatibleSlots = useMemo(
    () => slots.filter((s) => s.mode === "both" || s.mode === mode),
    [slots, mode]
  );

  const handleBook = async (e) => {
    e.preventDefault();
    if (!startTime) {
      push({ variant: "info", title: "Select an available time slot" });
      return;
    }
    if (!user?.id) {
      push({ variant: "emergency", title: "Sign in required to book" });
      return;
    }

    setSubmitting(true);
    try {
      let summaryToken = "";
      if (attachSummary && selectedMember) {
        const memId = normalizeMemberId(selectedMember.id);
        const memProfile = memId === "self" ? profile : selectedMember.profile || {};
        const memRx = (Array.isArray(prescriptions) ? prescriptions : []).filter((rx) =>
          matchesMember(rx, memId)
        );
        const sumRes = await summaryApi.create({
          memberId: memId,
          memberName: selectedMember.name,
          profile: {
            ...memProfile,
            name: selectedMember.name,
            emergencyContacts: memId === "self" ? contacts : [],
          },
          prescriptions: memRx,
          includeVitals: true,
        });
        summaryToken = sumRes.token || "";
      }

      await appointmentApi.create({
        doctorId: doctor.id,
        dateKey,
        startTime,
        mode,
        memberId: selectedMember?.id || "self",
        patientName: selectedMember?.name || user?.name || "Patient",
        patientRelation: selectedMember?.isSelf ? "Self" : selectedMember?.relation || "Family",
        patientPhone: phone.trim(),
        reason: reason.trim(),
        summaryToken,
      });

      push({
        variant: "success",
        title: "Appointment requested!",
        body: `${doctor.fullName} · ${dateKey} at ${startTime}`,
      });
      onBooked();
    } catch (err) {
      push({
        variant: "emergency",
        title: "Booking failed",
        body: err?.message || "Slot may no longer be available.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
      <button
        type="button"
        aria-label="Close booking dialog"
        onClick={onClose}
        className="fixed inset-0 bg-black/55 backdrop-blur-[4px]"
      />
      <div className="app-panel-elevated relative z-10 max-h-[90dvh] w-full max-w-xl overflow-y-auto overscroll-contain p-5 sm:p-6">
        <SpecularTopLine tone="blue" />
        <div className="flex items-start justify-between gap-3 border-b border-black/[0.07] pb-3.5 dark:border-white/[0.08]">
          <div className="flex min-w-0 items-center gap-3">
            {doctor.photoDataUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={doctor.photoDataUrl}
                alt={doctor.fullName}
                className="h-12 w-12 shrink-0 rounded-xl border border-black/10 object-cover dark:border-white/15"
              />
            )}
            <div className="min-w-0">
              <p className="text-[11.5px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                {doctor.specialty}
              </p>
              <h2 className="truncate font-landing-headline text-[19px] font-semibold text-zinc-950 dark:text-white">
                Book with {doctor.fullName}
              </h2>
              <p className="truncate text-[12px] text-zinc-500">
                {[doctor.chamberName, doctor.area].filter(Boolean).join(" · ")} ·{" "}
                {doctor.feeBdt > 0 ? `৳${doctor.feeBdt}` : "Free"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border border-black/[0.09] text-zinc-500 hover:text-zinc-950 dark:border-white/[0.12] dark:text-zinc-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleBook} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Booking For (Patient)">
              <select
                className="app-select"
                value={selectedMemberId}
                onChange={(e) => setSelectedMemberId(e.target.value)}
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} {m.isSelf ? "(Myself)" : `(${m.relation})`}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Consultation Mode">
              <select
                className="app-select"
                value={mode}
                onChange={(e) => setMode(e.target.value)}
              >
                {doctor.consultationModes.map((m) => (
                  <option key={m} value={m}>
                    {m === "online" ? "Online Video / Teleconsult" : "In-Person Chamber Visit"}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <FormField label="Select Date">
            <div className="flex flex-wrap gap-1.5">
              {days.map((d) => (
                <button
                  key={d.dateKey}
                  type="button"
                  onClick={() => setDateKey(d.dateKey)}
                  className={`cursor-pointer rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors ${
                    dateKey === d.dateKey
                      ? "border-blue-500 bg-blue-600 text-white"
                      : "border-black/[0.09] bg-white text-zinc-700 dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-zinc-300"
                  }`}
                >
                  {d.label}
                </button>
              ))}
              <input
                type="date"
                value={dateKey}
                min={days[0].dateKey}
                onChange={(e) => setDateKey(e.target.value)}
                className="app-input app-mono w-auto py-1 text-[12px]"
              />
            </div>
          </FormField>

          <FormField label="Available Time Slots">
            {loadingSlots ? (
              <div className="app-inset h-20 animate-pulse" />
            ) : compatibleSlots.length === 0 ? (
              <div className="app-inset p-3.5 text-[12.5px] text-zinc-500">
                No scheduled slots on {dateKey} for {mode === "online" ? "online" : "in-person"} visits. Try another day.
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {compatibleSlots.map((s) => {
                  const selected = startTime === s.startTime;
                  return (
                    <button
                      key={s.startTime}
                      type="button"
                      disabled={!s.available}
                      onClick={() => setStartTime(s.startTime)}
                      className={`app-mono flex items-center justify-center gap-1 rounded-xl border py-2 text-[12px] font-semibold transition-colors ${
                        !s.available
                          ? "cursor-not-allowed border-black/[0.05] bg-black/[0.03] text-zinc-400 line-through dark:border-white/[0.05] dark:bg-white/[0.02]"
                          : selected
                          ? "cursor-pointer border-blue-600 bg-blue-600 text-white"
                          : "cursor-pointer border-black/[0.1] bg-white text-zinc-800 hover:border-blue-500/40 dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-zinc-200"
                      }`}
                    >
                      <Clock className="h-3 w-3" />
                      <span>{s.startTime}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </FormField>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Contact Phone" hint="Optional">
              <input
                className="app-input"
                placeholder="+880 17..."
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </FormField>
            <FormField label="Reason for Visit" hint="Optional">
              <input
                className="app-input"
                placeholder="e.g. Follow-up BP check"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </FormField>
          </div>

          <label className="app-inset flex cursor-pointer items-center justify-between gap-3 p-3.5">
            <div className="flex items-center gap-2.5">
              <Sparkles className="h-4 w-4 shrink-0 text-violet-600 dark:text-violet-400" />
              <div>
                <p className="text-[13px] font-semibold text-zinc-950 dark:text-white">
                  Attach 24h Health Summary for {selectedMember?.name}
                </p>
                <p className="text-[11.5px] text-zinc-500">
                  Shares vitals, prescriptions &amp; allergies read-only with the doctor.
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={attachSummary}
              onChange={(e) => setAttachSummary(e.target.checked)}
              className="h-4 w-4 accent-blue-600"
            />
          </label>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="app-btn-secondary px-4 py-2 text-[13px]">
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !startTime}
              className="app-btn-primary px-5 py-2 text-[13px]"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>{submitting ? "Booking…" : "Confirm Booking"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
