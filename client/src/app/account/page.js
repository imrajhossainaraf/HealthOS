"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Cloud,
  Download,
  Globe,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { userApi, vitalsApi } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { registerPush } from "@/lib/push";
import {
  KEYS,
  readStorage,
  writeStorage,
  clearAllHealthStorage,
} from "@/lib/storage";

const ALLOWED_IMPORT_KEYS = new Set([
  ...Object.values(KEYS),
  `${KEYS.community}:volunteerOptIn`,
  `${KEYS.profile}:agent`,
]);

export default function AccountPage() {
  const router = useRouter();
  const { user, status, logout, changePassword, deleteAccount } = useAuth();
  const { lang, setLang } = useI18n();
  const [msg, setMsg] = useState(null);
  const [pushStatus, setPushStatus] = useState("");
  const [planState, setPlanState] = useState(null);

  const [pwForm, setPwForm] = useState({ currentPassword: "", newPassword: "" });
  const [pwMsg, setPwMsg] = useState(null);
  const [pwBusy, setPwBusy] = useState(false);

  const [delForm, setDelForm] = useState({ password: "", confirmText: "" });
  const [delErr, setDelErr] = useState(null);
  const [delBusy, setDelBusy] = useState(false);

  useEffect(() => {
    if (status !== "authed") return;
    let cancelled = false;
    userApi
      .entitlements()
      .then((res) => {
        if (!cancelled) setPlanState(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [status]);

  const enablePush = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setPushStatus("Notifications are not supported in this browser.");
      return;
    }
    try {
      if (Notification.permission === "default") {
        await Notification.requestPermission();
      }
      if (Notification.permission === "denied") {
        setPushStatus("Browser notifications are blocked in site settings.");
        return;
      }
      await registerPush();
      setPushStatus("Push alerts active on this browser (if VAPID keys are configured).");
    } catch {
      setPushStatus("Could not register push notifications.");
    }
  };

  const exportData = async () => {
    const data = {};
    for (const key of Object.values(KEYS)) data[key] = readStorage(key, null);
    if (status === "authed") {
      try {
        const res = await vitalsApi.list({ limit: 200 });
        data.serverVitals = res.vitals || [];
      } catch {
        // Export local sections even if offline.
      }
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `healthore-backup-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importData = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!data || typeof data !== "object" || Array.isArray(data)) {
          throw new Error("Invalid backup format");
        }
        let imported = 0;
        for (const [k, v] of Object.entries(data)) {
          if (ALLOWED_IMPORT_KEYS.has(k) && v !== undefined && v !== null) {
            writeStorage(k, v);
            imported += 1;
          }
        }
        setMsg(
          imported > 0
            ? { tone: "success", text: `Imported ${imported} section${imported === 1 ? "" : "s"}.` }
            : { tone: "warn", text: "No valid HealthORE sections found in that file." }
        );
      } catch {
        setMsg({ tone: "warn", text: "Could not read that backup file." });
      }
    };
    reader.readAsText(file);
  };

  const clearLocalOnly = () => {
    if (!confirm("Clear HealthORE cache on this browser? Your cloud account data stays safe.")) return;
    clearAllHealthStorage();
    setMsg({ tone: "success", text: "Local browser cache cleared (cloud data preserved)." });
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPwMsg(null);
    setPwBusy(true);
    try {
      await changePassword(pwForm.currentPassword, pwForm.newPassword);
      setPwForm({ currentPassword: "", newPassword: "" });
      setPwMsg({ tone: "success", text: "Password updated. Other sessions were signed out." });
    } catch (err) {
      setPwMsg({ tone: "error", text: err?.message || "Could not update password." });
    } finally {
      setPwBusy(false);
    }
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    setDelErr(null);
    setDelBusy(true);
    try {
      await deleteAccount(delForm);
      router.replace("/");
    } catch (err) {
      setDelErr(err?.message || "Could not delete account.");
      setDelBusy(false);
    }
  };

  const ent = planState?.entitlements;
  const usage = planState?.usage;

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-3xl font-bold">Account &amp; Security</h1>

      {/* Identity */}
      <section className="glass mt-6 rounded-2xl p-5">
        {status === "authed" ? (
          <>
            <p className="text-sm text-muted">Signed in as</p>
            <p className="font-display text-lg font-semibold">{user?.name || "—"}</p>
            <p className="text-sm text-muted">{user?.email}</p>
            <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-success/40 bg-success/10 px-3 py-1 text-xs font-medium text-success">
              <Cloud className="h-3.5 w-3.5" /> Syncing to your account
            </div>
            <div className="mt-4">
              <button
                type="button"
                onClick={logout}
                className="rounded-lg border border-border px-4 py-2 text-sm hover:border-primary/50"
              >
                Sign out
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm">You’re not signed in.</p>
            <Link href="/login" className="mt-3 inline-block rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white">
              Sign in / Register
            </Link>
          </>
        )}
      </section>

      {/* SaaS Plan & Entitlements */}
      {status === "authed" && ent && (
        <section className="glass mt-6 rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              <h2 className="font-display font-semibold">Plan &amp; Usage</h2>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold uppercase text-primary">
              <ShieldCheck className="h-3.5 w-3.5" />
              {ent.plan === "free" ? "Free Launch Plan" : ent.plan}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted">
            All core family, clinical, and emergency tools are unlocked free during launch.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <UsageTile
              label="Care Circle Seats"
              value={`${usage?.careCircleMembers ?? 0} / ${ent.careCircleMaxMembers}`}
            />
            <UsageTile label="Vitals Logged" value={String(usage?.vitalsCount ?? 0)} />
            <UsageTile label="Open Blood Requests" value={String(usage?.activeBloodRequests ?? 0)} />
          </div>

          <p className="mt-3 text-xs text-muted">
            Included limits: up to {ent.aiMonthlyQuota} AI requests/mo · {ent.summaryTtlHours}h Doctor Summary links.
          </p>
        </section>
      )}

      {/* Language & Push Preferences */}
      <section className="glass mt-6 rounded-2xl p-5">
        <h2 className="font-display font-semibold">App Preferences</h2>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div className="flex items-center gap-2 text-sm">
            <Globe className="h-4 w-4 text-primary" />
            <span>Interface language</span>
          </div>
          <div className="inline-flex rounded-lg border border-border bg-base p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setLang("en")}
              className={`rounded-md px-3 py-1 ${lang === "en" ? "bg-primary text-white" : "text-muted"}`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLang("bn")}
              className={`rounded-md px-3 py-1 ${lang === "bn" ? "bg-primary text-white" : "text-muted"}`}
            >
              বাংলা
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm">
            <Bell className="h-4 w-4 text-primary" />
            <span>Background SOS &amp; Care Circle push alerts</span>
          </div>
          <button
            type="button"
            onClick={enablePush}
            className="rounded-lg border border-border bg-surface-2 px-3 py-1.5 text-xs font-semibold hover:border-primary/50"
          >
            Enable Push Alerts
          </button>
        </div>
        {pushStatus && <p className="mt-2 text-xs text-muted">{pushStatus}</p>}
      </section>

      {/* Data Portability */}
      <section className="glass mt-6 rounded-2xl p-5">
        <h2 className="font-display font-semibold">Your data &amp; backups</h2>
        <p className="mt-1 text-sm text-muted">
          Export a JSON backup (includes saved vitals when signed in), restore a backup, or clear local browser cache.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={exportData}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-4 py-2 text-sm font-medium hover:border-primary/50"
          >
            <Download className="h-4 w-4 text-primary" /> Export backup
          </button>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-4 py-2 text-sm font-medium hover:border-primary/50">
            <Upload className="h-4 w-4 text-primary" /> Import backup
            <input type="file" accept="application/json" onChange={importData} className="hidden" />
          </label>
          <button
            type="button"
            onClick={clearLocalOnly}
            className="rounded-lg border border-border px-4 py-2 text-sm text-muted hover:text-text"
          >
            Clear browser cache
          </button>
        </div>
        {msg && (
          <p className={`mt-3 flex items-center gap-1.5 text-sm ${msg.tone === "success" ? "text-success" : "text-warning"}`}>
            {msg.tone === "success" ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
            {msg.text}
          </p>
        )}
      </section>

      {status === "authed" && (
        <>
          <section className="glass mt-6 rounded-2xl p-5">
            <h2 className="font-display font-semibold">
              {user?.hasPassword ? "Change password" : "Set an account password"}
            </h2>
            <p className="mt-1 text-xs text-muted">
              Updating your password revokes older active tokens across devices.
            </p>
            <form onSubmit={handlePasswordChange} className="mt-4 space-y-3">
              {user?.hasPassword && (
                <input
                  type="password"
                  required
                  placeholder="Current password"
                  value={pwForm.currentPassword}
                  onChange={(e) => setPwForm((f) => ({ ...f, currentPassword: e.target.value }))}
                  className={inp}
                  autoComplete="current-password"
                />
              )}
              <input
                type="password"
                required
                minLength={8}
                placeholder="New password (min 8 characters)"
                value={pwForm.newPassword}
                onChange={(e) => setPwForm((f) => ({ ...f, newPassword: e.target.value }))}
                className={inp}
                autoComplete="new-password"
              />
              {pwMsg && (
                <p className={`text-sm ${pwMsg.tone === "success" ? "text-success" : "text-emergency"}`}>
                  {pwMsg.text}
                </p>
              )}
              <button
                type="submit"
                disabled={pwBusy}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {pwBusy ? "Updating…" : "Update password"}
              </button>
            </form>
          </section>

          <section className="glass mt-6 rounded-2xl border border-emergency/30 p-5">
            <h2 className="font-display font-semibold text-emergency">Danger zone — Delete account</h2>
            <p className="mt-1 text-xs text-muted">
              Permanently deletes your HealthORE account, profile, documents, vitals, Care Circle links, donor listing, and push subscriptions.
            </p>
            <form onSubmit={handleDeleteAccount} className="mt-4 space-y-3">
              {user?.hasPassword && (
                <input
                  type="password"
                  required
                  placeholder="Confirm your password"
                  value={delForm.password}
                  onChange={(e) => setDelForm((f) => ({ ...f, password: e.target.value }))}
                  className={inp}
                />
              )}
              <input
                required
                placeholder='Type "DELETE" to confirm'
                value={delForm.confirmText}
                onChange={(e) => setDelForm((f) => ({ ...f, confirmText: e.target.value }))}
                className={inp}
              />
              {delErr && <p className="text-sm text-emergency">{delErr}</p>}
              <button
                type="submit"
                disabled={delBusy || delForm.confirmText !== "DELETE"}
                className="rounded-lg bg-emergency px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
              >
                {delBusy ? "Deleting…" : "Permanently delete account"}
              </button>
            </form>
          </section>
        </>
      )}
    </div>
  );
}

function UsageTile({ label, value }) {
  return (
    <div className="rounded-xl border border-border bg-base p-3">
      <p className="text-[11px] text-muted">{label}</p>
      <p className="mt-1 font-display text-lg font-bold tabular-nums text-text">{value}</p>
    </div>
  );
}

const inp = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary/60";
