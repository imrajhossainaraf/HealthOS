"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Copy,
  IdCard,
  Link2,
  Mail,
  Plus,
  Trash2,
  User,
  UserPlus,
  UsersRound,
} from "lucide-react";
import { KEYS, useLocalState } from "@/lib/storage";
import { matchesMember } from "@/lib/memberScope";
import { careCircleApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/lib/toast";
import FamilyMemberCard from "@/components/FamilyMemberCard";
import HealthCard from "@/components/HealthCard";
import PwaPushCard from "@/components/PwaPushCard";
import {
  EmptyState,
  PageHeader,
  PanelHeader,
  PropertyRow,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";

const RELATIONS = ["Parent", "Child", "Spouse", "Other"];
const INVITE_RELATIONS = ["parent", "spouse", "child", "sibling", "caregiver", "other"];
const RISKS = ["Low", "Medium", "High"];
const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const EMPTY = {
  name: "",
  relation: "Parent",
  email: "",
  dob: "",
  gender: "",
  bloodGroup: "",
  allergies: "",
  conditions: [],
  medications: [],
  risk: "Low",
  alert: "",
};

export default function FamilyPage() {
  const [profile] = useLocalState(KEYS.profile, {});
  const [family, setFamily, hydrated] = useLocalState(KEYS.family, []);
  const [contacts] = useLocalState(KEYS.emergencyContacts, []);
  const [prescriptions] = useLocalState(KEYS.prescriptions, []);
  const [form, setForm] = useState(EMPTY);
  const [selectedId, setSelectedId] = useState(null);
  const { user } = useAuth();
  const { push } = useToast();

  const [circle, setCircle] = useState({
    members: [],
    invites: [],
    myCheckIn: null,
    entitlements: null,
  });
  const [inviteForm, setInviteForm] = useState({
    relation: "caregiver",
    role: "caregiver",
    label: "",
  });
  const [inviting, setInviting] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);

  const loadCircle = () => {
    careCircleApi
      .get()
      .then((res) => setCircle(res))
      .catch(() => {});
  };

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    careCircleApi
      .get()
      .then((res) => {
        if (!cancelled) setCircle(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const sendCheckIn = async (status = "ok") => {
    setCheckingIn(true);
    try {
      const res = await careCircleApi.checkIn({ status, note: "" });
      setCircle((c) => ({ ...c, myCheckIn: res.checkIn }));
      push({
        variant: status === "ok" ? "success" : "emergency",
        title: status === "ok" ? "Checked in" : "Help alert sent",
        body: `Notified ${res.notifiedCount} linked Care Circle member(s).`,
      });
    } catch (err) {
      push({
        variant: "emergency",
        title: "Failed",
        body: err?.message || "Could not send check-in.",
      });
    } finally {
      setCheckingIn(false);
    }
  };

  const createInvite = async () => {
    setInviting(true);
    try {
      const res = await careCircleApi.createInvite(inviteForm);
      const url = `${window.location.origin}/invite/${res.invite.token}`;
      navigator.clipboard?.writeText(url).catch(() => {});
      push({
        variant: "success",
        title: "Care Circle invite link created",
        body: "Invite link copied! Send it to your family member or caregiver.",
      });
      setInviteForm({ relation: "caregiver", role: "caregiver", label: "" });
      loadCircle();
    } catch (err) {
      push({
        variant: "emergency",
        title: "Could not create invite",
        body: err?.message || "Limit reached or error.",
      });
    } finally {
      setInviting(false);
    }
  };

  const removePeer = async (id) => {
    try {
      await careCircleApi.removeMember(id);
      loadCircle();
    } catch {
      push({ variant: "emergency", title: "Remove failed", body: "Try again." });
    }
  };

  const addMember = () => {
    if (!form.name.trim()) return;
    const member = {
      id: Date.now().toString(36),
      ...form,
      name: form.name.trim(),
      email: form.email.trim(),
      allergies: splitList(form.allergies),
      conditions: splitList(form.conditions),
      medications: splitList(form.medications),
    };
    setFamily((f) => [...f, member]);
    setForm(EMPTY);
  };

  const removeMember = (id) => {
    setFamily((f) => f.filter((m) => m.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  const selected = family.find((m) => m.id === selectedId);

  if (!hydrated) {
    return (
      <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-8 sm:px-6">
        <div className="h-14 w-64 animate-pulse rounded-2xl bg-slate-950/[0.06] dark:bg-white/[0.06]" />
        <div className="app-panel h-56 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1280px] px-3.5 py-5 sm:px-6 sm:py-7">
      <PageHeader
        title="Family Care Circle"
        meta={
          circle.entitlements ? (
            <StatusBadge tone="indigo" mono>
              {circle.members.length}/{circle.entitlements.careCircleMaxMembers} seats
            </StatusBadge>
          ) : null
        }
        description="Link family accounts for live daily check-ins and urgent alerts, or store dependent profiles for aging parents and children."
        actions={
          <>
            <button
              type="button"
              disabled={checkingIn}
              onClick={() => sendCheckIn("ok")}
              className="app-btn-emerald px-4 py-2 text-[12.5px]"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>I&apos;m Okay Today</span>
            </button>
            <button
              type="button"
              disabled={checkingIn}
              onClick={() => sendCheckIn("need_help")}
              className="app-btn-danger-soft px-4 py-2 text-[12.5px]"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Need Help</span>
            </button>
          </>
        }
      />

      {/* Household Member Health Pages (Self + Every Family Member) */}
      <section className="app-panel mt-5 p-4.5 sm:mt-6 sm:p-6">
        <PanelHeader
          icon={IdCard}
          iconTone="blue"
          title="Household Health Pages"
          subtitle="Every member has one dedicated page combining medications, prescriptions, vitals, documents, medical history, and appointments."
          action={
            <StatusBadge tone="blue" mono>
              {1 + circle.members.length + family.length} member
              {circle.members.length + family.length === 0 ? "" : "s"}
            </StatusBadge>
          }
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Link
            href="/family/self"
            className="app-inset group flex items-center justify-between gap-3 p-4 transition-colors hover:border-blue-500/40"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl border border-blue-500/25 bg-blue-500/[0.1] text-blue-600 dark:text-blue-400">
                {profile?.photoDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={profile.photoDataUrl}
                    alt={profile?.name || "Myself"}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <User className="h-4.5 w-4.5" />
                )}
              </span>
              <div className="min-w-0">
                <p className="truncate font-landing-headline text-[14.5px] font-semibold text-zinc-950 dark:text-white">
                  {profile?.name || user?.name || "Myself"}
                </p>
                <p className="app-mono text-[11.5px] text-zinc-500 dark:text-zinc-400">
                  Primary · {profile?.bloodGroup || "Blood unset"} ·{" "}
                  {prescriptions.filter((rx) => matchesMember(rx, "self")).length} Rx
                </p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-blue-600 transition-transform group-hover:translate-x-0.5 dark:text-blue-400" />
          </Link>

          {circle.members.map((m) => (
            <Link
              key={`linked-${m.id}`}
              href={`/family/care/${encodeURIComponent(m.id)}`}
              className="app-inset group flex items-center justify-between gap-3 p-4 transition-colors hover:border-blue-500/40"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl border border-blue-500/25 bg-blue-500/[0.1] text-blue-600 dark:text-blue-400">
                  {m.photoDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={m.photoDataUrl}
                      alt={m.name || "Member"}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Link2 className="h-4.5 w-4.5" />
                  )}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate font-landing-headline text-[14.5px] font-semibold text-zinc-950 dark:text-white">
                      {m.name}
                    </p>
                    <StatusBadge tone="purple">Linked</StatusBadge>
                  </div>
                  <p className="app-mono truncate text-[11.5px] text-zinc-500 dark:text-zinc-400">
                    <span className="capitalize">{m.relation}</span> ·{" "}
                    {m.bloodGroup || "Blood unset"}
                    {m.lastCheckIn?.status ? ` · ${m.lastCheckIn.status}` : ""}
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-blue-600 transition-transform group-hover:translate-x-0.5 dark:text-blue-400" />
            </Link>
          ))}

          {family.map((m) => {
            const rxCount = prescriptions.filter((rx) => matchesMember(rx, m.id)).length;
            return (
              <Link
                key={m.id}
                href={`/family/${encodeURIComponent(m.id)}`}
                className="app-inset group flex items-center justify-between gap-3 p-4 transition-colors hover:border-violet-500/40"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl border border-violet-500/25 bg-violet-500/[0.1] text-violet-600 dark:text-violet-400">
                    {m.photoDataUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={m.photoDataUrl}
                        alt={m.name || "Member"}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <UsersRound className="h-4.5 w-4.5" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-landing-headline text-[14.5px] font-semibold text-zinc-950 dark:text-white">
                      {m.name}
                    </p>
                    <p className="app-mono text-[11.5px] text-zinc-500 dark:text-zinc-400">
                      {m.relation} · {m.bloodGroup || "Blood unset"} · {rxCount} Rx
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-violet-600 transition-transform group-hover:translate-x-0.5 dark:text-violet-400" />
              </Link>
            );
          })}
        </div>
      </section>

      {/* Connected Care Circle Accounts */}
      <section className="app-panel mt-5 p-4.5 sm:mt-6 sm:p-6">
        <PanelHeader
          icon={UsersRound}
          iconTone="purple"
          title="Connected Care Circle Accounts"
          subtitle="Linked accounts receive real-time daily check-ins, high-risk vital flags, and SOS dispatches."
          action={
            circle.entitlements && (
              <StatusBadge tone="purple" mono>
                {circle.entitlements.plan}
              </StatusBadge>
            )
          }
        />

        <PwaPushCard />

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="min-w-0">
            {circle.members.length === 0 ? (
              <EmptyState
                icon={UsersRound}
                iconTone="purple"
                title="No linked accounts yet"
                description="Generate an invite link on the right to connect a spouse, parent, child, or caregiver."
              />
            ) : (
              <ul className="space-y-2.5">
                {circle.members.map((m) => (
                  <li
                    key={m.id}
                    className="app-inset flex items-center justify-between gap-3 px-3.5 py-3 text-[13.5px] transition-colors hover:border-blue-500/35"
                  >
                    <Link
                      href={`/family/care/${encodeURIComponent(m.id)}`}
                      className="flex min-w-0 flex-1 items-center gap-3"
                    >
                      <span className="grid h-8.5 w-8.5 shrink-0 place-items-center overflow-hidden rounded-full bg-violet-600 text-[11px] font-semibold text-white">
                        {m.photoDataUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={m.photoDataUrl}
                            alt={m.name || "Member"}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          (m.name || "F").slice(0, 2).toUpperCase()
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-zinc-950 dark:text-white">
                          {m.name}{" "}
                          <span className="text-[12px] font-normal capitalize text-zinc-500 dark:text-zinc-400">
                            ({m.relation})
                          </span>
                        </p>
                        <p className="app-mono text-[11.5px] text-zinc-500 dark:text-zinc-400">
                          {m.lastCheckIn?.at
                            ? `${m.lastCheckIn.status} · ${new Date(
                                m.lastCheckIn.at
                              ).toLocaleString()}`
                            : "No check-in yet"}
                        </p>
                      </div>
                    </Link>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Link
                        href={`/family/care/${encodeURIComponent(m.id)}`}
                        className="app-btn-secondary px-2.5 py-1 text-[11.5px]"
                      >
                        <span>View</span>
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => removePeer(m.id)}
                        className="grid h-7.5 w-7.5 shrink-0 cursor-pointer place-items-center rounded-full text-zinc-400 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                        aria-label={`Remove ${m.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="app-inset min-w-0 p-4 sm:p-4.5">
            <p className="flex items-center gap-2 text-[13px] font-semibold text-zinc-950 dark:text-white">
              <UserPlus className="h-4 w-4 text-violet-600 dark:text-violet-400" />
              <span>Invite a Family Member or Caregiver</span>
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <select
                value={inviteForm.relation}
                onChange={(e) => setInviteForm((f) => ({ ...f, relation: e.target.value }))}
                aria-label="Relation"
                className="app-select capitalize"
              >
                {INVITE_RELATIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <input
                className="app-input sm:col-span-2"
                placeholder="Label (optional, e.g. Mom)"
                value={inviteForm.label}
                onChange={(e) => setInviteForm((f) => ({ ...f, label: e.target.value }))}
              />
            </div>
            <button
              type="button"
              disabled={inviting}
              onClick={createInvite}
              className="app-btn-accent mt-3 w-full px-4.5 py-2.5 text-[12.5px] sm:w-auto sm:py-2"
            >
              <Link2 className="h-3.5 w-3.5" />
              <span>{inviting ? "Creating…" : "Create Invite Link"}</span>
            </button>

            {circle.invites?.length > 0 && (
              <ul className="mt-3.5 space-y-2 border-t border-black/[0.07] pt-3 dark:border-white/[0.08]">
                {circle.invites.map((inv) => {
                  const link =
                    typeof window !== "undefined"
                      ? `${window.location.origin}/invite/${inv.token}`
                      : `/invite/${inv.token}`;
                  return (
                    <li
                      key={inv.id}
                      className="flex items-center justify-between gap-2 text-[12px]"
                    >
                      <span className="truncate capitalize text-slate-600 dark:text-slate-400">
                        Pending {inv.relation} {inv.label ? `(${inv.label})` : ""}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(link).catch(() => {});
                          push({ variant: "success", title: "Invite link copied" });
                        }}
                        className="app-btn-secondary px-2.5 py-1 text-[11px]"
                      >
                        <Copy className="h-3 w-3" />
                        <span>Copy</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Dependent Profile Overview */}
      {family.length > 0 && (
        <section className="app-panel mt-5 overflow-hidden p-5">
          <PanelHeader
            icon={AlertTriangle}
            iconTone="amber"
            band="amber"
            title="Dependent Profile Overview"
          />
          <ul className="space-y-2">
            {family.map((m) => (
              <li
                key={m.id}
                className="app-inset flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-[13px]"
              >
                <span className="flex flex-wrap items-center gap-2 font-medium text-slate-950 dark:text-white">
                  <span>
                    {m.name} · <span className="text-slate-500 dark:text-slate-400">{m.relation}</span>
                  </span>
                  {m.email && (
                    <StatusBadge tone="emerald">
                      <Mail className="h-3 w-3" /> SOS alerts on
                    </StatusBadge>
                  )}
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  <StatusBadge tone={riskTone(m.risk)}>{m.risk} risk</StatusBadge>
                  {m.alert && <StatusBadge tone="amber">{m.alert}</StatusBadge>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Dependent Profiles Grid + Add Form + Sticky Member Card */}
      <div className="mt-6 grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-5 lg:col-span-7">
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-landing-headline text-[16px] font-semibold tracking-[-0.02em] text-slate-950 dark:text-white">
                Dependent Profiles
              </h2>
              <span className="app-mono text-[11.5px] text-slate-500 dark:text-slate-400">
                {family.length} saved
              </span>
            </div>
            {family.length === 0 ? (
              <EmptyState
                icon={UsersRound}
                iconTone="indigo"
                title="No dependent profiles yet"
                description="Add a child or elderly parent without a smartphone below to keep their emergency card handy."
              />
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {family.map((m) => (
                  <FamilyMemberCard
                    key={m.id}
                    member={m}
                    href={`/family/${encodeURIComponent(m.id)}`}
                    rxCount={prescriptions.filter((rx) => matchesMember(rx, m.id)).length}
                    selected={selectedId === m.id}
                    onSelect={() => setSelectedId(m.id)}
                    onRemove={() => removeMember(m.id)}
                  />
                ))}
              </div>
            )}
          </section>

          <section className="app-panel overflow-hidden p-5">
            <PanelHeader
              icon={Plus}
              iconTone="indigo"
              band="indigo"
              title="Add a Dependent Member"
              subtitle="Add an email address to alert this family member automatically when you trigger an SOS."
            />
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                className="app-input"
                placeholder="Name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
              <select
                className="app-select"
                value={form.relation}
                onChange={(e) => setForm({ ...form, relation: e.target.value })}
              >
                {RELATIONS.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
              <input
                type="email"
                className="app-input sm:col-span-2"
                placeholder="Email (for SOS alerts)"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                autoComplete="off"
              />
              <input
                type="date"
                className="app-input app-mono"
                value={form.dob}
                onChange={(e) => setForm({ ...form, dob: e.target.value })}
              />
              <select
                className="app-select app-mono"
                value={form.bloodGroup}
                onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}
              >
                <option value="">Blood group…</option>
                {BLOOD_GROUPS.map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
              <input
                className="app-input sm:col-span-2"
                placeholder="Allergies (comma separated)"
                value={form.allergies}
                onChange={(e) => setForm({ ...form, allergies: e.target.value })}
              />
              <input
                className="app-input"
                placeholder="Conditions (comma separated)"
                value={form.conditions}
                onChange={(e) => setForm({ ...form, conditions: e.target.value })}
              />
              <input
                className="app-input"
                placeholder="Medications (comma separated)"
                value={form.medications}
                onChange={(e) => setForm({ ...form, medications: e.target.value })}
              />
              <select
                className="app-select"
                value={form.risk}
                onChange={(e) => setForm({ ...form, risk: e.target.value })}
              >
                {RISKS.map((r) => (
                  <option key={r} value={r}>
                    {r} risk
                  </option>
                ))}
              </select>
              <input
                className="app-input"
                placeholder="Alert (e.g. Medication due 8PM)"
                value={form.alert}
                onChange={(e) => setForm({ ...form, alert: e.target.value })}
              />
            </div>
            <button
              type="button"
              onClick={addMember}
              className="app-btn-indigo mt-4 px-5 py-2.5 text-[13px]"
            >
              <Plus className="h-4 w-4" />
              <span>Add dependent member</span>
            </button>
          </section>
        </div>

        <div className="min-w-0 lg:sticky lg:top-22 lg:col-span-5 lg:self-start">
          <h2 className="mb-3 flex items-center gap-2 font-landing-headline text-[16px] font-semibold tracking-[-0.02em] text-zinc-950 dark:text-white">
            <IdCard className="h-4.5 w-4.5 text-blue-600 dark:text-blue-400" />
            <span>Member Card Preview</span>
          </h2>
          {selected ? (
            <div className="space-y-4">
              <HealthCard
                profile={{
                  name: selected.name,
                  photoDataUrl: selected.photoDataUrl || "",
                  bloodGroup: selected.bloodGroup,
                  dob: selected.dob,
                  gender: selected.gender,
                  conditions: selected.conditions,
                  medications: selected.medications,
                  allergies: splitList(selected.allergies || []),
                  criticalWarnings: splitList(selected.criticalWarnings || []),
                }}
                contacts={contacts}
                memberRelation={selected.relation || ""}
                emergencyNotes={selected.emergencyNotes || ""}
              />
              <div className="app-panel p-4">
                <dl className="divide-y divide-slate-200 dark:divide-[#263147]">
                  <PropertyRow label="Relation" value={selected.relation} />
                  <PropertyRow
                    label="Care Risk Level"
                    value={<StatusBadge tone={riskTone(selected.risk)}>{selected.risk}</StatusBadge>}
                  />
                  {selected.alert && (
                    <PropertyRow
                      label="Active Reminder"
                      value={selected.alert}
                      accent="text-amber-700 dark:text-amber-300"
                    />
                  )}
                </dl>
                <Link
                  href={`/family/${encodeURIComponent(selected.id)}`}
                  className="app-btn-primary mt-3 w-full px-4 py-2 text-[12.5px]"
                >
                  <span>Open {selected.name}&apos;s Full Health Page</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ) : (
            <EmptyState
              icon={IdCard}
              iconTone="emerald"
              title="No member selected"
              description="Select any dependent profile card on the left to inspect or print their emergency medical ID."
            />
          )}
        </div>
      </div>
    </div>
  );
}

function splitList(v) {
  if (Array.isArray(v)) return v;
  return v
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function riskTone(risk) {
  return risk === "High" ? "rose" : risk === "Medium" ? "amber" : "emerald";
}
