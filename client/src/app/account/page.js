"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCircle2,
  Cloud,
  Database,
  Download,
  Droplet,
  Globe,
  KeyRound,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  UsersRound,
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
import {
  MetricTile,
  PageHeader,
  PanelHeader,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";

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
    if (!confirm("Clear HealthORE cache on this browser? Your cloud account data stays safe.")) {
      return;
    }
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
  const initials =
    (user?.name || user?.email || "H")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || "")
      .join("") || "H";

  return (
    <div className="mx-auto max-w-[820px] px-4 py-7 sm:px-6">
      <PageHeader
        title="Account & Security"
        description="Manage your HealthORE identity, bilingual preferences, encrypted backups, and security controls."
      />

      {/* Identity */}
      <section className="app-panel mt-6 p-5">
        {status === "authed" ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-violet-600 font-landing-headline text-[16px] font-semibold text-white">
                {initials}
              </span>
              <div>
                <p className="font-landing-headline text-[16.5px] font-semibold text-zinc-950 dark:text-white">
                  {user?.name || "HealthORE Member"}
                </p>
                <p className="app-mono text-[12px] text-zinc-500 dark:text-zinc-400">
                  {user?.email}
                </p>
                <div className="mt-2">
                  <StatusBadge tone="blue" dot>
                    <Cloud className="h-3 w-3" /> Syncing to your account
                  </StatusBadge>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              className="app-btn-secondary px-4 py-2 text-[12.5px]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13.5px] text-slate-600 dark:text-slate-400">
              You are currently not signed in.
            </p>
            <Link href="/login" className="app-btn-primary px-4 py-2 text-[12.5px]">
              Sign in / Register
            </Link>
          </div>
        )}
      </section>

      {/* Plan & Usage */}
      {status === "authed" && ent && (
        <section className="app-panel mt-5 overflow-hidden p-5">
          <PanelHeader
            icon={Sparkles}
            iconTone="teal"
            band="teal"
            title="Plan & Usage"
            subtitle="All core family, clinical, and emergency tools are unlocked free during early access."
            action={
              <StatusBadge tone="emerald">
                <ShieldCheck className="h-3 w-3" />
                {ent.plan === "free" ? "Free Launch Plan" : ent.plan}
              </StatusBadge>
            }
          />

          <div className="grid gap-3 sm:grid-cols-3">
            <MetricTile
              icon={UsersRound}
              tone="indigo"
              label="Care Circle Seats"
              value={`${usage?.careCircleMembers ?? 0}/${ent.careCircleMaxMembers}`}
            />
            <MetricTile
              icon={Activity}
              tone="blue"
              label="Vitals Logged"
              value={String(usage?.vitalsCount ?? 0)}
            />
            <MetricTile
              icon={Droplet}
              tone="rose"
              label="Open Blood Requests"
              value={String(usage?.activeBloodRequests ?? 0)}
            />
          </div>

          <p className="app-mono mt-3 text-[11.5px] text-slate-500 dark:text-slate-400">
            Included limits: up to {ent.aiMonthlyQuota} AI requests/mo · {ent.summaryTtlHours}h
            Doctor Summary links.
          </p>
        </section>
      )}

      {/* App Preferences */}
      <section className="app-panel mt-5 p-6">
        <PanelHeader icon={Globe} iconTone="blue" title="App Preferences" />

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.07] pb-4 dark:border-white/[0.08]">
          <div className="flex items-center gap-2.5 text-[13.5px] text-zinc-800 dark:text-zinc-200">
            <Globe className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <span>Interface language</span>
          </div>
          <div role="tablist" aria-label="Language" className="app-pill-tabs">
            <button
              role="tab"
              type="button"
              aria-selected={lang === "en"}
              data-active={lang === "en"}
              onClick={() => setLang("en")}
              className="app-pill-tab py-1 text-[12px]"
            >
              English
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={lang === "bn"}
              data-active={lang === "bn"}
              onClick={() => setLang("bn")}
              className="app-pill-tab py-1 text-[12px]"
            >
              বাংলা
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-[13.5px] text-zinc-800 dark:text-zinc-200">
            <Bell className="h-4 w-4 text-violet-600 dark:text-violet-400" />
            <span>Background SOS &amp; Care Circle push alerts</span>
          </div>
          <button
            type="button"
            onClick={enablePush}
            className="app-btn-secondary px-4 py-1.5 text-[12px]"
          >
            Enable Push Alerts
          </button>
        </div>
        {pushStatus && (
          <p className="mt-2.5 text-[12px] text-zinc-500 dark:text-zinc-400">{pushStatus}</p>
        )}
      </section>

      {/* Data Portability */}
      <section className="app-panel mt-5 p-6">
        <PanelHeader
          icon={Database}
          iconTone="purple"
          title="Your Data & Backups"
          subtitle="Export a JSON backup (includes saved vitals when signed in), restore a backup, or clear browser cache."
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={exportData}
            className="app-btn-secondary px-4 py-2 text-[12.5px]"
          >
            <Download className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <span>Export backup</span>
          </button>
          <label className="app-btn-secondary cursor-pointer px-4 py-2 text-[12.5px]">
            <Upload className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
            <span>Import backup</span>
            <input type="file" accept="application/json" onChange={importData} className="hidden" />
          </label>
          <button
            type="button"
            onClick={clearLocalOnly}
            className="app-btn-secondary px-4 py-2 text-[12.5px] text-zinc-600 dark:text-zinc-400"
          >
            Clear browser cache
          </button>
        </div>
        {msg && (
          <p
            className={`mt-3 flex items-center gap-1.5 text-[13px] font-medium ${
              msg.tone === "success"
                ? "text-emerald-700 dark:text-emerald-400"
                : "text-amber-700 dark:text-amber-300"
            }`}
          >
            {msg.tone === "success" ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <AlertTriangle className="h-4 w-4" />
            )}
            <span>{msg.text}</span>
          </p>
        )}
      </section>

      {status === "authed" && (
        <>
          <section className="app-panel mt-5 overflow-hidden p-5">
            <PanelHeader
              icon={KeyRound}
              iconTone="slate"
              band="slate"
              title={user?.hasPassword ? "Change Password" : "Set an Account Password"}
              subtitle="Updating your password revokes older active tokens across devices."
            />
            <form onSubmit={handlePasswordChange} className="space-y-3">
              {user?.hasPassword && (
                <input
                  type="password"
                  required
                  placeholder="Current password"
                  value={pwForm.currentPassword}
                  onChange={(e) => setPwForm((f) => ({ ...f, currentPassword: e.target.value }))}
                  className="app-input"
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
                className="app-input"
                autoComplete="new-password"
              />
              {pwMsg && (
                <p
                  className={`text-[13px] font-medium ${
                    pwMsg.tone === "success"
                      ? "text-emerald-700 dark:text-emerald-400"
                      : "text-rose-700 dark:text-rose-400"
                  }`}
                >
                  {pwMsg.text}
                </p>
              )}
              <button
                type="submit"
                disabled={pwBusy}
                className="app-btn-primary px-5 py-2.5 text-[13px]"
              >
                {pwBusy ? "Updating…" : "Update password"}
              </button>
            </form>
          </section>

          <section className="app-panel mt-5 border-rose-500/25 p-6 dark:border-rose-400/25">
            <PanelHeader
              icon={ShieldAlert}
              iconTone="rose"
              title="Danger Zone — Delete Account"
              subtitle="Permanently deletes your HealthORE account, profile, documents, vitals, Care Circle links, donor listing, and push subscriptions."
            />
            <form onSubmit={handleDeleteAccount} className="space-y-3">
              {user?.hasPassword && (
                <input
                  type="password"
                  required
                  placeholder="Confirm your password"
                  value={delForm.password}
                  onChange={(e) => setDelForm((f) => ({ ...f, password: e.target.value }))}
                  className="app-input"
                />
              )}
              <input
                required
                placeholder='Type "DELETE" to confirm'
                value={delForm.confirmText}
                onChange={(e) => setDelForm((f) => ({ ...f, confirmText: e.target.value }))}
                className="app-input app-mono"
              />
              {delErr && (
                <p className="text-[13px] font-medium text-rose-700 dark:text-rose-400">
                  {delErr}
                </p>
              )}
              <button
                type="submit"
                disabled={delBusy || delForm.confirmText !== "DELETE"}
                className="app-btn-danger px-5 py-2.5 text-[13px]"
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
