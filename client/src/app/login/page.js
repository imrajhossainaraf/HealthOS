"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ChevronRight, PhoneCall } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { authApi } from "@/lib/api";
import { normalizePhone } from "@/lib/phone";
import ThemeToggle from "@/components/ThemeToggle";
import {
  BrandWordmark,
  FormField,
  SpecularTopLine,
} from "@/components/ui/WorkspacePrimitives";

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
    <Suspense
      fallback={
        <div className="mx-auto flex min-h-dvh max-w-md items-center justify-center px-4">
          <div className="app-panel-elevated h-96 w-full animate-pulse" />
        </div>
      }
    >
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
        const res = await register(
          form.email.trim(),
          form.password,
          form.name.trim(),
          form.phone.trim()
        );
        setOtp({
          email: res.email || form.email.trim().toLowerCase(),
          code: "",
          devCode: res.devCode || null,
        });
        setStep("otp");
        setInfo("We sent a 6-digit code to your email.");
      }
    } catch (err) {
      if (err?.data?.needsVerification) {
        setOtp({
          email: err.data.email || form.email.trim().toLowerCase(),
          code: "",
          devCode: err.data.devCode || null,
        });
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
      setReset((cur) => ({
        ...cur,
        email,
        code: "",
        newPassword: "",
        devCode: r.devCode || null,
      }));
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
    <div className="relative mx-auto flex min-h-dvh max-w-md flex-col justify-center px-3.5 py-8 sm:px-4 sm:py-12">
      {/* Flagship Top Header */}
      <div className="mb-5 flex items-center justify-between gap-2 sm:mb-6 sm:gap-3">
        <div className="app-navbar inline-flex items-center rounded-full px-3 py-1.5 sm:px-4 sm:py-2">
          <BrandWordmark href="/" size="sm" />
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <ThemeToggle className="h-8.5! w-8.5!" />
          <Link href="/" className="app-btn-secondary px-3 py-1.5 text-[12px] sm:px-3.5">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Home</span>
          </Link>
        </div>
      </div>

      <div className="app-panel-elevated relative overflow-hidden rounded-[22px] p-5 sm:rounded-[24px] sm:p-7">
        <SpecularTopLine />

        {step === "otp" ? (
          <>
            <h1 className="font-landing-headline text-[24px] font-semibold tracking-[-0.03em] text-slate-950 dark:text-white">
              Verify your email
            </h1>
            <p className="mt-1 text-[13.5px] text-slate-600 dark:text-slate-400">
              Enter the 6-digit code we sent to{" "}
              <span className="font-medium text-slate-950 dark:text-white">{otp.email}</span>.
            </p>

            {otp.devCode && (
              <p className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/[0.08] p-3 text-[13px] text-amber-800 dark:text-amber-300">
                Dev mode (no email server): code is{" "}
                <span className="app-mono font-bold tracking-widest">{otp.devCode}</span>
              </p>
            )}

            <form onSubmit={submitOtp} className="mt-5 space-y-3.5">
              <input
                inputMode="numeric"
                maxLength={6}
                required
                className="app-input app-mono py-3 text-center text-[24px] font-semibold tracking-[0.45em]"
                value={otp.code}
                onChange={(e) =>
                  setOtp((o) => ({ ...o, code: e.target.value.replace(/\D/g, "") }))
                }
                placeholder="••••••"
                autoFocus
              />
              {error && <Alert tone="emergency">{error}</Alert>}
              {info && <Alert tone="success">{info}</Alert>}
              <button
                type="submit"
                disabled={busy || otp.code.length !== 6}
                className="app-btn-primary w-full px-5 py-2.5 text-[13.5px]"
              >
                <span>{busy ? "Verifying…" : "Verify & continue"}</span>
                {!busy && <ChevronRight className="h-4 w-4" />}
              </button>
            </form>

            <div className="mt-4 flex items-center justify-between text-[13px] text-slate-500 dark:text-slate-400">
              <button
                type="button"
                onClick={resend}
                className="cursor-pointer font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                Resend code
              </button>
              <button
                type="button"
                onClick={() => {
                  setStep("form");
                  setError(null);
                  setInfo(null);
                }}
                className="inline-flex cursor-pointer items-center gap-1 hover:text-slate-950 dark:hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>
            </div>
          </>
        ) : step === "forgot" ? (
          <>
            <h1 className="font-landing-headline text-[24px] font-semibold tracking-[-0.03em] text-slate-950 dark:text-white">
              Reset password
            </h1>
            <p className="mt-1 text-[13.5px] text-slate-600 dark:text-slate-400">
              Enter your account email and we&apos;ll send a 6-digit reset code.
            </p>
            <form onSubmit={submitForgot} className="mt-5 space-y-3.5">
              <FormField label="Email">
                <input
                  type="email"
                  required
                  className="app-input"
                  value={reset.email}
                  onChange={(e) => setReset((r) => ({ ...r, email: e.target.value }))}
                  placeholder="you@example.com"
                />
              </FormField>
              {error && <Alert tone="emergency">{error}</Alert>}
              <button
                type="submit"
                disabled={busy}
                className="app-btn-primary w-full px-5 py-2.5 text-[13.5px]"
              >
                {busy ? "Sending…" : "Send reset code"}
              </button>
            </form>
            <button
              type="button"
              onClick={() => {
                setStep("form");
                setError(null);
                setInfo(null);
              }}
              className="mt-4 inline-flex cursor-pointer items-center gap-1 text-[13px] text-slate-500 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to sign in</span>
            </button>
          </>
        ) : step === "reset" ? (
          <>
            <h1 className="font-landing-headline text-[24px] font-semibold tracking-[-0.03em] text-slate-950 dark:text-white">
              Choose new password
            </h1>
            <p className="mt-1 text-[13.5px] text-slate-600 dark:text-slate-400">
              Enter the 6-digit code sent to{" "}
              <span className="font-medium text-slate-950 dark:text-white">{reset.email}</span>.
            </p>
            {reset.devCode && (
              <p className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/[0.08] p-3 text-[13px] text-amber-800 dark:text-amber-300">
                Dev mode (no email server): reset code is{" "}
                <span className="app-mono font-bold tracking-widest">{reset.devCode}</span>
              </p>
            )}
            <form onSubmit={submitReset} className="mt-5 space-y-3.5">
              <FormField label="6-digit code">
                <input
                  inputMode="numeric"
                  maxLength={6}
                  required
                  className="app-input app-mono py-2.5 text-center text-[20px] font-semibold tracking-[0.4em]"
                  value={reset.code}
                  onChange={(e) =>
                    setReset((r) => ({ ...r, code: e.target.value.replace(/\D/g, "") }))
                  }
                  placeholder="••••••"
                />
              </FormField>
              <FormField label="New password">
                <input
                  type="password"
                  required
                  minLength={8}
                  className="app-input"
                  value={reset.newPassword}
                  onChange={(e) => setReset((r) => ({ ...r, newPassword: e.target.value }))}
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                />
              </FormField>
              {error && <Alert tone="emergency">{error}</Alert>}
              {info && <Alert tone="success">{info}</Alert>}
              <button
                type="submit"
                disabled={busy || reset.code.length !== 6}
                className="app-btn-primary w-full px-5 py-2.5 text-[13.5px]"
              >
                {busy ? "Resetting…" : "Update password"}
              </button>
            </form>
            <button
              type="button"
              onClick={() => {
                setStep("form");
                setError(null);
                setInfo(null);
              }}
              className="mt-4 inline-flex cursor-pointer items-center gap-1 text-[13px] text-slate-500 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to sign in</span>
            </button>
          </>
        ) : (
          <>
            {/* Mode Switcher */}
            <div className="mb-5 flex justify-center">
              <div role="tablist" aria-label="Account mode" className="app-pill-tabs w-full">
                <button
                  role="tab"
                  type="button"
                  aria-selected={mode === "login"}
                  data-active={mode === "login"}
                  onClick={() => {
                    setMode("login");
                    setError(null);
                    setInfo(null);
                  }}
                  className="app-pill-tab flex-1 justify-center"
                >
                  Sign in
                </button>
                <button
                  role="tab"
                  type="button"
                  aria-selected={mode === "register"}
                  data-active={mode === "register"}
                  onClick={() => {
                    setMode("register");
                    setError(null);
                    setInfo(null);
                  }}
                  className="app-pill-tab flex-1 justify-center"
                >
                  Create account
                </button>
              </div>
            </div>

            <h1 className="font-landing-headline text-[24px] font-semibold tracking-[-0.03em] text-slate-950 dark:text-white">
              {mode === "login" ? "Welcome back" : "Create your free account"}
            </h1>
            <p className="mt-1 text-[13.5px] text-slate-600 dark:text-slate-400">
              {mode === "login"
                ? "Sign in to access your family care workspace."
                : "Your health card, family circle, and emergency settings sync securely."}
            </p>

            {status === "authed" && (
              <p className="mt-4 rounded-xl border border-emerald-600/30 bg-emerald-600/[0.08] p-3 text-[13px] text-emerald-800 dark:text-emerald-300">
                You&apos;re signed in.{" "}
                <Link href={nextPath} className="font-semibold underline">
                  Continue to workspace
                </Link>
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
                  className="app-btn-secondary mt-5 w-full px-4 py-2.5 text-[13.5px]"
                >
                  <GoogleIcon />
                  <span>Continue with Google</span>
                </a>
                <div className="my-4 flex items-center gap-3 text-[11.5px] text-slate-400">
                  <span className="h-px flex-1 bg-slate-200 dark:bg-[#263147]" />
                  <span>or</span>
                  <span className="h-px flex-1 bg-slate-200 dark:bg-[#263147]" />
                </div>
              </>
            )}

            <form onSubmit={submit} className={`${googleEnabled ? "" : "mt-5"} space-y-3.5`}>
              {mode === "register" && (
                <FormField label="Full name">
                  <input
                    className="app-input"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Jane Doe"
                    autoComplete="name"
                  />
                </FormField>
              )}
              <FormField label="Email">
                <input
                  type="email"
                  required
                  className="app-input"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="you@example.com"
                  autoComplete="email"
                />
              </FormField>
              {mode === "register" && (
                <FormField label="Phone" hint="Optional">
                  <input
                    type="tel"
                    inputMode="tel"
                    className="app-input app-mono"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    onBlur={() =>
                      form.phone &&
                      setForm((f) => ({ ...f, phone: normalizePhone(f.phone) || f.phone }))
                    }
                    placeholder="+880 1XXX-XXXXXX or +1..."
                    autoComplete="tel"
                  />
                </FormField>
              )}
              <FormField label="Password">
                <input
                  type="password"
                  required
                  minLength={mode === "register" ? 8 : undefined}
                  className="app-input"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="••••••••"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                />
              </FormField>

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
                    className="cursor-pointer text-[12px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              {error && <Alert tone="emergency">{error}</Alert>}
              {info && <Alert tone="success">{info}</Alert>}

              <button
                type="submit"
                disabled={busy}
                className="app-btn-primary mt-1 w-full px-5 py-2.5 text-[13.5px]"
              >
                <span>
                  {busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}
                </span>
                {!busy && <ChevronRight className="h-4 w-4" />}
              </button>
            </form>
          </>
        )}
      </div>

      <p className="mt-5 text-center text-[12.5px] text-slate-500 dark:text-slate-400">
        <Link
          href="/emergency"
          className="inline-flex items-center gap-1.5 font-medium text-rose-700 hover:underline dark:text-rose-400"
        >
          <PhoneCall className="h-3.5 w-3.5" />
          <span>Need urgent help? Open Emergency &amp; 999</span>
        </Link>
      </p>
    </div>
  );
}

function Alert({ tone, children }) {
  const cls =
    tone === "success"
      ? "border-blue-500/25 bg-blue-500/[0.08] text-blue-700 dark:border-blue-400/25 dark:bg-blue-500/[0.12] dark:text-blue-300"
      : "border-rose-500/25 bg-rose-500/[0.08] text-rose-600 dark:border-rose-400/25 dark:bg-rose-500/[0.12] dark:text-rose-300";
  return <p className={`rounded-xl border px-3.5 py-2.5 text-[13px] font-medium ${cls}`}>{children}</p>;
}

function GoogleIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.3 9.14 5.38 12 5.38Z"
      />
    </svg>
  );
}
