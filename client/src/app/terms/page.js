import Link from "next/link";
import { FileCheck2 } from "lucide-react";
import { SITE_NAME } from "@/lib/site";
import {
  PublicCardShell,
  SpecularTopLine,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";

export const metadata = {
  title: "Terms of Service",
  description: `Terms of Service and medical/emergency disclaimer for ${SITE_NAME} (HealthOS).`,
  alternates: { canonical: "/terms" },
};

const UPDATED = "December 4, 2026";

export default function TermsOfServicePage() {
  return (
    <PublicCardShell maxWidth="max-w-3xl" backLabel="Back to home">
      <article className="app-panel-elevated relative space-y-6 overflow-hidden p-6 sm:p-8">
        <SpecularTopLine />

        <header className="border-b border-slate-900/[0.08] pb-5 dark:border-white/[0.08]">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-landing-headline text-[28px] font-semibold tracking-[-0.035em] text-slate-950 sm:text-[32px] dark:text-white">
              Terms of Service
            </h1>
            <StatusBadge tone="teal">
              <FileCheck2 className="h-3 w-3" /> Terms &amp; Conditions
            </StatusBadge>
          </div>
          <p className="app-mono mt-1.5 text-[12px] text-slate-500 dark:text-slate-400">
            Last updated: {UPDATED}
          </p>
        </header>

        <section className="rounded-2xl border border-rose-500/30 bg-rose-500/[0.06] p-4 text-[14px] leading-relaxed">
          <p className="font-semibold text-rose-700 dark:text-rose-300">
            Medical &amp; Emergency Disclaimer
          </p>
          <p className="mt-1 text-slate-700 dark:text-slate-300">
            {SITE_NAME} is an informational and community coordination tool—it does{" "}
            <strong className="font-semibold text-slate-950 dark:text-white">not</strong> provide
            medical advice, clinical diagnosis, or professional emergency dispatch. Always consult a
            qualified physician for medical decisions. In any life-threatening emergency, call{" "}
            <a
              href="tel:999"
              className="font-semibold text-rose-700 underline dark:text-rose-400"
            >
              999
            </a>{" "}
            or your local emergency services immediately.
          </p>
        </section>

        <section className="max-w-[70ch] space-y-2 text-[14.5px] leading-[1.68] text-slate-600 dark:text-slate-400">
          <h2 className="font-landing-headline text-[17px] font-semibold text-slate-950 dark:text-white">
            1. Acceptance of Terms
          </h2>
          <p>
            By accessing or creating an account on {SITE_NAME} (&ldquo;HealthOS&rdquo;), you agree
            to these Terms of Service and our{" "}
            <Link
              href="/privacy"
              className="font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              Privacy Policy
            </Link>
            .
          </p>
        </section>

        <section className="max-w-[70ch] space-y-2 text-[14.5px] leading-[1.68] text-slate-600 dark:text-slate-400">
          <h2 className="font-landing-headline text-[17px] font-semibold text-slate-950 dark:text-white">
            2. User Responsibilities &amp; Accuracy
          </h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              You are solely responsible for verifying the accuracy of any allergies, blood group,
              prescriptions, vitals, or emergency contact details you store or share via QR codes or
              doctor visit summaries.
            </li>
            <li>
              You confirm that you have permission from guardians, family members, or emergency
              contacts before entering their phone numbers or email addresses for alerts.
            </li>
            <li>
              Keep your account credentials secure and rotate your public QR or panic tokens
              immediately if a printed card or link is lost or compromised.
            </li>
          </ul>
        </section>

        <section className="max-w-[70ch] space-y-2 text-[14.5px] leading-[1.68] text-slate-600 dark:text-slate-400">
          <h2 className="font-landing-headline text-[17px] font-semibold text-slate-950 dark:text-white">
            3. Acceptable Use &amp; Community Safety
          </h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              Do not trigger false SOS alerts, spam panic links, scrape blood donor contact details,
              or submit fraudulent blood requests.
            </li>
            <li>
              Volunteer responders act purely in a voluntary capacity. {SITE_NAME} does not
              guarantee responder availability, response time, or medical qualification.
            </li>
          </ul>
        </section>

        <section className="max-w-[70ch] space-y-2 text-[14.5px] leading-[1.68] text-slate-600 dark:text-slate-400">
          <h2 className="font-landing-headline text-[17px] font-semibold text-slate-950 dark:text-white">
            4. Service Availability &amp; Liability
          </h2>
          <p>
            {SITE_NAME} is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo; without
            warranties of uninterrupted delivery of emails, push notifications, or third-party map
            and AI services. To the maximum extent permitted by applicable law, {SITE_NAME} and its
            maintainers are not liable for indirect, incidental, or consequential damages arising
            from use of or reliance on the platform.
          </p>
        </section>

        <section className="max-w-[70ch] space-y-2 text-[14.5px] leading-[1.68] text-slate-600 dark:text-slate-400">
          <h2 className="font-landing-headline text-[17px] font-semibold text-slate-950 dark:text-white">
            5. Account Termination &amp; Contact
          </h2>
          <p>
            We may suspend accounts that abuse emergency dispatch or scrape user contact data. You
            may delete your account anytime in{" "}
            <Link
              href="/account"
              className="font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              Account Settings
            </Link>
            . Questions? Contact{" "}
            <a
              href="mailto:imrajhossainaraf12@gmail.com"
              className="font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              imrajhossainaraf12@gmail.com
            </a>
            .
          </p>
        </section>
      </article>
    </PublicCardShell>
  );
}
