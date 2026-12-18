"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BadgeCheck,
  Camera,
  CheckCircle2,
  Clock,
  MapPin,
  Stethoscope,
  Trash2,
} from "lucide-react";
import {
  DEFAULT_WEEKLY_SCHEDULE,
  DOCTOR_SPECIALTIES,
  WEEKDAYS,
} from "@/lib/doctorSpecialties";
import { doctorDirectoryApi } from "@/lib/api";
import { geocodeArea } from "@/lib/hospitals";
import { compressProfilePhotoFile } from "@/lib/photoUpload";
import { KEYS, useLocalState } from "@/lib/storage";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/lib/toast";
import {
  FormField,
  PageHeader,
  PanelHeader,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";

export default function DoctorRegisterPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { push } = useToast();
  const [profile] = useLocalState(KEYS.profile, {});

  const [existing, setExisting] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [geocoding, setGeocoding] = useState(false);

  const [form, setForm] = useState({
    fullName: "",
    specialty: DOCTOR_SPECIALTIES[0],
    qualifications: "",
    licenseNumber: "",
    experienceYears: 3,
    bio: "",
    consultationModes: ["in_person", "online"],
    feeBdt: 700,
    chamberName: "",
    chamberAddress: "",
    area: "",
    phone: "",
    lat: null,
    lng: null,
    slotDurationMin: 30,
    acceptingBookings: true,
    weeklySchedule: DEFAULT_WEEKLY_SCHEDULE,
    photoDataUrl: "",
    customPhoto: false,
  });

  const effectivePhoto = form.customPhoto
    ? form.photoDataUrl
    : form.photoDataUrl || profile?.photoDataUrl || "";

  useEffect(() => {
    let cancelled = false;
    if (!user?.id) {
      queueMicrotask(() => {
        if (!cancelled) setLoading(false);
      });
      return () => {
        cancelled = true;
      };
    }
    doctorDirectoryApi
      .me()
      .then((res) => {
        if (cancelled) return;
        if (res.doctor) {
          setExisting(res.doctor);
          setForm({
            fullName: res.doctor.fullName || user?.name || "",
            specialty: res.doctor.specialty || DOCTOR_SPECIALTIES[0],
            qualifications: res.doctor.qualifications || "",
            licenseNumber: res.doctor.licenseNumber || "",
            experienceYears: res.doctor.experienceYears ?? 0,
            bio: res.doctor.bio || "",
            consultationModes: res.doctor.consultationModes || ["in_person"],
            feeBdt: res.doctor.feeBdt ?? 0,
            chamberName: res.doctor.chamberName || "",
            chamberAddress: res.doctor.chamberAddress || "",
            area: res.doctor.area || "",
            phone: res.doctor.phone || "",
            lat: res.doctor.lat ?? null,
            lng: res.doctor.lng ?? null,
            slotDurationMin: res.doctor.slotDurationMin || 30,
            acceptingBookings: res.doctor.acceptingBookings !== false,
            weeklySchedule: res.doctor.weeklySchedule?.length
              ? res.doctor.weeklySchedule
              : DEFAULT_WEEKLY_SCHEDULE,
            photoDataUrl: res.doctor.photoDataUrl || "",
            customPhoto: Boolean(res.doctor.customPhoto),
          });
        } else if (user?.name) {
          setForm((f) => ({ ...f, fullName: f.fullName || `Dr. ${user.name}` }));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.name]);

  const toggleMode = (mode) => {
    setForm((f) => {
      const has = f.consultationModes.includes(mode);
      const next = has
        ? f.consultationModes.filter((m) => m !== mode)
        : [...f.consultationModes, mode];
      return { ...f, consultationModes: next.length ? next : f.consultationModes };
    });
  };

  const toggleDay = (dayOfWeek) => {
    setForm((f) => {
      const exists = f.weeklySchedule.some((s) => s.dayOfWeek === dayOfWeek);
      if (exists) {
        return {
          ...f,
          weeklySchedule: f.weeklySchedule.filter((s) => s.dayOfWeek !== dayOfWeek),
        };
      }
      return {
        ...f,
        weeklySchedule: [
          ...f.weeklySchedule,
          { dayOfWeek, startTime: "17:00", endTime: "20:00", mode: "both" },
        ].sort((a, b) => a.dayOfWeek - b.dayOfWeek),
      };
    });
  };

  const updateDaySlot = (dayOfWeek, patch) => {
    setForm((f) => ({
      ...f,
      weeklySchedule: f.weeklySchedule.map((s) =>
        s.dayOfWeek === dayOfWeek ? { ...s, ...patch } : s
      ),
    }));
  };

  const pinChamber = async () => {
    const query = [form.chamberName, form.chamberAddress, form.area].filter(Boolean).join(", ");
    if (query.length < 2) {
      push({ variant: "info", title: "Enter area or chamber address first" });
      return;
    }
    setGeocoding(true);
    try {
      const res = await geocodeArea(query);
      const first = res.results?.[0];
      if (!first) {
        push({ variant: "info", title: "Could not locate address", body: "Try a broader city/area name." });
        return;
      }
      setForm((f) => ({ ...f, lat: first.lat, lng: first.lng }));
      push({ variant: "success", title: "Chamber pinned on Care Finder map", body: first.name });
    } catch (err) {
      push({ variant: "emergency", title: "Location lookup failed", body: err?.message });
    } finally {
      setGeocoding(false);
    }
  };

  const handleDoctorPhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const compressed = await compressProfilePhotoFile(file, { maxSize: 220, quality: 0.82 });
      setForm((f) => ({ ...f, photoDataUrl: compressed, customPhoto: true }));
      push({ variant: "success", title: "Practice portrait uploaded" });
    } catch {
      push({
        variant: "emergency",
        title: "Invalid image",
        body: "Please choose a JPEG, PNG, or WebP portrait photo.",
      });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        photoDataUrl: form.customPhoto ? form.photoDataUrl : effectivePhoto,
        customPhoto: Boolean(form.customPhoto),
        experienceYears: Number(form.experienceYears) || 0,
        feeBdt: Number(form.feeBdt) || 0,
        slotDurationMin: Number(form.slotDurationMin) || 30,
      };
      if (existing) {
        await doctorDirectoryApi.updateMe(payload);
        push({ variant: "success", title: "Doctor profile updated" });
      } else {
        await doctorDirectoryApi.register(payload);
        push({
          variant: "success",
          title: "Doctor profile published!",
          body: "Your profile is now live in the Doctors Directory.",
        });
      }
      router.push("/appointments/doctor");
    } catch (err) {
      push({ variant: "emergency", title: "Could not save profile", body: err?.message });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1040px] px-4 py-8 sm:px-6">
        <div className="app-panel h-72 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1040px] px-3.5 py-5 sm:px-6 sm:py-7">
      <div className="mb-4 flex items-center gap-2">
        <Link href="/appointments" className="app-btn-secondary px-3.5 py-1.5 text-[12px]">
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Doctors</span>
        </Link>
        {existing && (
          <Link href="/appointments/doctor" className="app-btn-primary px-3.5 py-1.5 text-[12px]">
            <span>Doctor Dashboard</span>
          </Link>
        )}
      </div>

      <PageHeader
        title={existing ? "Edit Doctor Profile" : "Register as a Doctor"}
        meta={
          <StatusBadge tone="emerald">
            <BadgeCheck className="h-3 w-3" /> Instant Directory Listing
          </StatusBadge>
        }
        description="Publish your clinical profile, consultation fee, chamber location, and weekly availability slots so patients can book appointments immediately."
      />

      <form onSubmit={handleSubmit} className="mt-6 space-y-5">
        <section className="app-panel p-5 sm:p-6">
          <PanelHeader icon={Stethoscope} iconTone="blue" title="Clinical Credentials" />

          {/* Doctor Profile Photo (inherits Health Card photo automatically or lets doctor upload a custom portrait) */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/[0.07] bg-black/[0.02] p-3.5 dark:border-white/[0.08] dark:bg-white/[0.025]">
            <div className="flex min-w-0 items-center gap-3">
              {effectivePhoto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={effectivePhoto}
                  alt={form.fullName || "Doctor"}
                  className="h-14 w-14 shrink-0 rounded-2xl border border-black/10 object-cover dark:border-white/15"
                />
              ) : (
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-blue-600/15 font-landing-headline text-[16px] font-bold text-blue-700 dark:text-blue-300">
                  {(form.fullName || user?.name || "DR")
                    .replace(/^dr\.?\s+/i, "")
                    .slice(0, 2)
                    .toUpperCase()}
                </span>
              )}
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-zinc-950 dark:text-white">
                  Doctor Profile Photo
                </p>
                <p className="text-[11.5px] text-zinc-500 dark:text-zinc-400">
                  Shown to patients in the Doctors Directory, Booking dialog, Appointments, and Care Finder map.{" "}
                  {!form.customPhoto && profile?.photoDataUrl
                    ? "Currently synced from your Health Card photo."
                    : ""}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="app-btn-secondary cursor-pointer px-3 py-1.5 text-[12px]">
                <Camera className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                <span>{effectivePhoto ? "Change Photo" : "Upload Photo"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleDoctorPhotoUpload}
                  className="hidden"
                />
              </label>
              {form.customPhoto && profile?.photoDataUrl && (
                <button
                  type="button"
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      photoDataUrl: profile.photoDataUrl,
                      customPhoto: false,
                    }))
                  }
                  className="app-btn-secondary px-3 py-1.5 text-[12px]"
                >
                  Use Health Card Photo
                </button>
              )}
              {effectivePhoto && (
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, photoDataUrl: "", customPhoto: true }))}
                  aria-label="Remove doctor photo"
                  className="grid h-8 w-8 cursor-pointer place-items-center rounded-full text-zinc-400 hover:bg-rose-500/10 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <FormField label="Full Name *">
              <input
                required
                className="app-input"
                placeholder="e.g. Dr. Farhana Rahman"
                value={form.fullName}
                onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
              />
            </FormField>
            <FormField label="Specialty *">
              <select
                className="app-select"
                value={form.specialty}
                onChange={(e) => setForm((f) => ({ ...f, specialty: e.target.value }))}
              >
                {DOCTOR_SPECIALTIES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Qualifications & Degrees" hint="e.g. MBBS, FCPS (Medicine)">
              <input
                className="app-input"
                value={form.qualifications}
                onChange={(e) => setForm((f) => ({ ...f, qualifications: e.target.value }))}
              />
            </FormField>
            <FormField label="BMDC / License Number" hint="Optional for verification badge">
              <input
                className="app-input app-mono"
                placeholder="e.g. A-48210"
                value={form.licenseNumber}
                onChange={(e) => setForm((f) => ({ ...f, licenseNumber: e.target.value }))}
              />
            </FormField>
            <FormField label="Years of Experience">
              <input
                type="number"
                min="0"
                max="70"
                className="app-input app-mono"
                value={form.experienceYears}
                onChange={(e) => setForm((f) => ({ ...f, experienceYears: e.target.value }))}
              />
            </FormField>
            <FormField label="Consultation Fee (BDT)">
              <input
                type="number"
                min="0"
                className="app-input app-mono"
                value={form.feeBdt}
                onChange={(e) => setForm((f) => ({ ...f, feeBdt: e.target.value }))}
              />
            </FormField>
          </div>
          <div className="mt-3.5">
            <FormField label="Short Clinical Bio">
              <textarea
                rows={3}
                className="app-textarea"
                placeholder="Areas of focus, hospital affiliations, patient guidance…"
                value={form.bio}
                onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))}
              />
            </FormField>
          </div>
        </section>

        <section className="app-panel p-5 sm:p-6">
          <PanelHeader
            icon={MapPin}
            iconTone="blue"
            title="Chamber & Consultation Modes"
            subtitle="Pinning your chamber lets nearby patients discover you directly in Care Finder too."
          />
          <div className="mb-4 flex flex-wrap gap-2">
            {[
              { id: "in_person", label: "In-Person Chamber" },
              { id: "online", label: "Online Video / Teleconsult" },
            ].map((m) => {
              const active = form.consultationModes.includes(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => toggleMode(m.id)}
                  className={`cursor-pointer rounded-full border px-4 py-2 text-[12.5px] font-medium transition-colors ${
                    active
                      ? "border-blue-500 bg-blue-600 text-white"
                      : "border-black/[0.09] bg-white text-zinc-700 dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-zinc-300"
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <FormField label="Chamber / Hospital Name">
              <input
                className="app-input"
                placeholder="e.g. Green Life Medical Centre"
                value={form.chamberName}
                onChange={(e) => setForm((f) => ({ ...f, chamberName: e.target.value }))}
              />
            </FormField>
            <FormField label="Area / City *">
              <input
                required
                className="app-input"
                placeholder="e.g. Dhanmondi, Dhaka"
                value={form.area}
                onChange={(e) => setForm((f) => ({ ...f, area: e.target.value }))}
              />
            </FormField>
            <FormField label="Street Address">
              <input
                className="app-input"
                placeholder="Road, house, floor…"
                value={form.chamberAddress}
                onChange={(e) => setForm((f) => ({ ...f, chamberAddress: e.target.value }))}
              />
            </FormField>
            <FormField label="Appointment Contact Phone">
              <input
                className="app-input"
                placeholder="+880 17..."
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              />
            </FormField>
          </div>

          <div className="mt-3.5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={pinChamber}
              disabled={geocoding}
              className="app-btn-secondary px-4 py-2 text-[12.5px]"
            >
              <MapPin className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <span>{geocoding ? "Locating…" : "Pin Chamber on Map"}</span>
            </button>
            {typeof form.lat === "number" && typeof form.lng === "number" && (
              <span className="app-mono text-[12px] text-emerald-600 dark:text-emerald-400">
                Pinned: {form.lat.toFixed(4)}, {form.lng.toFixed(4)}
              </span>
            )}
          </div>
        </section>

        <section className="app-panel p-5 sm:p-6">
          <PanelHeader
            icon={Clock}
            iconTone="purple"
            title="Weekly Availability & Slot Duration"
            action={
              <select
                className="app-select app-mono w-auto py-1.5 text-[12.5px]"
                value={form.slotDurationMin}
                onChange={(e) =>
                  setForm((f) => ({ ...f, slotDurationMin: Number(e.target.value) }))
                }
              >
                {[15, 20, 30, 45, 60].map((m) => (
                  <option key={m} value={m}>
                    {m} min / slot
                  </option>
                ))}
              </select>
            }
          />

          <div className="space-y-2.5">
            {WEEKDAYS.map((w) => {
              const slot = form.weeklySchedule.find((s) => s.dayOfWeek === w.day);
              return (
                <div
                  key={w.day}
                  className="app-inset flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <label className="flex cursor-pointer items-center gap-2.5 text-[13.5px] font-medium">
                    <input
                      type="checkbox"
                      checked={Boolean(slot)}
                      onChange={() => toggleDay(w.day)}
                      className="h-4 w-4 accent-blue-600"
                    />
                    <span className="w-24">{w.label}</span>
                  </label>
                  {slot ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="time"
                        className="app-input app-mono w-auto py-1.5 text-[12.5px]"
                        value={slot.startTime}
                        onChange={(e) => updateDaySlot(w.day, { startTime: e.target.value })}
                      />
                      <span className="text-zinc-400">to</span>
                      <input
                        type="time"
                        className="app-input app-mono w-auto py-1.5 text-[12.5px]"
                        value={slot.endTime}
                        onChange={(e) => updateDaySlot(w.day, { endTime: e.target.value })}
                      />
                      <select
                        className="app-select w-auto py-1.5 text-[12.5px]"
                        value={slot.mode}
                        onChange={(e) => updateDaySlot(w.day, { mode: e.target.value })}
                      >
                        <option value="both">In-Person &amp; Online</option>
                        <option value="in_person">In-Person Only</option>
                        <option value="online">Online Only</option>
                      </select>
                    </div>
                  ) : (
                    <span className="text-[12px] text-zinc-400">Unavailable</span>
                  )}
                </div>
              );
            })}
          </div>

          <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-[13px] font-medium">
            <input
              type="checkbox"
              checked={form.acceptingBookings}
              onChange={(e) => setForm((f) => ({ ...f, acceptingBookings: e.target.checked }))}
              className="h-4 w-4 accent-blue-600"
            />
            <span>Accepting new patient bookings</span>
          </label>
        </section>

        <div className="flex justify-end gap-3">
          <Link href="/appointments" className="app-btn-secondary px-5 py-2.5 text-[13px]">
            Cancel
          </Link>
          <button type="submit" disabled={saving} className="app-btn-primary px-6 py-2.5 text-[13px]">
            <CheckCircle2 className="h-4 w-4" />
            <span>{saving ? "Saving…" : existing ? "Save Changes" : "Publish Doctor Profile"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
