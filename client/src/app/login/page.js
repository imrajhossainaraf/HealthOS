"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { HeartPulse, ArrowLeft, PhoneCall } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { authApi } from "@/lib/api";
import { normalizePhone } from "@/lib/phone";
import ThemeToggle from "@/components/ThemeToggle";

function safeNextPath(raw) {
  if (typeof raw !== "string") return "/dashboard";
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/login")) {
    return "/dashboard";
  }
  return raw;
}

const POST_LOGIN_NEXT_KEY = "healthos:postLoginNext";

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-md px-4 py-16 text-muted">Loading…</div>}>
      <LoginInner />
    </Suspense>
  );
}

function LoginInner() {
  const router = useRouter();
  const params = useSearchParams();
  const nextPath = safeNextPath(params.get("next"));
  const {
    login,
    register,
    verifyOtp,
    resendOtp,
    exchangeOAuthCode,
    forgotPassword,
    resetPassword,
    status,
  } = useAuth();

  const [mode, setMode] = useState("login"); // login | register
  const [step, setStep] = useState("form"); // form | otp | forgot | reset
  const [form, setForm] = useState({ email: "", password: "", name: "", phone: "" });
  const [otp, setOtp] = useState({ email: "", code: "", devCode: null });
  const [reset, setReset] = useState({ email: "", code: "", newPassword: "", devCode: null });
  const [error, setError] = useState(null);
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);

  useEffect(() => {
    authApi.googleStatus().then((r) => setGoogleEnabled(!!r.enabled)).catch(() => {});
  }, []);

  useEffect(() => {
    const code = params.get("code");
    const oauthError = params.get("oauth_error");
    if (!code && !oauthError) return;
    window.history.replaceState(null, "", "/login");
    queueMicrotask(() => {
      if (oauthError) setError(oauthError);
      if (code) {
        setBusy(true);
        let oauthNext = "/dashboard";
        try {
          oauthNext = safeNextPath(window.sessionStorage.getItem(POST_LOGIN_NEXT_KEY));
          window.sessionStorage.removeItem(POST_LOGIN_NEXT_KEY);
        } catch {
          // Ignore storage access errors.
        }
        exchangeOAuthCode(code)
          .then(() => router.replace(oauthNext))
          .catch(() => setError("Google sign-in failed — please try again"))
          .finally(() => setBusy(false));
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      if (mode === "login") {
        await login(form.email.trim(), form.password);
        router.push(nextPath);
      } else {
        if (form.password.length < 8) throw new Error("Password must be at least 8 characters");
        const res = await register(form.email.trim(), form.password, form.name.trim(), form.phone.trim());
        setOtp({ email: res.email || form.email.trim().toLowerCase(), code: "", devCode: res.devCode || null });
        setStep("otp");
        setInfo("We sent a 6-digit code to your email.");
      }
    } catch (err) {
      if (err?.data?.needsVerification) {
        setOtp({ email: err.data.email || form.email.trim().toLowerCase(), code: "", devCode: err.data.devCode || null });
        setStep("otp");
        setInfo("Please verify your email. We just sent you a code.");
      } else {
        setError(err?.message || "Something went wrong");
      }
    } finally {
      setBusy(false);
    }
  };

  const submitOtp = async (e) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await verifyOtp(otp.email, otp.code.trim());
      router.push(nextPath);
    } catch (err) {
      setError(err?.message || "Verification failed");
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setError(null);
    setInfo(null);
    try {
      const r = await resendOtp(otp.email);
      setOtp((o) => ({ ...o, devCode: r.devCode || null }));
      setInfo("A new code is on its way.");
    } catch {
      setInfo("If your email is registered, a new code has been sent.");
    }
  };

  const submitForgot = async (e) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const email = reset.email.trim().toLowerCase();
      const r = await forgotPassword(email);
      setReset((cur) => ({ ...cur, email, code: "", newPassword: "", devCode: r.devCode || null }));
      setStep("reset");
      setInfo("If an account exists for that email, a 6-digit reset code was sent.");
    } catch (err) {
      setError(err?.message || "Could not request password reset");
    } finally {
      setBusy(false);
    }
  };

  const submitReset = async (e) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      if (reset.newPassword.length < 8) throw new Error("Password must be at least 8 characters");
      await resetPassword(reset.email, reset.code.trim(), reset.newPassword);
      setStep("form");
      setMode("login");
      setForm((f) => ({ ...f, email: reset.email, password: "" }));
      setInfo("Password updated. Sign in with your new password.");
    } catch (err) {
      setError(err?.message || "Password reset failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12">
      <div className="mb-6 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2 font-display text-lg font-bold">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary/10 text-primary">
            <HeartPulse className="h-4 w-4" strokeWidth={2.2} />
          </span>
          <span>
            Health<span className="text-primary">OS</span>
          </span>
        </Link>
        <div className="flex items-center gap-3">
          <ThemeToggle className="h-9! w-9!" />
          <Link href="/" className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-text">
            <ArrowLeft className="h-3.5 w-3.5" /> Home
          </Link>
        </div>
      </div>

      <div className="glass rounded-2xl p-6 sm:p-7">
        {step === "otp" ? (
          <>
            <h1 className="font-display text-2xl font-bold">Verify your email</h1>
            <p className="mt-1 text-sm text-muted">
              Enter the 6-digit code we sent to <span className="font-medium text-text">{otp.email}</span>.
            </p>

            {otp.devCode && (
              <p className="mt-3 rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm text-warning">
                Dev mode (no email server): your code is <span className="font-bold tracking-widest tabular-nums">{otp.devCode}</span>
              </p>
            )}

            <form onSubmit={submitOtp} className="mt-5 space-y-3">
              <input
                inputMode="numeric"
                maxLength={6}
                required
                className={`${inp} text-center text-2xl font-bold tracking-[0.5em] tabular-nums`}
                value={otp.code}
                onChange={(e) => setOtp((o) => ({ ...o, code: e.target.value.replace(/\D/g, "") }))}
                placeholder="••••••"
                autoFocus
              />
              {error && <Alert tone="emergency">{error}</Alert>}
              {info && <Alert tone="success">{info}</Alert>}
              <button type="submit" disabled={busy || otp.code.length !== 6} className="w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
                {busy ? "Verifying…" : "Verify & continue"}
              </button>
            </form>

            <div className="mt-4 flex items-center justify-between text-sm text-muted">
              <button type="button" onClick={resend} className="font-medium text-primary hover:underline">Resend code</button>
              <button type="button" onClick={() => { setStep("form"); setError(null); setInfo(null); }} className="hover:text-text">← Back</button>
            </div>
          </>
        ) : step === "forgot" ? (
          <>
            <h1 className="font-display text-2xl font-bold">Reset password</h1>
            <p className="mt-1 text-sm text-muted">Enter your account email and we’ll send a 6-digit reset code.</p>
            <form onSubmit={submitForgot} className="mt-5 space-y-3">
              <Field label="Email">
                <input
                  type="email"
                  required
                  className={inp}
                  value={reset.email}
                  onChange={(e) => setReset((r) => ({ ...r, email: e.target.value }))}
                  placeholder="you@example.com"
                />
              </Field>
              {error && <Alert tone="emergency">{error}</Alert>}
              <button type="submit" disabled={busy} className="w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
                {busy ? "Sending…" : "Send reset code"}
              </button>
            </form>
            <button type="button" onClick={() => { setStep("form"); setError(null); setInfo(null); }} className="mt-4 text-sm text-muted hover:text-text">
              ← Back to sign in
            </button>
          </>
        ) : step === "reset" ? (
          <>
            <h1 className="font-display text-2xl font-bold">Choose new password</h1>
            <p className="mt-1 text-sm text-muted">
              Enter the 6-digit code sent to <span className="font-medium text-text">{reset.email}</span>.
            </p>
            {reset.devCode && (
              <p className="mt-3 rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm text-warning">
                Dev mode (no email server): your reset code is <span className="font-bold tracking-widest tabular-nums">{reset.devCode}</span>
              </p>
            )}
            <form onSubmit={submitReset} className="mt-5 space-y-3">
              <Field label="6-digit code">
                <input
                  inputMode="numeric"
                  maxLength={6}
                  required
                  className={`${inp} text-center text-xl font-bold tracking-[0.4em] tabular-nums`}
                  value={reset.code}
                  onChange={(e) => setReset((r) => ({ ...r, code: e.target.value.replace(/\D/g, "") }))}
                  placeholder="••••••"
                />
              </Field>
              <Field label="New password">
                <input
                  type="password"
                  required
                  minLength={8}
                  className={inp}
                  value={reset.newPassword}
                  onChange={(e) => setReset((r) => ({ ...r, newPassword: e.target.value }))}
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                />
              </Field>
              {error && <Alert tone="emergency">{error}</Alert>}
              {info && <Alert tone="success">{info}</Alert>}
              <button type="submit" disabled={busy || reset.code.length !== 6} className="w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
                {busy ? "Resetting…" : "Update password"}
              </button>
            </form>
            <button type="button" onClick={() => { setStep("form"); setError(null); setInfo(null); }} className="mt-4 text-sm text-muted hover:text-text">
              ← Back to sign in
            </button>
          </>
        ) : (
          <>
            <h1 className="font-display text-2xl font-bold">
              {mode === "login" ? "Welcome back" : "Create your free account"}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {mode === "login"
                ? "Sign in to access your family care workspace."
                : "Your health card, family circle, and emergency settings sync securely."}
            </p>

            {status === "authed" && (
              <p className="mt-3 rounded-xl border border-success/40 bg-success/10 p-3 text-sm text-success">
                You’re signed in. <Link href={nextPath} className="underline font-medium">Continue →</Link>
              </p>
            )}

            {googleEnabled && (
              <>
                <a
                  href={authApi.googleUrl()}
                  onClick={() => {
                    try {
                      if (nextPath !== "/dashboard") {
                        window.sessionStorage.setItem(POST_LOGIN_NEXT_KEY, nextPath);
                      } else {
                        window.sessionStorage.removeItem(POST_LOGIN_NEXT_KEY);
                      }
                    } catch {
                      // Ignore storage failures.
                    }
                  }}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold transition hover:border-slate-300"
                >
                  <GoogleIcon /> Continue with Google
                </a>
                <div className="my-4 flex items-center gap-3 text-xs text-muted">
                  <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
                </div>
              </>
            )}

            <form onSubmit={submit} className={`${googleEnabled ? "" : "mt-5"} space-y-3`}>
              {mode === "register" && (
                <Field label="Name">
                  <input className={inp} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Jane Doe" autoComplete="name" />
                </Field>
              )}
              <Field label="Email">
                <input type="email" required className={inp} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" autoComplete="email" />
              </Field>
              {mode === "register" && (
                <Field label="Phone">
                  <input
                    type="tel"
                    inputMode="tel"
                    className={inp}
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    onBlur={() => form.phone && setForm((f) => ({ ...f, phone: normalizePhone(f.phone) || f.phone }))}
                    placeholder="+880 1XXX-XXXXXX or +1..."
                    autoComplete="tel"
                  />
                </Field>
              )}
              <Field label="Password">
                <input type="password" required minLength={mode === "register" ? 8 : undefined} className={inp} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="••••••••" autoComplete={mode === "login" ? "current-password" : "new-password"} />
              </Field>

              {mode === "login" && (
                <div className="text-right">
                  <button
                    type="button"
                    onClick={() => {
                      setReset((r) => ({ ...r, email: form.email }));
                      setError(null);
                      setInfo(null);
                      setStep("forgot");
                    }}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              {error && <Alert tone="emergency">{error}</Alert>}
              {info && <Alert tone="success">{info}</Alert>}

              <button type="submit" disabled={busy} className="w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-primary-hover disabled:opacity-50">
                {busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}
              </button>
            </form>

            <p className="mt-4 text-center text-sm text-muted">
              {mode === "login" ? "No account yet?" : "Already have an account?"}{" "}
              <button
                type="button"
                onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(null); setInfo(null); }}
                className="font-semibold text-primary hover:underline"
              >
                {mode === "login" ? "Create one" : "Sign in"}
              </button>
            </p>
          </>
        )}
      </div>

      <p className="mt-5 text-center text-xs text-muted">
        <Link href="/emergency" className="inline-flex items-center gap-1 font-medium text-emergency hover:underline">
          <PhoneCall className="h-3.5 w-3.5" /> Need urgent help? Open Emergency &amp; 999
        </Link>
      </p>
    </div>
  );
}

const inp = "w-full rounded-xl border border-border bg-base px-3 py-2 text-sm outline-none focus:border-primary/60 focus:bg-surface";

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</span>
      {children}
    </label>
  );
}

function Alert({ tone, children }) {
  const cls = tone === "success"
    ? "border-success/40 bg-success/10 text-success"
    : "border-emergency/40 bg-emergency/10 text-emergency";
  return <p className={`rounded-xl border p-3 text-sm ${cls}`}>{children}</p>;
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z" />
      <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84Z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.3 9.14 5.38 12 5.38Z" />
    </svg>
  );
}
