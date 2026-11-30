"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Copy, Link2, Mail, Trash2, UserPlus, UsersRound } from "lucide-react";
import { KEYS, useLocalState } from "@/lib/storage";
import { careCircleApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/lib/toast";
import FamilyMemberCard from "@/components/FamilyMemberCard";
import HealthCard from "@/components/HealthCard";

const RELATIONS = ["Parent", "Child", "Spouse", "Other"];
const INVITE_RELATIONS = ["parent", "spouse", "child", "sibling", "caregiver", "other"];
const RISKS = ["Low", "Medium", "High"];
const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const EMPTY = {
  name: "",
  relation: "Parent",
  email: "",
  dob: "",
  bloodGroup: "",
  conditions: [],
  medications: [],
  risk: "Low",
  alert: "",
};

export default function FamilyPage() {
  const [family, setFamily, hydrated] = useLocalState(KEYS.family, []);
  const [form, setForm] = useState(EMPTY);
  const [selectedId, setSelectedId] = useState(null);
  const { user } = useAuth();
  const { push } = useToast();

  const [circle, setCircle] = useState({ members: [], invites: [], myCheckIn: null, entitlements: null });
  const [inviteForm, setInviteForm] = useState({ relation: "caregiver", role: "caregiver", label: "" });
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
      push({ variant: "emergency", title: "Failed", body: err?.message || "Could not send check-in." });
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
      push({ variant: "emergency", title: "Could not create invite", body: err?.message || "Limit reached or error." });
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
    return <div className="mx-auto max-w-6xl px-4 py-16 text-muted">Loading…</div>;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold sm:text-3xl">Family Care Circle</h1>
          <p className="mt-1 text-sm text-muted">
            Link real family accounts for live daily check-ins &amp; urgent alerts, or store dependent profiles.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={checkingIn}
            onClick={() => sendCheckIn("ok")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white"
          >
            <CheckCircle2 className="h-4 w-4" /> I&apos;m Okay Today
          </button>
          <button
            type="button"
            disabled={checkingIn}
            onClick={() => sendCheckIn("need_help")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emergency/40 bg-emergency/5 px-3.5 py-2 text-xs font-semibold text-emergency"
          >
            <AlertTriangle className="h-4 w-4" /> Need Help
          </button>
        </div>
      </div>

      {/* Connected Care Circle Accounts */}
      <section className="mt-6 rounded-2xl border border-border bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UsersRound className="h-5 w-5 text-family" />
            <h2 className="font-display text-lg font-semibold">Connected Care Circle Accounts</h2>
          </div>
          {circle.entitlements && (
            <span className="rounded-full border border-border bg-base px-2.5 py-0.5 text-[11px] font-medium text-muted">
              {circle.members.length} / {circle.entitlements.careCircleMaxMembers} seats ({circle.entitlements.plan})
            </span>
          )}
        </div>

        <div className="mt-4 grid gap-6 lg:grid-cols-2">
          <div>
            {circle.members.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border bg-base p-4 text-xs text-muted">
                No linked family accounts yet. Create an invite link on the right to connect a spouse, parent, child, or caregiver.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {circle.members.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-base px-3.5 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-text">
                        {m.name} <span className="text-xs capitalize text-muted">({m.relation})</span>
                      </p>
                      <p className="text-xs text-muted">
                        {m.lastCheckIn?.at
                          ? `Last check-in: ${m.lastCheckIn.status} · ${new Date(m.lastCheckIn.at).toLocaleString()}`
                          : "No check-in yet"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removePeer(m.id)}
                      className="text-muted hover:text-emergency"
                      aria-label="Remove Care Circle peer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-border bg-base p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
              <UserPlus className="h-3.5 w-3.5 text-primary" /> Invite a Family Member or Caregiver
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              <select
                value={inviteForm.relation}
                onChange={(e) => setInviteForm((f) => ({ ...f, relation: e.target.value }))}
                className={input}
              >
                {INVITE_RELATIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <input
                className={`${input} sm:col-span-2`}
                placeholder="Label (optional, e.g. Mom)"
                value={inviteForm.label}
                onChange={(e) => setInviteForm((f) => ({ ...f, label: e.target.value }))}
              />
            </div>
            <button
              type="button"
              disabled={inviting}
              onClick={createInvite}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
            >
              <Link2 className="h-3.5 w-3.5" />
              {inviting ? "Creating…" : "Create Invite Link"}
            </button>

            {circle.invites?.length > 0 && (
              <ul className="mt-3 space-y-1.5 border-t border-border pt-3">
                {circle.invites.map((inv) => {
                  const link = typeof window !== "undefined" ? `${window.location.origin}/invite/${inv.token}` : `/invite/${inv.token}`;
                  return (
                    <li key={inv.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate capitalize text-muted">
                        Pending {inv.relation} {inv.label ? `(${inv.label})` : ""}
                      </span>
                      <button
                        type="button"
                        onClick={() => navigator.clipboard?.writeText(link)}
                        className="inline-flex items-center gap-1 rounded border border-border bg-surface px-2 py-1 font-medium text-primary"
                      >
                        <Copy className="h-3 w-3" /> Copy link
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Guardian dashboard summary for dependent profiles */}
      {family.length > 0 && (
        <section className="glass mt-6 rounded-2xl p-5">
          <h2 className="mb-3 font-display font-semibold">Dependent Profile Overview</h2>
          <ul className="space-y-2">
            {family.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm">
                <span className="flex items-center gap-2 font-medium">
                  <span>{m.name} — {m.relation}</span>
                  {m.email && (
                    <span className="inline-flex items-center gap-1 text-xs text-success" title={`SOS alerts to ${m.email}`}>
                      <Mail className="h-3 w-3" /> alerts on
                    </span>
                  )}
                </span>
                <span className="flex items-center gap-2 text-muted">
                  <span className={riskText(m.risk)}>{m.risk} risk</span>
                  {m.alert && (
                    <span className="inline-flex items-center gap-1 text-warning">
                      <AlertTriangle className="h-3.5 w-3.5" /> {m.alert}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <section>
            <h2 className="mb-3 font-display text-xl font-semibold">Dependent Profiles</h2>
            {family.length === 0 ? (
              <p className="glass rounded-2xl p-6 text-sm text-muted">No dependent profiles yet. Add a child or parent without a smartphone below.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {family.map((m) => (
                  <FamilyMemberCard
                    key={m.id}
                    member={m}
                    selected={selectedId === m.id}
                    onSelect={() => setSelectedId(m.id)}
                    onRemove={() => removeMember(m.id)}
                  />
                ))}
              </div>
            )}
          </section>

          <section className="glass rounded-2xl p-5">
            <h2 className="mb-1 font-display font-semibold">Add a dependent member</h2>
            <p className="mb-3 text-xs text-muted">Add an email to alert this person automatically when you trigger an emergency SOS.</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <input className={input} placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <select className={input} value={form.relation} onChange={(e) => setForm({ ...form, relation: e.target.value })}>
                {RELATIONS.map((r) => <option key={r}>{r}</option>)}
              </select>
              <input type="email" className={`${input} sm:col-span-2`} placeholder="Email (for SOS alerts)" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="off" />
              <input type="date" className={input} value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} />
              <select className={input} value={form.bloodGroup} onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}>
                <option value="">Blood group…</option>
                {BLOOD_GROUPS.map((b) => <option key={b}>{b}</option>)}
              </select>
              <input className={input} placeholder="Conditions (comma separated)" value={form.conditions} onChange={(e) => setForm({ ...form, conditions: e.target.value })} />
              <input className={input} placeholder="Medications (comma separated)" value={form.medications} onChange={(e) => setForm({ ...form, medications: e.target.value })} />
              <select className={input} value={form.risk} onChange={(e) => setForm({ ...form, risk: e.target.value })}>
                {RISKS.map((r) => <option key={r}>{r} risk</option>)}
              </select>
              <input className={input} placeholder="Alert (e.g. Medication due 8PM)" value={form.alert} onChange={(e) => setForm({ ...form, alert: e.target.value })} />
            </div>
            <button type="button" onClick={addMember} className="mt-3 rounded-lg bg-family px-4 py-2 text-sm font-semibold text-white">
              Add member
            </button>
          </section>
        </div>

        <div className="lg:sticky lg:top-24 lg:self-start">
          <h2 className="mb-3 font-display text-lg font-semibold">Member Card</h2>
          {selected ? (
            <div className="space-y-3">
              <HealthCard
                profile={{
                  name: selected.name,
                  bloodGroup: selected.bloodGroup,
                  dob: selected.dob,
                  conditions: selected.conditions,
                  medications: selected.medications,
                  allergies: [],
                }}
                contacts={[]}
              />
              <div className="glass rounded-2xl p-4 text-sm">
                <p><span className="text-muted">Relation:</span> {selected.relation}</p>
                <p><span className="text-muted">Risk:</span> <span className={riskText(selected.risk)}>{selected.risk}</span></p>
                {selected.alert && (
                  <p className="mt-1 flex items-center gap-1 text-warning">
                    <AlertTriangle className="h-3.5 w-3.5" /> {selected.alert}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <p className="glass rounded-2xl p-6 text-sm text-muted">
              Select a dependent member to view their emergency card.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

const input = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary/60";

function splitList(v) {
  if (Array.isArray(v)) return v;
  return v.split(",").map((s) => s.trim()).filter(Boolean);
}

function riskText(risk) {
  return risk === "High" ? "text-emergency" : risk === "Medium" ? "text-warning" : "text-success";
}
