import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { SITE_NAME } from "@/lib/site";
import {
  PublicCardShell,
  SpecularTopLine,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";

export const metadata = {
  title: "Privacy Policy",
  description: `How ${SITE_NAME} (HealthOS) collects, protects, and lets you control your health, location, and emergency data.`,
  alternates: { canonical: "/privacy" },
};

const UPDATED = "December 4, 2026";

export default function PrivacyPolicyPage() {
  return (
    <PublicCardShell maxWidth="max-w-3xl" backLabel="Back to home">
      <article className="app-panel-elevated relative space-y-6 overflow-hidden p-6 sm:p-8">
        <SpecularTopLine />

        <header className="border-b border-slate-900/[0.08] pb-5 dark:border-white/[0.08]">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-landing-headline text-[28px] font-semibold tracking-[-0.035em] text-slate-950 sm:text-[32px] dark:text-white">
              Privacy Policy
            </h1>
            <StatusBadge tone="teal">
              <ShieldCheck className="h-3 w-3" /> Data Protection
            </StatusBadge>
          </div>
          <p className="app-mono mt-1.5 text-[12px] text-slate-500 dark:text-slate-400">
            Last updated: {UPDATED}
          </p>
        </header>

        <section className="max-w-[70ch] space-y-2 text-[14.5px] leading-[1.68] text-slate-600 dark:text-slate-400">
          <h2 className="font-landing-headline text-[17px] font-semibold text-slate-950 dark:text-white">
            1. Overview
          </h2>
          <p>
            {SITE_NAME} (&ldquo;HealthOS&rdquo;, &ldquo;we&rdquo;, &ldquo;our&rdquo;) provides a
            community health vault, emergency SOS dispatch, blood donor matching, and family care
            coordination platform. This Privacy Policy explains what information we process when you
            use our website or sign in with Google, and how you control it.
          </p>
        </section>

        <section className="max-w-[70ch] space-y-2 text-[14.5px] leading-[1.68] text-slate-600 dark:text-slate-400">
          <h2 className="font-landing-headline text-[17px] font-semibold text-slate-950 dark:text-white">
            2. Information We Collect
          </h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong className="font-semibold text-slate-950 dark:text-white">
                Account &amp; Google Sign-In Data:
              </strong>{" "}
              Your email address, display name, and optional phone number. When you choose
              &ldquo;Continue with Google,&rdquo; we request only standard{" "}
              <code className="app-mono text-[13px] text-slate-900 dark:text-slate-200">
                openid
              </code>
              ,{" "}
              <code className="app-mono text-[13px] text-slate-900 dark:text-slate-200">email</code>
              , and{" "}
              <code className="app-mono text-[13px] text-slate-900 dark:text-slate-200">
                profile
              </code>{" "}
              scopes to authenticate your account.
            </li>
            <li>
              <strong className="font-semibold text-slate-950 dark:text-white">
                Self-Entered Health Records:
              </strong>{" "}
              Blood group, allergies, chronic conditions, prescriptions, vital logs, medication dose
              check-ins, and emergency contacts you choose to save in your Care Vault.
            </li>
            <li>
              <strong className="font-semibold text-slate-950 dark:text-white">
                Location Data (Optional &amp; Permission-Gated):
              </strong>{" "}
              GPS coordinates are collected only when you grant browser location permission to find
              nearby hospitals/pharmacies, opt into Volunteer Responder mode (rounded to ~110 m for
              other responders), or trigger an SOS alert.
            </li>
            <li>
              <strong className="font-semibold text-slate-950 dark:text-white">
                Push Subscriptions &amp; Security Logs:
              </strong>{" "}
              Browser Web Push endpoints (when enabled) and minimal audit records (such as QR card
              scans or donor contact reveals) to protect your account against abuse.
            </li>
          </ul>
        </section>

        <section className="max-w-[70ch] space-y-2 text-[14.5px] leading-[1.68] text-slate-600 dark:text-slate-400">
          <h2 className="font-landing-headline text-[17px] font-semibold text-slate-950 dark:text-white">
            3. How We Use &amp; Share Data
          </h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong className="font-semibold text-slate-950 dark:text-white">
                Your Privacy Controls:
              </strong>{" "}
              Public emergency QR cards (
              <code className="app-mono text-[13px] text-slate-900 dark:text-slate-200">/u/…</code>)
              use opaque, revocable tokens and strictly respect your field-level toggles. Sensitive
              identifiers (NID, home address, date of birth, guardian email) are never exposed on
              public QR endpoints.
            </li>
            <li>
              <strong className="font-semibold text-slate-950 dark:text-white">
                Emergency &amp; Care Circle Dispatch:
              </strong>{" "}
              When you activate an SOS beacon, trigger a panic link, log high-risk vitals, or post
              an urgent blood request, relevant alert details are delivered only to your chosen
              guardian, Care Circle, emergency contacts, or nearby opted-in responders.
            </li>
            <li>
              <strong className="font-semibold text-slate-950 dark:text-white">
                Blood Donor Privacy:
              </strong>{" "}
              Donor phone numbers are masked in search lists and revealed only to signed-in users on
              explicit request with rate limiting and audit logging.
            </li>
            <li>
              <strong className="font-semibold text-slate-950 dark:text-white">
                No Sale of Data:
              </strong>{" "}
              We never sell, rent, or use your personal or medical information for third-party
              advertising.
            </li>
          </ul>
        </section>

        <section className="max-w-[70ch] space-y-2 text-[14.5px] leading-[1.68] text-slate-600 dark:text-slate-400">
          <h2 className="font-landing-headline text-[17px] font-semibold text-slate-950 dark:text-white">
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

        <section className="max-w-[70ch] space-y-2 text-[14.5px] leading-[1.68] text-slate-600 dark:text-slate-400">
          <h2 className="font-landing-headline text-[17px] font-semibold text-slate-950 dark:text-white">
            5. Retention, Token Rotation &amp; Account Deletion
          </h2>
          <p>
            Active SOS alerts automatically expire after 24 hours, OTP codes expire after 15
            minutes, and doctor visit summaries expire after their configured TTL (24 hours by
            default). You can rotate QR/panic tokens at any time from your Profile, or permanently
            delete your account and all associated server data from{" "}
            <Link
              href="/account"
              className="font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              Account Settings
            </Link>
            .
          </p>
        </section>

        <section className="max-w-[70ch] space-y-2 text-[14.5px] leading-[1.68] text-slate-600 dark:text-slate-400">
          <h2 className="font-landing-headline text-[17px] font-semibold text-slate-950 dark:text-white">
            6. Contact
          </h2>
          <p>
            Questions or data deletion requests can be sent to{" "}
            <a
              href="mailto:imrajhossainaraf12@gmail.com"
              className="font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              imrajhossainaraf12@gmail.com
            </a>
            . Also review our{" "}
            <Link
              href="/terms"
              className="font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              Terms of Service
            </Link>
            .
          </p>
        </section>
      </article>
    </PublicCardShell>
  );
}
