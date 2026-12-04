import Link from "next/link";
import { ArrowLeft, FileCheck2 } from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import { SITE_NAME } from "@/lib/site";

export const metadata = {
  title: "Terms of Service",
  description: `Terms of Service and medical/emergency disclaimer for ${SITE_NAME} (HealthOS).`,
  alternates: { canonical: "/terms" },
};

const UPDATED = "December 4, 2026";

export default function TermsOfServicePage() {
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
            <FileCheck2 className="h-4 w-4" /> Terms &amp; Conditions
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold text-text">Terms of Service</h1>
          <p className="mt-1 text-xs text-muted">Last updated: {UPDATED}</p>
        </header>

        <section className="rounded-xl border border-emergency/30 bg-emergency/5 p-4 text-sm leading-relaxed text-text">
          <p className="font-semibold text-emergency">Medical &amp; Emergency Disclaimer</p>
          <p className="mt-1 text-muted">
            {SITE_NAME} is an informational and community coordination tool—it does{" "}
            <b className="text-text">not</b> provide medical advice, clinical diagnosis, or
            professional emergency dispatch. Always consult a qualified physician for medical
            decisions. In any life-threatening emergency, call{" "}
            <a href="tel:999" className="font-bold text-emergency underline">
              999
            </a>{" "}
            or your local emergency services immediately.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-muted">
          <h2 className="font-display text-lg font-semibold text-text">1. Acceptance of Terms</h2>
          <p>
            By accessing or creating an account on {SITE_NAME} (&ldquo;HealthOS&rdquo;), you agree
            to these Terms of Service and our{" "}
            <Link href="/privacy" className="font-medium text-primary hover:underline">
              Privacy Policy
            </Link>
            .
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-muted">
          <h2 className="font-display text-lg font-semibold text-text">
            2. User Responsibilities &amp; Accuracy
          </h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              You are solely responsible for verifying the accuracy of any allergies, blood group,
              prescriptions, vitals, or emergency contact details you store or share via QR codes
              or doctor visit summaries.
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

        <section className="space-y-2 text-sm leading-relaxed text-muted">
          <h2 className="font-display text-lg font-semibold text-text">
            3. Acceptable Use &amp; Community Safety
          </h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              Do not trigger false SOS alerts, spam panic links, scrape blood donor contact
              details, or submit fraudulent blood requests.
            </li>
            <li>
              Volunteer responders act purely in a voluntary capacity. {SITE_NAME} does not
              guarantee responder availability, response time, or medical qualification.
            </li>
          </ul>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-muted">
          <h2 className="font-display text-lg font-semibold text-text">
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

        <section className="space-y-2 text-sm leading-relaxed text-muted">
          <h2 className="font-display text-lg font-semibold text-text">
            5. Account Termination &amp; Contact
          </h2>
          <p>
            We may suspend accounts that abuse emergency dispatch or scrape user contact data. You
            may delete your account anytime in{" "}
            <Link href="/account" className="font-medium text-primary hover:underline">
              Account Settings
            </Link>
            . Questions? Contact{" "}
            <a
              href="mailto:imrajhossainaraf12@gmail.com"
              className="font-medium text-primary hover:underline"
            >
              imrajhossainaraf12@gmail.com
            </a>
            .
          </p>
        </section>
      </article>
    </div>
  );
}
