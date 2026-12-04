"use client";

import { useEffect, useState } from "react";
import {
  Activity,
  CalendarClock,
  Copy,
  EyeOff,
  FileText,
  IdCard,
  Phone,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Syringe,
  User,
  UsersRound,
  X,
} from "lucide-react";
import { KEYS, useLocalState, calcBMI } from "@/lib/storage";
import { useAuth } from "@/lib/auth";
import { userApi } from "@/lib/api";
import { normalizePhone } from "@/lib/phone";
import { useToast } from "@/lib/toast";
import HealthCard from "@/components/HealthCard";
import {
  FormField,
  PageHeader,
  PanelHeader,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";

const EMPTY_PROFILE = {
  name: "",
  dob: "",
  gender: "",
  bloodGroup: "",
  phone: "",
  address: "",
  area: "",
  nid: "",
  heightCm: "",
  weightKg: "",
  allergies: [],
  conditions: [],
  medications: [],
  vaccinations: [],
  guardianName: "",
  guardianEmail: "",
  guardianPhone: "",
  guardianNid: "",
  familyHistory: "",
  goals: "",
};

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const GENDERS = ["Male", "Female", "Other"];

const PRIVACY_OPTIONS = [
  { key: "enabled", label: "Enable public QR Health Card" },
  { key: "showName", label: "Show full name" },
  { key: "showBloodGroup", label: "Show blood group" },
  { key: "showAllergies", label: "Show allergies" },
  { key: "showConditions", label: "Show chronic conditions" },
  { key: "showMedications", label: "Show current medications" },
  { key: "showGuardianPhone", label: "Show guardian phone" },
  { key: "showContacts", label: "Show emergency contacts" },
  { key: "notifyOnScan", label: "Alert me live when QR card is scanned" },
];

export default function ProfilePage() {
  const [profile, setProfile, hydrated] = useLocalState(KEYS.profile, EMPTY_PROFILE);
  const [contacts, setContacts] = useLocalState(KEYS.emergencyContacts, []);
  const { user } = useAuth();
  const { push } = useToast();
  const [cardMeta, setCardMeta] = useState(null);
  const [cardScans, setCardScans] = useState([]);
  const [rotating, setRotating] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    Promise.allSettled([userApi.cardMeta(), userApi.cardScans()]).then(([mRes, sRes]) => {
      if (cancelled) return;
      if (mRes.status === "fulfilled") setCardMeta(mRes.value);
      if (sRes.status === "fulfilled") setCardScans(sRes.value.scans || []);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const set = (field) => (e) => setProfile((p) => ({ ...p, [field]: e.target.value }));

  const formatPhone = (field) => () =>
    setProfile((p) => (p[field] ? { ...p, [field]: normalizePhone(p[field]) || p[field] } : p));

  const togglePrivacy = async (key) => {
    if (!cardMeta) return;
    const nextVal = !cardMeta.cardPrivacy?.[key];
    const optimistic = { ...cardMeta.cardPrivacy, [key]: nextVal };
    setCardMeta((m) => ({ ...m, cardPrivacy: optimistic }));
    try {
      const res = await userApi.updateCardPrivacy({ [key]: nextVal });
      setCardMeta((m) => ({ ...m, cardPrivacy: res.cardPrivacy }));
    } catch {
      push({ variant: "emergency", title: "Save failed", body: "Could not update QR privacy." });
    }
  };

  const rotateTokens = async (target) => {
    setRotating(true);
    try {
      const res = await userApi.rotateTokens(target);
      setCardMeta(res);
      push({
        variant: "success",
        title: "Links rotated",
        body: "Previous QR and panic links were immediately invalidated.",
      });
    } catch {
      push({ variant: "emergency", title: "Failed", body: "Could not rotate security links." });
    } finally {
      setRotating(false);
    }
  };

  const copyLink = async (path, label) => {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${path}`);
      push({
        variant: "success",
        title: `${label} copied`,
        body: "Share carefully with trusted contacts.",
      });
    } catch {
      push({ variant: "info", title: label, body: `${window.location.origin}${path}` });
    }
  };

  const bmi = calcBMI(profile.heightCm, profile.weightKg);

  if (!hydrated) {
    return (
      <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-8 sm:px-6">
        <div className="h-14 w-64 animate-pulse rounded-2xl bg-slate-950/[0.06] dark:bg-white/[0.06]" />
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="app-panel h-96 animate-pulse lg:col-span-7" />
          <div className="app-panel h-96 animate-pulse lg:col-span-5" />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-7 sm:px-6">
      <PageHeader
        className="no-print"
        title="Personal Health ID"
        meta={
          <StatusBadge tone="emerald" dot>
            Auto-saved
          </StatusBadge>
        }
        description="Powers your opaque Emergency QR Card, lock-screen wallpaper, Family Care Circle, and 24-hour Doctor Summaries."
      />

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* ---------------- FORM (7 cols) ---------------- */}
        <div className="no-print space-y-5 lg:col-span-7">
          <Section icon={User} iconTone="slate" band="slate" title="Identity">
            <div className="grid gap-3.5 sm:grid-cols-2">
              <FormField label="Full name">
                <input
                  className="app-input"
                  value={profile.name || ""}
                  onChange={set("name")}
                  placeholder="Jane Doe"
                />
              </FormField>
              <FormField label="Date of birth" hint="Private">
                <input
                  type="date"
                  className="app-input app-mono"
                  value={profile.dob || ""}
                  onChange={set("dob")}
                />
              </FormField>
              <FormField label="Gender">
                <select className="app-select" value={profile.gender || ""} onChange={set("gender")}>
                  <option value="">Select…</option>
                  {GENDERS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Blood group">
                <select
                  className="app-select app-mono"
                  value={profile.bloodGroup || ""}
                  onChange={set("bloodGroup")}
                >
                  <option value="">Select…</option>
                  {BLOOD_GROUPS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Phone number">
                <input
                  className="app-input app-mono"
                  inputMode="tel"
                  value={profile.phone || ""}
                  onChange={set("phone")}
                  onBlur={formatPhone("phone")}
                  placeholder="+880 1XXX-XXXXXX or +1..."
                  autoComplete="off"
                />
              </FormField>
              <FormField label="National ID" hint="Hidden from QR">
                <input
                  className="app-input app-mono"
                  inputMode="numeric"
                  value={profile.nid || ""}
                  onChange={set("nid")}
                  placeholder="e.g. 1990123456789"
                  autoComplete="off"
                />
              </FormField>
              <FormField label="Area or city">
                <input
                  className="app-input"
                  value={profile.area || ""}
                  onChange={set("area")}
                  placeholder="e.g. Dhanmondi, Dhaka"
                />
              </FormField>
              <FormField label="Full address" hint="Hidden from QR">
                <input
                  className="app-input"
                  value={profile.address || ""}
                  onChange={set("address")}
                  placeholder="House, road, area, city"
                />
              </FormField>
            </div>
          </Section>

          <Section
            icon={UsersRound}
            iconTone="indigo"
            band="indigo"
            title="Parent or Guardian"
            subtitle="Automatically notified when you trigger an emergency SOS."
          >
            <div className="grid gap-3.5 sm:grid-cols-2">
              <FormField label="Guardian name">
                <input
                  className="app-input"
                  value={profile.guardianName || ""}
                  onChange={set("guardianName")}
                  placeholder="e.g. Rahim Uddin"
                  autoComplete="off"
                />
              </FormField>
              <FormField label="Guardian email" hint="Hidden from QR">
                <input
                  type="email"
                  className="app-input"
                  value={profile.guardianEmail || ""}
                  onChange={set("guardianEmail")}
                  placeholder="guardian@example.com"
                  autoComplete="off"
                />
              </FormField>
              <FormField label="Guardian phone">
                <input
                  className="app-input app-mono"
                  inputMode="tel"
                  value={profile.guardianPhone || ""}
                  onChange={set("guardianPhone")}
                  onBlur={formatPhone("guardianPhone")}
                  placeholder="+880 1XXX-XXXXXX or +1..."
                  autoComplete="off"
                />
              </FormField>
              <FormField label="Guardian NID" hint="Hidden from QR">
                <input
                  className="app-input app-mono"
                  inputMode="numeric"
                  value={profile.guardianNid || ""}
                  onChange={set("guardianNid")}
                  placeholder="e.g. 1985123456789"
                  autoComplete="off"
                />
              </FormField>
            </div>
          </Section>

          <Section icon={Activity} iconTone="blue" band="blue" title="Baseline Vitals & BMI">
            <div className="grid gap-3.5 sm:grid-cols-3">
              <FormField label="Height (cm)">
                <input
                  type="number"
                  inputMode="decimal"
                  className="app-input app-mono"
                  value={profile.heightCm || ""}
                  onChange={set("heightCm")}
                  placeholder="170"
                />
              </FormField>
              <FormField label="Weight (kg)">
                <input
                  type="number"
                  inputMode="decimal"
                  className="app-input app-mono"
                  value={profile.weightKg || ""}
                  onChange={set("weightKg")}
                  placeholder="65"
                />
              </FormField>
              <FormField label="Calculated BMI">
                <div className="app-inset flex h-[42px] items-center justify-between px-3.5 text-[13.5px]">
                  {bmi ? (
                    <>
                      <span className="app-mono font-semibold text-slate-950 dark:text-white">
                        {bmi.value}
                      </span>
                      <StatusBadge tone="teal">{bmi.category}</StatusBadge>
                    </>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </div>
              </FormField>
            </div>
          </Section>

          <Section icon={ShieldCheck} iconTone="rose" band="rose" title="Medical Profile">
            <div className="space-y-4">
              <TagField
                label="Allergies"
                placeholder="e.g. Penicillin"
                value={profile.allergies}
                tone="rose"
                onChange={(v) => setProfile((p) => ({ ...p, allergies: v }))}
              />
              <TagField
                label="Chronic conditions"
                placeholder="e.g. Asthma"
                value={profile.conditions}
                tone="blue"
                onChange={(v) => setProfile((p) => ({ ...p, conditions: v }))}
              />
              <TagField
                label="Current medications"
                placeholder="e.g. Metformin 500mg"
                value={profile.medications}
                tone="teal"
                onChange={(v) => setProfile((p) => ({ ...p, medications: v }))}
              />
            </div>
          </Section>

          <Section icon={Syringe} iconTone="amber" band="amber" title="Vaccination Tracker">
            <VaccinationManager
              items={profile.vaccinations}
              onChange={(v) => setProfile((p) => ({ ...p, vaccinations: v }))}
            />
          </Section>

          <Section
            icon={Phone}
            iconTone="teal"
            band="teal"
            title="Emergency Contacts (ICE)"
            subtitle="Add an email address to also notify a contact by email during an emergency SOS."
          >
            <ContactManager contacts={contacts} onChange={setContacts} />
          </Section>

          <Section icon={FileText} iconTone="slate" band="slate" title="Notes & Health Goals">
            <div className="space-y-3.5">
              <FormField label="Family medical history">
                <textarea
                  rows={3}
                  className="app-textarea"
                  value={profile.familyHistory || ""}
                  onChange={set("familyHistory")}
                  placeholder="e.g. Father — hypertension; Mother — diabetes"
                />
              </FormField>
              <FormField label="Health goals">
                <textarea
                  rows={2}
                  className="app-textarea"
                  value={profile.goals || ""}
                  onChange={set("goals")}
                  placeholder="e.g. Lower blood pressure, regular checkups"
                />
              </FormField>
            </div>
          </Section>
        </div>

        {/* ---------------- HEALTH CARD & PRIVACY (5 cols) ---------------- */}
        <div className="space-y-5 lg:sticky lg:top-22 lg:col-span-5 lg:self-start">
          <div>
            <div className="no-print mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-landing-headline text-[16px] font-semibold tracking-[-0.02em] text-zinc-950 dark:text-white">
                <IdCard className="h-4.5 w-4.5 text-blue-600 dark:text-blue-400" />
                <span>Live Health Card Preview</span>
              </h2>
              <StatusBadge tone="neutral">Printable</StatusBadge>
            </div>
            <HealthCard
              profile={profile}
              contacts={contacts}
              publicCardToken={cardMeta?.publicCardToken || null}
            />
            <VaccineReminders items={profile.vaccinations} />
          </div>

          {cardMeta && (
            <section className="no-print app-panel p-6">
              <PanelHeader
                icon={EyeOff}
                iconTone="purple"
                title="Public QR Privacy & Panic Link"
                subtitle="NID, date of birth, and street address stay locked inside your vault."
              />

              <div className="app-inset divide-y divide-black/[0.06] px-3.5 dark:divide-white/[0.07]">
                {PRIVACY_OPTIONS.map((opt) => {
                  const on = Boolean(cardMeta.cardPrivacy?.[opt.key]);
                  return (
                    <label
                      key={opt.key}
                      className="flex cursor-pointer items-center justify-between gap-3 py-2.5 text-[12.5px] text-zinc-800 dark:text-zinc-200"
                    >
                      <span>{opt.label}</span>
                      <span
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                          on
                            ? "bg-blue-600"
                            : "bg-zinc-300 dark:bg-zinc-700"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={() => togglePrivacy(opt.key)}
                          className="sr-only"
                        />
                        <span
                          className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-2xs transition-transform ${
                            on ? "translate-x-4.5" : "translate-x-0.5"
                          }`}
                        />
                      </span>
                    </label>
                  );
                })}
              </div>

              <div className="mt-4 space-y-2.5 border-t border-black/[0.07] pt-4 dark:border-white/[0.08]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] text-zinc-500 dark:text-zinc-400">
                    Public QR link
                  </span>
                  <button
                    type="button"
                    onClick={() => copyLink(`/u/${cardMeta.publicCardToken}`, "Public QR link")}
                    className="app-btn-secondary px-3 py-1 text-[11.5px]"
                  >
                    <Copy className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                    <span>Copy link</span>
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] text-zinc-500 dark:text-zinc-400">
                    Emergency panic link
                  </span>
                  <button
                    type="button"
                    onClick={() => copyLink(`/p/${cardMeta.panicToken}`, "Panic link")}
                    className="app-btn-danger-soft px-3 py-1 text-[11.5px]"
                  >
                    <Copy className="h-3 w-3" />
                    <span>Copy panic link</span>
                  </button>
                </div>
                <button
                  type="button"
                  disabled={rotating}
                  onClick={() => rotateTokens("both")}
                  className="app-btn-secondary mt-2 w-full px-4 py-2 text-[12px]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${rotating ? "animate-spin" : ""}`} />
                  <span>
                    {rotating ? "Rotating…" : "Rotate QR & Panic Links (revoke old ones)"}
                  </span>
                </button>
              </div>
            </section>
          )}

          {cardMeta && (
            <section className="no-print app-panel p-6">
              <PanelHeader
                icon={QrCode}
                iconTone="blue"
                title="Recent QR Scan & Panic Activity"
                action={
                  <StatusBadge tone="neutral" mono>
                    {cardScans.length} logged
                  </StatusBadge>
                }
              />
              {cardScans.length === 0 ? (
                <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
                  No public QR scans or panic link triggers logged yet.
                </p>
              ) : (
                <ul className="space-y-2">
                  {cardScans.slice(0, 8).map((s) => (
                    <li
                      key={s.id}
                      className="app-inset flex items-center justify-between gap-2 px-3 py-2 text-[12px]"
                    >
                      <span
                        className={
                          s.type === "panic_link_triggered"
                            ? "font-semibold text-rose-700 dark:text-rose-400"
                            : "font-medium text-slate-900 dark:text-slate-100"
                        }
                      >
                        {s.type === "panic_link_triggered"
                          ? "Panic link triggered"
                          : "Public QR scanned"}
                      </span>
                      <span className="app-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {new Date(s.createdAt).toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

/* ============== Reusable Form Sections ============== */

function Section({ icon, iconTone = "blue", title, subtitle, children }) {
  return (
    <section className="app-panel p-6">
      <PanelHeader icon={icon} iconTone={iconTone} title={title} subtitle={subtitle} />
      <div>{children}</div>
    </section>
  );
}

const TAG_CHIP_TONES = {
  rose: "border-rose-500/25 bg-rose-500/[0.08] text-rose-600 dark:border-rose-400/25 dark:bg-rose-500/[0.14] dark:text-rose-300",
  blue: "border-blue-500/22 bg-blue-500/[0.08] text-blue-700 dark:border-blue-400/25 dark:bg-blue-500/[0.14] dark:text-blue-300",
  teal: "border-violet-500/22 bg-violet-500/[0.08] text-violet-700 dark:border-violet-400/25 dark:bg-violet-500/[0.14] dark:text-violet-300",
  neutral: "border-black/[0.08] bg-black/[0.03] text-zinc-800 dark:border-white/[0.1] dark:bg-white/[0.06] dark:text-zinc-200",
};

function TagField({ label, placeholder, value = [], onChange, tone = "neutral" }) {
  const list = Array.isArray(value) ? value : [];
  const [draft, setDraft] = useState("");
  const add = () => {
    const v = draft.trim();
    if (!v) return;
    if (!list.includes(v)) onChange([...list, v]);
    setDraft("");
  };
  return (
    <FormField label={label}>
      <div className="flex gap-2">
        <input
          className="app-input"
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
        <button type="button" onClick={add} className="app-btn-primary shrink-0 px-4 py-2 text-[12.5px]">
          <Plus className="h-3.5 w-3.5" />
          <span>Add</span>
        </button>
      </div>
      {list.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {list.map((tag) => (
            <span
              key={tag}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12.5px] font-semibold ${
                TAG_CHIP_TONES[tone] || TAG_CHIP_TONES.neutral
              }`}
            >
              <span>{tag}</span>
              <button
                type="button"
                onClick={() => onChange(list.filter((t) => t !== tag))}
                className="cursor-pointer opacity-70 transition-opacity hover:opacity-100"
                aria-label={`Remove ${tag}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </FormField>
  );
}

function VaccinationManager({ items = [], onChange }) {
  const list = Array.isArray(items) ? items : [];
  const [form, setForm] = useState({ name: "", date: "", dueDate: "" });
  const add = () => {
    if (!form.name.trim()) return;
    onChange([...list, { ...form, name: form.name.trim() }]);
    setForm({ name: "", date: "", dueDate: "" });
  };
  return (
    <div className="space-y-3">
      <div className="grid gap-2.5 sm:grid-cols-[1.4fr_1fr_1fr_auto]">
        <input
          className="app-input"
          placeholder="Vaccine (e.g. Tetanus)"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
        <input
          type="date"
          className="app-input app-mono"
          title="Date given"
          value={form.date}
          onChange={(e) => setForm({ ...form, date: e.target.value })}
        />
        <input
          type="date"
          className="app-input app-mono"
          title="Next due date"
          value={form.dueDate}
          onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
        />
        <button type="button" onClick={add} className="app-btn-primary px-4 py-2 text-[12.5px]">
          Add
        </button>
      </div>
      {list.length > 0 && (
        <ul className="app-inset divide-y divide-slate-900/[0.06] dark:divide-white/[0.06]">
          {list.map((v, i) => (
            <li
              key={i}
              className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[13px]"
            >
              <span className="font-medium text-slate-950 dark:text-white">{v.name}</span>
              <span className="app-mono text-[11.5px] text-slate-500 dark:text-slate-400">
                {v.date ? `Given ${v.date}` : "—"}
                {v.dueDate ? ` · Due ${v.dueDate}` : ""}
              </span>
              <button
                type="button"
                onClick={() => onChange(list.filter((_, j) => j !== i))}
                className="grid h-7 w-7 cursor-pointer place-items-center rounded-full text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                aria-label={`Remove ${v.name}`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ContactManager({ contacts = [], onChange }) {
  const list = Array.isArray(contacts) ? contacts : [];
  const [form, setForm] = useState({ name: "", relation: "", phone: "", email: "" });
  const add = () => {
    if (!form.name.trim() || !form.phone.trim()) return;
    onChange([
      ...list,
      {
        ...form,
        name: form.name.trim(),
        phone: normalizePhone(form.phone) || form.phone.trim(),
        email: form.email.trim(),
      },
    ]);
    setForm({ name: "", relation: "", phone: "", email: "" });
  };
  return (
    <div className="space-y-3">
      <div className="grid gap-2.5 sm:grid-cols-2">
        <input
          className="app-input"
          placeholder="Name"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
        <input
          className="app-input"
          placeholder="Relation (e.g. Mother)"
          value={form.relation}
          onChange={(e) => setForm({ ...form, relation: e.target.value })}
        />
        <input
          className="app-input app-mono"
          placeholder="Phone"
          inputMode="tel"
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
        />
        <div className="flex gap-2">
          <input
            type="email"
            className="app-input"
            placeholder="Email (optional)"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
          <button
            type="button"
            onClick={add}
            className="app-btn-primary shrink-0 px-4 py-2 text-[12.5px]"
          >
            Add
          </button>
        </div>
      </div>
      {list.length > 0 && (
        <ul className="app-inset divide-y divide-slate-900/[0.06] dark:divide-white/[0.06]">
          {list.map((c, i) => (
            <li
              key={i}
              className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[13px]"
            >
              <span className="min-w-0">
                <span className="font-medium text-slate-950 dark:text-white">{c.name}</span>{" "}
                {c.relation && (
                  <span className="text-slate-500 dark:text-slate-400">({c.relation})</span>
                )}
                {c.email && (
                  <span className="block truncate text-[11.5px] text-slate-500 dark:text-slate-400">
                    {c.email}
                  </span>
                )}
              </span>
              <span className="app-mono shrink-0 text-[12px] font-medium text-blue-600 dark:text-blue-400">
                {c.phone}
              </span>
              <button
                type="button"
                onClick={() => onChange(list.filter((_, j) => j !== i))}
                className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-full text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                aria-label={`Remove ${c.name}`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function VaccineReminders({ items = [] }) {
  const list = Array.isArray(items) ? items : [];
  const upcoming = list
    .filter((v) => v.dueDate)
    .map((v) => ({ ...v, days: daysUntil(v.dueDate) }))
    .filter((v) => v.days !== null && v.days <= 60)
    .sort((a, b) => a.days - b.days);

  if (upcoming.length === 0) return null;

  return (
    <div className="no-print app-inset mt-4 border-amber-500/35 bg-amber-500/[0.07] p-4 text-[13px]">
      <p className="flex items-center gap-2 font-semibold text-amber-800 dark:text-amber-300">
        <CalendarClock className="h-4 w-4 shrink-0" />
        <span>Upcoming vaccinations</span>
      </p>
      <ul className="mt-2 space-y-1 text-slate-700 dark:text-slate-300">
        {upcoming.map((v, i) => (
          <li key={i} className="flex items-center justify-between gap-2">
            <span>{v.name}</span>
            <span className="app-mono text-[12px] font-medium text-amber-800 dark:text-amber-300">
              {v.days < 0
                ? `overdue ${-v.days}d`
                : v.days === 0
                ? "due today"
                : `due in ${v.days}d`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function daysUntil(dateStr) {
  const d = new Date(dateStr);
  if (isNaN(d)) return null;
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  d.setHours(0, 0, 0, 0);
  return Math.round((d - t) / (24 * 3600 * 1000));
}
