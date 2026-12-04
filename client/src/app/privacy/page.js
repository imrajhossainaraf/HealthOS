import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import { SITE_NAME } from "@/lib/site";

export const metadata = {
  title: "Privacy Policy",
  description: `How ${SITE_NAME} (HealthOS) collects, protects, and lets you control your health, location, and emergency data.`,
  alternates: { canonical: "/privacy" },
};

const UPDATED = "December 4, 2026";

export default function PrivacyPolicyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <Link
          href="/"
          className="inline-flex items-center gap-2 font-display text-base font-bold text-text"
        >
          <BrandLogo className="h-6 w-auto shrink-0 object-contain" />
          <span>
            Health<span className="text-primary">ORE</span>
          </span>
        </Link>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-text"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to home
        </Link>
      </div>

      <article className="space-y-6 rounded-2xl border border-border bg-surface p-6 sm:p-8">
        <header className="border-b border-border pb-5">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
            <ShieldCheck className="h-4 w-4" /> Legal &amp; Data Protection
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold text-text">Privacy Policy</h1>
          <p className="mt-1 text-xs text-muted">Last updated: {UPDATED}</p>
        </header>

        <section className="space-y-2 text-sm leading-relaxed text-muted">
          <h2 className="font-display text-lg font-semibold text-text">1. Overview</h2>
          <p>
            {SITE_NAME} (&ldquo;HealthOS&rdquo;, &ldquo;we&rdquo;, &ldquo;our&rdquo;) provides a
            community health vault, emergency SOS dispatch, blood donor matching, and family care
            coordination platform. This Privacy Policy explains what information we process when you
            use our website or sign in with Google, and how you control it.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-muted">
          <h2 className="font-display text-lg font-semibold text-text">2. Information We Collect</h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <b className="text-text">Account &amp; Google Sign-In Data:</b> Your email address,
              display name, and optional phone number. When you choose &ldquo;Continue with
              Google,&rdquo; we request only standard <code className="text-text">openid</code>,{" "}
              <code className="text-text">email</code>, and{" "}
              <code className="text-text">profile</code> scopes to authenticate your account.
            </li>
            <li>
              <b className="text-text">Self-Entered Health Records:</b> Blood group, allergies,
              chronic conditions, prescriptions, vital logs, medication dose check-ins, and
              emergency contacts you choose to save in your Care Vault.
            </li>
            <li>
              <b className="text-text">Location Data (Optional &amp; Permission-Gated):</b> GPS
              coordinates are collected only when you grant browser location permission to find
              nearby hospitals/pharmacies, opt into Volunteer Responder mode (rounded to ~110 m for
              other responders), or trigger an SOS alert.
            </li>
            <li>
              <b className="text-text">Push Subscriptions &amp; Security Logs:</b> Browser Web Push
              endpoints (when enabled) and minimal audit records (such as QR card scans or donor
              contact reveals) to protect your account against abuse.
            </li>
          </ul>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-muted">
          <h2 className="font-display text-lg font-semibold text-text">
            3. How We Use &amp; Share Data
          </h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <b className="text-text">Your Privacy Controls:</b> Public emergency QR cards (
              <code className="text-text">/u/…</code>) use opaque, revocable tokens and strictly
              respect your field-level toggles. Sensitive identifiers (NID, home address, date of
              birth, guardian email) are never exposed on public QR endpoints.
            </li>
            <li>
              <b className="text-text">Emergency &amp; Care Circle Dispatch:</b> When you activate an
              SOS beacon, trigger a panic link, log high-risk vitals, or post an urgent blood
              request, relevant alert details are delivered only to your chosen guardian, Care
              Circle, emergency contacts, or nearby opted-in responders.
            </li>
            <li>
              <b className="text-text">Blood Donor Privacy:</b> Donor phone numbers are masked in
              search lists and revealed only to signed-in users on explicit request with rate
              limiting and audit logging.
            </li>
            <li>
              <b className="text-text">No Sale of Data:</b> We never sell, rent, or use your
              personal or medical information for third-party advertising.
            </li>
          </ul>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-muted">
          <h2 className="font-display text-lg font-semibold text-text">
            4. Service Providers &amp; Storage
          </h2>
          <p>
            Your data works offline-first in your browser&apos;s local storage and syncs to your
            account when signed in. To operate the service, we use trusted infrastructure providers
            including MongoDB Atlas (database), Vercel (hosting), Upstash (rate limiting &amp;
            delayed SOS dispatch), Pusher (real-time notifications), Brevo (transactional email),
            and OpenRouter (optional AI Copilot queries when you submit a prompt).
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-muted">
          <h2 className="font-display text-lg font-semibold text-text">
            5. Retention, Token Rotation &amp; Account Deletion
          </h2>
          <p>
            Active SOS alerts automatically expire after 24 hours, OTP codes expire after 15
            minutes, and doctor visit summaries expire after their configured TTL (24 hours by
            default). You can rotate QR/panic tokens at any time from your Profile, or permanently
            delete your account and all associated server data from{" "}
            <Link href="/account" className="font-medium text-primary hover:underline">
              Account Settings
            </Link>
            .
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-muted">
          <h2 className="font-display text-lg font-semibold text-text">6. Contact</h2>
          <p>
            Questions or data deletion requests can be sent to{" "}
            <a
              href="mailto:imrajhossainaraf12@gmail.com"
              className="font-medium text-primary hover:underline"
            >
              imrajhossainaraf12@gmail.com
            </a>
            . Also review our{" "}
            <Link href="/terms" className="font-medium text-primary hover:underline">
              Terms of Service
            </Link>
            .
          </p>
        </section>
      </article>
    </div>
  );
}
