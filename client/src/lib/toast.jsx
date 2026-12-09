"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { Bell, CheckCircle2, Siren, X } from "lucide-react";

const ToastContext = createContext(null);

let counter = 0;
const nextId = () => `t${Date.now().toString(36)}${(counter++).toString(36)}`;

/**
 * App-wide toast notifications. Mount <ToastProvider> once (in the root layout);
 * anywhere below it call `const { push } = useToast()` to raise a toast.
 *
 * push({ variant, title, body, href, actionLabel, duration })
 *  - variant: "emergency" | "success" | "info" (default "info")
 *  - duration: ms before auto-dismiss (default 7000; emergency 12000). 0 = sticky.
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const push = useCallback((toast) => {
    const id = nextId();
    const variant = toast.variant || "info";
    const duration =
      toast.duration ?? (variant === "emergency" ? 12000 : 7000);
    setToasts((list) => [{ id, variant, duration, ...toast }, ...list].slice(0, 4));
    return id;
  }, []);

  const value = useMemo(() => ({ push, dismiss }), [push, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <Toaster toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}

function Toaster({ toasts, onDismiss }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-1000 flex flex-col items-center gap-2.5 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:inset-x-auto sm:right-4 sm:items-end">
      {toasts.map((t) => (
        <ToastCard key={t.id} toast={t} onDismiss={onDismiss} />
      ))}
    </div>
  );
}

const STYLES = {
  emergency: {
    border: "border-rose-500/30 dark:border-rose-400/30",
    iconWrap:
      "border-rose-500/20 bg-rose-500/[0.09] text-rose-600 dark:border-rose-400/25 dark:bg-rose-500/[0.14] dark:text-rose-300",
    title: "text-rose-600 dark:text-rose-300",
    Icon: Siren,
    btn: "app-btn-danger px-3 py-1 text-[11.5px]",
  },
  success: {
    border: "border-blue-500/25 dark:border-blue-400/25",
    iconWrap:
      "border-blue-500/20 bg-blue-500/[0.08] text-blue-600 dark:border-blue-400/25 dark:bg-blue-500/[0.14] dark:text-blue-300",
    title: "text-zinc-950 dark:text-white",
    Icon: CheckCircle2,
    btn: "app-btn-primary px-3 py-1 text-[11.5px]",
  },
  info: {
    border: "border-violet-500/25 dark:border-violet-400/25",
    iconWrap:
      "border-violet-500/20 bg-violet-500/[0.08] text-violet-600 dark:border-violet-400/25 dark:bg-violet-500/[0.14] dark:text-violet-300",
    title: "text-zinc-950 dark:text-white",
    Icon: Bell,
    btn: "app-btn-accent px-3 py-1 text-[11.5px]",
  },
};

function ToastCard({ toast, onDismiss }) {
  const { id, variant, title, body, href, onAction, actionLabel, duration } = toast;
  const style = STYLES[variant] || STYLES.info;
  const { Icon } = style;
  const timer = useRef(null);

  useEffect(() => {
    if (!duration) return;
    timer.current = setTimeout(() => onDismiss(id), duration);
    return () => clearTimeout(timer.current);
  }, [id, duration, onDismiss]);

  return (
    <div
      role="alert"
      className={`app-panel-elevated pointer-events-auto w-full max-w-sm rounded-2xl p-3.5 animate-fade-up ${style.border}`}
    >
      <div className="flex items-start gap-3">
        <span
          className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl border ${style.iconWrap}`}
        >
          <Icon className="h-4 w-4" strokeWidth={1.9} />
        </span>
        <div className="min-w-0 flex-1">
          {title && (
            <p className={`font-landing-headline text-[13.5px] font-semibold ${style.title}`}>
              {title}
            </p>
          )}
          {body && (
            <p className="mt-0.5 text-[12.5px] leading-snug text-slate-600 dark:text-slate-300">
              {body}
            </p>
          )}
          {(href || onAction || actionLabel) && (
            <div className="mt-2.5 flex items-center gap-2">
              {onAction ? (
                <button
                  type="button"
                  onClick={() => {
                    onDismiss(id);
                    onAction();
                  }}
                  className={style.btn}
                >
                  {actionLabel || "Continue"}
                </button>
              ) : href ? (
                <Link
                  href={href}
                  onClick={() => onDismiss(id)}
                  className={style.btn}
                >
                  {actionLabel || "View"}
                </Link>
              ) : null}
              <button
                type="button"
                onClick={() => onDismiss(id)}
                className="app-btn-secondary px-3 py-1 text-[11.5px]"
              >
                Dismiss
              </button>
            </div>
          )}
        </div>
        {!href && !onAction && !actionLabel && (
          <button
            type="button"
            onClick={() => onDismiss(id)}
            aria-label="Dismiss notification"
            className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-[#243047] dark:hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
