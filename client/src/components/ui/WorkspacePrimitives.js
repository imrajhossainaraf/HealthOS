import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import ThemeToggle from "@/components/ThemeToggle";

/**
 * Restrained Flagship Palette:
 * Pure Black & White architecture + Royal Blue & Violet Purple accents.
 * Crimson (`rose`) is reserved strictly for clinical life-safety / SOS / blood group.
 */
const BADGE_TONES = {
  neutral:
    "border-black/[0.08] bg-black/[0.03] text-zinc-700 dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-zinc-300",
  slate:
    "border-black/[0.08] bg-black/[0.03] text-zinc-700 dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-zinc-300",
  blue:
    "border-blue-500/20 bg-blue-500/[0.08] text-blue-700 dark:border-blue-400/25 dark:bg-blue-500/[0.12] dark:text-blue-300",
  purple:
    "border-violet-500/20 bg-violet-500/[0.08] text-violet-700 dark:border-violet-400/25 dark:bg-violet-500/[0.12] dark:text-violet-300",
  indigo:
    "border-violet-500/20 bg-violet-500/[0.08] text-violet-700 dark:border-violet-400/25 dark:bg-violet-500/[0.12] dark:text-violet-300",
  teal:
    "border-blue-500/20 bg-blue-500/[0.08] text-blue-700 dark:border-blue-400/25 dark:bg-blue-500/[0.12] dark:text-blue-300",
  emerald:
    "border-black/[0.08] bg-black/[0.03] text-zinc-800 dark:border-white/[0.1] dark:bg-white/[0.06] dark:text-zinc-200",
  rose:
    "border-rose-500/25 bg-rose-500/[0.08] text-rose-700 dark:border-rose-400/25 dark:bg-rose-500/[0.13] dark:text-rose-300",
  amber:
    "border-violet-500/22 bg-violet-500/[0.07] text-violet-700 dark:border-violet-400/25 dark:bg-violet-500/[0.12] dark:text-violet-300",
  solidRose:
    "border-rose-600 bg-rose-600 text-white dark:border-rose-500 dark:bg-rose-600 dark:text-white",
};

const DOT_TONES = {
  neutral: "bg-zinc-400 dark:bg-zinc-500",
  slate: "bg-zinc-400 dark:bg-zinc-500",
  blue: "bg-blue-600 dark:bg-blue-400",
  purple: "bg-violet-600 dark:bg-violet-400",
  indigo: "bg-violet-600 dark:bg-violet-400",
  teal: "bg-blue-600 dark:bg-blue-400",
  emerald: "bg-blue-500 dark:bg-blue-400",
  rose: "bg-rose-600 dark:bg-rose-400",
  amber: "bg-violet-600 dark:bg-violet-400",
  solidRose: "bg-white",
};

const ICON_TONES = {
  neutral:
    "border-black/[0.07] bg-black/[0.025] text-zinc-700 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-300",
  slate:
    "border-black/[0.07] bg-black/[0.025] text-zinc-700 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-300",
  blue:
    "border-blue-500/18 bg-blue-500/[0.07] text-blue-600 dark:border-blue-400/20 dark:bg-blue-500/[0.11] dark:text-blue-400",
  purple:
    "border-violet-500/18 bg-violet-500/[0.07] text-violet-600 dark:border-violet-400/20 dark:bg-violet-500/[0.11] dark:text-violet-400",
  indigo:
    "border-violet-500/18 bg-violet-500/[0.07] text-violet-600 dark:border-violet-400/20 dark:bg-violet-500/[0.11] dark:text-violet-400",
  teal:
    "border-blue-500/18 bg-blue-500/[0.07] text-blue-600 dark:border-blue-400/20 dark:bg-blue-500/[0.11] dark:text-blue-400",
  emerald:
    "border-blue-500/18 bg-blue-500/[0.07] text-blue-600 dark:border-blue-400/20 dark:bg-blue-500/[0.11] dark:text-blue-400",
  rose:
    "border-rose-500/20 bg-rose-500/[0.08] text-rose-600 dark:border-rose-400/22 dark:bg-rose-500/[0.12] dark:text-rose-400",
  amber:
    "border-violet-500/18 bg-violet-500/[0.07] text-violet-600 dark:border-violet-400/20 dark:bg-violet-500/[0.11] dark:text-violet-400",
};

const PROGRESS_TONES = {
  blue: "bg-blue-600 dark:bg-blue-500",
  purple: "bg-violet-600 dark:bg-violet-500",
  indigo: "bg-violet-600 dark:bg-violet-500",
  teal: "bg-blue-600 dark:bg-blue-500",
  emerald: "bg-blue-600 dark:bg-blue-500",
  rose: "bg-rose-600 dark:bg-rose-500",
  amber: "bg-violet-600 dark:bg-violet-500",
  neutral: "bg-zinc-900 dark:bg-white",
};

/**
 * Uniform flagship HealthORE brand wordmark.
 */
export function BrandWordmark({ href, size = "md", suffix = null, className = "" }) {
  const logoSize =
    size === "responsive"
      ? "h-5.5 sm:h-6.5"
      : size === "sm"
      ? "h-5.5"
      : size === "lg"
      ? "h-8"
      : "h-6.5";
  const textSize =
    size === "responsive"
      ? "text-[14px] sm:text-[15.5px]"
      : size === "sm"
      ? "text-[14px]"
      : size === "lg"
      ? "text-[17px]"
      : "text-[15.5px]";

  const inner = (
    <span className={`inline-flex shrink-0 items-center gap-1.5 sm:gap-2 ${href ? "" : className}`}>
      <BrandLogo className={`${logoSize} w-auto shrink-0 object-contain`} />
      <span
        className={`font-landing-headline ${textSize} font-semibold tracking-[-0.025em] text-zinc-950 dark:text-white`}
      >
        HealthORE
      </span>
      {suffix && (
        <span className="text-[12.5px] font-medium text-zinc-500 dark:text-zinc-400">
          {suffix}
        </span>
      )}
    </span>
  );

  if (href) {
    return (
      <Link
        href={href}
        className={`inline-flex shrink-0 items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${className}`}
      >
        {inner}
      </Link>
    );
  }
  return inner;
}

/**
 * Precision 1px optical specular light-catch rim (mirrors FloatingHeroStage).
 */
export function SpecularTopLine({ tone = "accent" }) {
  const grad =
    tone === "rose"
      ? "via-rose-500/40 dark:via-rose-400/30"
      : "via-violet-500/35 dark:via-white/22";
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent ${grad} to-transparent`}
    />
  );
}

/**
 * Whisper-clean pill status badge.
 */
export function StatusBadge({
  tone = "neutral",
  dot = false,
  mono = false,
  className = "",
  children,
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-tight ${
        mono ? "app-mono" : ""
      } ${BADGE_TONES[tone] || BADGE_TONES.neutral} ${className}`}
    >
      {dot && (
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT_TONES[tone] || DOT_TONES.neutral}`}
        />
      )}
      {children}
    </span>
  );
}

/**
 * Editorial workspace page header — crisp typography, generous whitespace, hairline rule.
 */
export function PageHeader({ title, description, meta = null, actions = null, className = "" }) {
  return (
    <header
      className={`flex flex-col justify-between gap-3.5 border-b border-black/[0.07] pb-5 sm:gap-4 sm:pb-6 md:flex-row md:items-end dark:border-white/[0.075] ${className}`}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          <h1 className="font-landing-headline text-[24px] leading-[1.14] font-semibold tracking-[-0.035em] text-zinc-950 sm:text-[32px] dark:text-white">
            {title}
          </h1>
          {meta}
        </div>
        {description && (
          <p className="mt-2 max-w-[66ch] text-[13.5px] leading-[1.58] text-zinc-500 sm:text-[14.5px] dark:text-zinc-400">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex w-full shrink-0 flex-wrap items-center gap-2 md:w-auto">{actions}</div>
      )}
    </header>
  );
}

/**
 * Clean architectural panel header (zero loud colored header strips).
 */
export function PanelHeader({
  icon: Icon,
  iconTone = "blue",
  title,
  subtitle = null,
  action = null,
  divider = true,
  band = "none",
}) {
  const showRule = divider || (band && band !== "none");
  return (
    <div
      className={`flex flex-wrap items-start justify-between gap-x-3 gap-y-2.5 sm:flex-nowrap sm:items-center ${
        showRule ? "mb-4 border-b border-black/[0.065] pb-3.5 sm:mb-5 sm:pb-4 dark:border-white/[0.07]" : "mb-4"
      }`}
    >
      <div className="flex min-w-[min(100%,195px)] flex-1 items-start gap-2.5 sm:min-w-0 sm:items-center sm:gap-3">
        {Icon && (
          <span
            className={`grid h-8.5 w-8.5 shrink-0 place-items-center rounded-xl border sm:h-9 sm:w-9 ${
              ICON_TONES[iconTone] || ICON_TONES.blue
            }`}
          >
            <Icon className="h-4 w-4" strokeWidth={1.85} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="font-landing-headline text-[15px] leading-snug font-semibold tracking-[-0.02em] text-zinc-950 sm:text-[15.5px] dark:text-white">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-0.5 text-[12px] leading-snug text-zinc-500 sm:text-[12.5px] dark:text-zinc-400">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/**
 * Precision KPI metric card — seamless black/white glass surface + purple/blue accents.
 */
export function MetricTile({
  icon: Icon = null,
  tone = "blue",
  label,
  value,
  unit = "",
  badge = null,
  badgeTone = "neutral",
  subtext = null,
  progress = null,
}) {
  return (
    <div className="app-panel flex min-w-0 flex-col justify-between p-3.5 sm:p-5">
      {Icon ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span
              className={`grid h-7.5 w-7.5 shrink-0 place-items-center rounded-xl border sm:h-8 sm:w-8 ${
                ICON_TONES[tone] || ICON_TONES.blue
              }`}
            >
              <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={1.85} />
            </span>
            {badge && (
              <StatusBadge tone={badgeTone} className="max-w-full truncate">
                {badge}
              </StatusBadge>
            )}
          </div>
          <span className="mt-2.5 text-[12px] font-medium leading-snug text-zinc-500 sm:mt-3 sm:text-[12.5px] dark:text-zinc-400">
            {label}
          </span>
        </>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="text-[12px] font-medium text-zinc-500 sm:text-[12.5px] dark:text-zinc-400">
            {label}
          </span>
          {badge && (
            <StatusBadge tone={badgeTone} className="max-w-full truncate">
              {badge}
            </StatusBadge>
          )}
        </div>
      )}

      <div className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
        <span className="app-mono text-[20px] leading-none font-semibold tracking-[-0.03em] text-zinc-950 sm:text-[26px] dark:text-white">
          {value}
        </span>
        {unit && (
          <span className="app-mono text-[11px] text-zinc-500 sm:text-[11.5px] dark:text-zinc-400">
            {unit}
          </span>
        )}
      </div>

      {typeof progress === "number" && (
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-black/[0.06] sm:mt-3.5 dark:bg-white/[0.07]">
          <div
            className={`h-full rounded-full transition-[width] duration-200 ${
              PROGRESS_TONES[tone] || PROGRESS_TONES.blue
            }`}
            style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
          />
        </div>
      )}

      {subtext && (
        <p className="mt-2 text-[11px] leading-snug text-zinc-500 sm:text-[11.5px] dark:text-zinc-400">
          {subtext}
        </p>
      )}
    </div>
  );
}

/**
 * Key-value clinical property row.
 */
export function PropertyRow({ label, value, mono = false, accent = "" }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2.5">
      <dt className="shrink-0 text-[12.5px] text-zinc-500 dark:text-zinc-400">{label}</dt>
      <dd
        className={`min-w-0 break-words text-right text-[12.5px] font-medium ${
          mono ? "app-mono text-[12px]" : ""
        } ${accent || "text-zinc-950 dark:text-zinc-100"}`}
      >
        {value}
      </dd>
    </div>
  );
}

/**
 * Guided empty state container.
 */
export function EmptyState({
  icon: Icon,
  iconTone = "blue",
  title,
  description,
  action = null,
  className = "",
}) {
  return (
    <div
      className={`app-inset flex flex-col items-center justify-center border-dashed px-5 py-8 text-center ${className}`}
    >
      {Icon && (
        <span
          className={`mb-3.5 grid h-11 w-11 place-items-center rounded-2xl border ${
            ICON_TONES[iconTone] || ICON_TONES.blue
          }`}
        >
          <Icon className="h-4.5 w-4.5" strokeWidth={1.85} />
        </span>
      )}
      {title && (
        <p className="font-landing-headline text-[15px] font-semibold tracking-[-0.02em] text-zinc-950 dark:text-white">
          {title}
        </p>
      )}
      {description && (
        <p className="mt-1.5 max-w-[44ch] text-[13px] leading-[1.6] text-zinc-500 dark:text-zinc-400">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/**
 * Form field wrapper with clean sentence-case label.
 */
export function FormField({ label, hint = null, className = "", children }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 flex items-baseline justify-between gap-2 text-[12.5px] font-medium text-zinc-700 dark:text-zinc-300">
        <span>{label}</span>
        {hint && (
          <span className="text-[11px] font-normal text-zinc-500 dark:text-zinc-400">
            {hint}
          </span>
        )}
      </span>
      {children}
    </label>
  );
}

/**
 * Standalone shell for public SSR cards (/u, /p, /summary, /blood, /invite) & legal pages.
 */
export function PublicCardShell({
  maxWidth = "max-w-lg",
  backHref = "/",
  backLabel = "Home",
  headerRight = null,
  showThemeToggle = true,
  children,
}) {
  return (
    <div className={`mx-auto ${maxWidth} px-3.5 py-6 sm:px-6 sm:py-12`}>
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-2 sm:mb-6 sm:gap-3">
        <div className="app-navbar inline-flex items-center gap-2.5 rounded-full px-3 py-1.5 sm:gap-3 sm:px-4 sm:py-2">
          <BrandWordmark href="/" size="sm" />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {headerRight}
          {showThemeToggle && <ThemeToggle className="h-8.5! w-8.5!" />}
          {backHref && (
            <Link href={backHref} className="app-btn-secondary px-3 py-1.5 text-[12px] sm:px-3.5 sm:text-[12.5px]">
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{backLabel}</span>
            </Link>
          )}
        </div>
      </div>

      {children}
    </div>
  );
}
