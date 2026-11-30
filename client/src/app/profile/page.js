"use client";

import { useEffect, useState } from "react";
import { IdCard, QrCode, RefreshCw } from "lucide-react";
import { KEYS, useLocalState, calcBMI } from "@/lib/storage";
import { useAuth } from "@/lib/auth";
import { userApi } from "@/lib/api";
import { normalizePhone } from "@/lib/phone";
import { useToast } from "@/lib/toast";
import HealthCard from "@/components/HealthCard";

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

  const set = (field) => (e) =>
    setProfile((p) => ({ ...p, [field]: e.target.value }));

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
        body: "Previous QR/panic links were immediately invalidated.",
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
      push({ variant: "success", title: `${label} copied`, body: "Share carefully with trusted contacts." });
    } catch {
      push({ variant: "info", title: label, body: `${window.location.origin}${path}` });
    }
  };

  const bmi = calcBMI(profile.heightCm, profile.weightKg);

  if (!hydrated) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-16 text-muted">Loading profile…</div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <header className="no-print mb-8">
        <h1 className="font-display text-3xl font-bold">Personal Health Profile</h1>
        <p className="mt-1 text-muted">
          Auto-saved to your account. Powers your Emergency Card, Family Care Circle, and Dashboard.
        </p>
      </header>

      <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        {/* ---------------- FORM ---------------- */}
        <div className="no-print space-y-6">
          <Section title="Identity">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name">
                <input className={inputCls} value={profile.name} onChange={set("name")} placeholder="Jane Doe" />
              </Field>
              <Field label="Date of birth (Private)">
                <input type="date" className={inputCls} value={profile.dob} onChange={set("dob")} />
              </Field>
              <Field label="Gender">
                <select className={inputCls} value={profile.gender} onChange={set("gender")}>
                  <option value="">Select…</option>
                  {GENDERS.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </Field>
              <Field label="Blood group">
                <select className={inputCls} value={profile.bloodGroup} onChange={set("bloodGroup")}>
                  <option value="">Select…</option>
                  {BLOOD_GROUPS.map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              </Field>
              <Field label="Phone number">
                <input className={inputCls} inputMode="tel" value={profile.phone} onChange={set("phone")} onBlur={formatPhone("phone")} placeholder="+880 1XXX-XXXXXX or +1..." autoComplete="off" />
              </Field>
              <Field label="National ID (Private — hidden from QR)">
                <input className={inputCls} inputMode="numeric" value={profile.nid} onChange={set("nid")} placeholder="e.g. 1990123456789" autoComplete="off" />
              </Field>
              <Field label="Area / City">
                <input className={inputCls} value={profile.area} onChange={set("area")} placeholder="e.g. Dhanmondi, Dhaka" />
              </Field>
              <Field label="Full address (Private — hidden from QR)">
                <input className={inputCls} value={profile.address} onChange={set("address")} placeholder="House, road, area, city" />
              </Field>
            </div>
          </Section>

          <Section title="Parent / Guardian">
            <p className="-mt-2 mb-3 text-xs text-muted">
              Automatically notified when you trigger an emergency SOS.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name">
                <input className={inputCls} value={profile.guardianName} onChange={set("guardianName")} placeholder="e.g. Rahim Uddin" autoComplete="off" />
              </Field>
              <Field label="Email (Private — hidden from QR)">
                <input type="email" className={inputCls} value={profile.guardianEmail} onChange={set("guardianEmail")} placeholder="guardian@example.com" autoComplete="off" />
              </Field>
              <Field label="Phone">
                <input className={inputCls} inputMode="tel" value={profile.guardianPhone} onChange={set("guardianPhone")} onBlur={formatPhone("guardianPhone")} placeholder="+880 1XXX-XXXXXX or +1..." autoComplete="off" />
              </Field>
              <Field label="Guardian NID (Private — hidden from QR)">
                <input className={inputCls} inputMode="numeric" value={profile.guardianNid} onChange={set("guardianNid")} placeholder="e.g. 1985123456789" autoComplete="off" />
              </Field>
            </div>
          </Section>

          <Section title="Vitals">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Height (cm)">
                <input type="number" inputMode="decimal" className={inputCls} value={profile.heightCm} onChange={set("heightCm")} placeholder="170" />
              </Field>
              <Field label="Weight (kg)">
                <input type="number" inputMode="decimal" className={inputCls} value={profile.weightKg} onChange={set("weightKg")} placeholder="65" />
              </Field>
              <Field label="BMI">
                <div className={`${inputCls} flex items-center justify-between`}>
                  {bmi ? (
                    <>
                      <span className="font-semibold">{bmi.value}</span>
                      <span className="text-sm text-primary">{bmi.category}</span>
                    </>
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </div>
              </Field>
            </div>
          </Section>

          <Section title="Medical">
            <div className="space-y-4">
              <TagField label="Allergies" placeholder="e.g. Penicillin" value={profile.allergies}
                onChange={(v) => setProfile((p) => ({ ...p, allergies: v }))} />
              <TagField label="Chronic conditions" placeholder="e.g. Asthma" value={profile.conditions}
                onChange={(v) => setProfile((p) => ({ ...p, conditions: v }))} />
              <TagField label="Current medications" placeholder="e.g. Metformin 500mg" value={profile.medications}
                onChange={(v) => setProfile((p) => ({ ...p, medications: v }))} />
            </div>
          </Section>

          <Section title="Vaccination tracker">
            <VaccinationManager
              items={profile.vaccinations}
              onChange={(v) => setProfile((p) => ({ ...p, vaccinations: v }))}
            />
          </Section>

          <Section title="Emergency contacts">
            <ContactManager contacts={contacts} onChange={setContacts} />
          </Section>

          <Section title="Notes & goals">
            <div className="space-y-4">
              <Field label="Family medical history">
                <textarea rows={3} className={inputCls} value={profile.familyHistory} onChange={set("familyHistory")} placeholder="e.g. Father — hypertension; Mother — diabetes" />
              </Field>
              <Field label="Health goals">
                <textarea rows={2} className={inputCls} value={profile.goals} onChange={set("goals")} placeholder="e.g. Lower blood pressure, regular checkups" />
              </Field>
            </div>
          </Section>
        </div>

        {/* ---------------- HEALTH CARD & PRIVACY ---------------- */}
        <div className="space-y-5 lg:sticky lg:top-24 lg:self-start">
          <div>
            <h2 className="no-print mb-3 flex items-center gap-2 font-display text-lg font-semibold">
              <IdCard className="h-5 w-5 text-primary" /> Health Card
            </h2>
            <HealthCard
              profile={profile}
              contacts={contacts}
              publicCardToken={cardMeta?.publicCardToken || null}
            />
            <VaccineReminders items={profile.vaccinations} />
          </div>

          {cardMeta && (
            <section className="no-print glass rounded-2xl p-5 text-sm">
              <h3 className="font-display text-base font-semibold">Public QR Privacy &amp; Panic Link</h3>
              <p className="mt-1 text-xs text-muted">
                National ID, DOB, and full street address are always hidden from public QR scans.
              </p>

              <div className="mt-3 space-y-2">
                {PRIVACY_OPTIONS.map((opt) => (
                  <label key={opt.key} className="flex cursor-pointer items-center justify-between gap-2 text-xs">
                    <span>{opt.label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(cardMeta.cardPrivacy?.[opt.key])}
                      onChange={() => togglePrivacy(opt.key)}
                      className="h-4 w-4 accent-primary"
                    />
                  </label>
                ))}
              </div>

              <div className="mt-4 space-y-2 border-t border-border pt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted">Public QR link</span>
                  <button
                    type="button"
                    onClick={() => copyLink(`/u/${cardMeta.publicCardToken}`, "Public QR link")}
                    className="rounded-lg border border-border px-2.5 py-1 text-xs font-medium hover:border-primary/50"
                  >
                    Copy link
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted">Emergency panic link</span>
                  <button
                    type="button"
                    onClick={() => copyLink(`/p/${cardMeta.panicToken}`, "Panic link")}
                    className="rounded-lg border border-emergency/40 px-2.5 py-1 text-xs font-medium text-emergency hover:bg-emergency/10"
                  >
                    Copy panic link
                  </button>
                </div>
                <button
                  type="button"
                  disabled={rotating}
                  onClick={() => rotateTokens("both")}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-surface-2 px-3 py-2 text-xs font-medium hover:border-primary/50 disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {rotating ? "Rotating…" : "Rotate QR & Panic Links (revoke old ones)"}
                </button>
              </div>
            </section>
          )}

          {cardMeta && (
            <section className="no-print rounded-2xl border border-border bg-surface p-5 text-sm">
              <h3 className="flex items-center gap-2 font-display text-base font-semibold">
                <QrCode className="h-4 w-4 text-primary" /> Recent QR Scan &amp; Panic Activity
              </h3>
              {cardScans.length === 0 ? (
                <p className="mt-2 text-xs text-muted">No public QR scans or panic link triggers logged yet.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {cardScans.slice(0, 8).map((s) => (
                    <li
                      key={s.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border bg-base px-3 py-2 text-xs"
                    >
                      <span className={s.type === "panic_link_triggered" ? "font-semibold text-emergency" : "font-medium text-text"}>
                        {s.type === "panic_link_triggered" ? "Panic link triggered" : "Public QR card scanned"}
                      </span>
                      <span className="text-muted">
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

/* ============== Reusable bits ============== */

const inputCls =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text outline-none focus:border-primary/60";

function Section({ title, children }) {
  return (
    <section className="glass rounded-2xl p-5">
      <h2 className="mb-4 font-display text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-muted">
        {label}
      </span>
      {children}
    </label>
  );
}

function TagField({ label, placeholder, value, onChange }) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const v = draft.trim();
    if (!v) return;
    if (!value.includes(v)) onChange([...value, v]);
    setDraft("");
  };
  return (
    <Field label={label}>
      <div className="flex gap-2">
        <input
          className={inputCls}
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
        <button type="button" onClick={add} className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white">
          Add
        </button>
      </div>
      {value.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {value.map((tag) => (
            <span key={tag} className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-2 px-3 py-1 text-sm">
              {tag}
              <button type="button" onClick={() => onChange(value.filter((t) => t !== tag))} className="text-muted hover:text-emergency" aria-label={`Remove ${tag}`}>
                ✕
              </button>
            </span>
          ))}
        </div>
      )}
    </Field>
  );
}

function VaccinationManager({ items, onChange }) {
  const [form, setForm] = useState({ name: "", date: "", dueDate: "" });
  const add = () => {
    if (!form.name.trim()) return;
    onChange([...items, { ...form, name: form.name.trim() }]);
    setForm({ name: "", date: "", dueDate: "" });
  };
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-[1.5fr_1fr_1fr_auto]">
        <input className={inputCls} placeholder="Vaccine (e.g. Tetanus)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <input type="date" className={inputCls} title="Date given" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
        <input type="date" className={inputCls} title="Next due" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
        <button type="button" onClick={add} className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white">Add</button>
      </div>
      {items.length > 0 && (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {items.map((v, i) => (
            <li key={i} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
              <span className="font-medium">{v.name}</span>
              <span className="text-muted">
                {v.date ? `Given ${v.date}` : "—"}
                {v.dueDate ? ` · Due ${v.dueDate}` : ""}
              </span>
              <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} className="text-muted hover:text-emergency" aria-label="Remove">✕</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ContactManager({ contacts, onChange }) {
  const [form, setForm] = useState({ name: "", relation: "", phone: "", email: "" });
  const add = () => {
    if (!form.name.trim() || !form.phone.trim()) return;
    onChange([
      ...contacts,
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
      <p className="-mt-1 text-xs text-muted">
        Add an email to also notify this contact by email during an emergency SOS.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <input className={inputCls} placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <input className={inputCls} placeholder="Relation (e.g. Mother)" value={form.relation} onChange={(e) => setForm({ ...form, relation: e.target.value })} />
        <input className={inputCls} placeholder="Phone" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        <div className="flex gap-2">
          <input type="email" className={inputCls} placeholder="Email (optional)" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <button type="button" onClick={add} className="shrink-0 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white">Add</button>
        </div>
      </div>
      {contacts.length > 0 && (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {contacts.map((c, i) => (
            <li key={i} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
              <span className="min-w-0">
                <span className="font-medium">{c.name}</span>{" "}
                {c.relation && <span className="text-muted">({c.relation})</span>}
                {c.email && <span className="block truncate text-xs text-muted">{c.email}</span>}
              </span>
              <span className="shrink-0 text-primary">{c.phone}</span>
              <button type="button" onClick={() => onChange(contacts.filter((_, j) => j !== i))} className="shrink-0 text-muted hover:text-emergency" aria-label="Remove">✕</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function VaccineReminders({ items }) {
  const upcoming = items
    .filter((v) => v.dueDate)
    .map((v) => ({ ...v, days: daysUntil(v.dueDate) }))
    .filter((v) => v.days !== null && v.days <= 60)
    .sort((a, b) => a.days - b.days);

  if (upcoming.length === 0) return null;

  return (
    <div className="no-print mt-4 rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm">
      <p className="font-semibold text-warning">💉 Upcoming vaccinations</p>
      <ul className="mt-2 space-y-1">
        {upcoming.map((v, i) => (
          <li key={i}>
            {v.name} —{" "}
            {v.days < 0 ? `overdue by ${-v.days}d` : v.days === 0 ? "due today" : `due in ${v.days}d`}
          </li>
        ))}
      </ul>
    </div>
  );
}

function daysUntil(dateStr) {
  const d = new Date(dateStr);
  if (isNaN(d)) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  d.setHours(0, 0, 0, 0);
  return Math.round((d - today) / (24 * 3600 * 1000));
}
