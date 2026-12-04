"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { isSensitiveAnalyticsPath } from "@/lib/analytics";

const GA_ID_RE = /^G-[A-Z0-9]+$/i;

/**
 * Loads Google Analytics 4 (gtag.js) after hydration using Next.js <Script>.
 *
 * - Relies on GA4 Enhanced Measurement for automatic App Router SPA page views
 *   (avoiding duplicate page_view events).
 * - Automatically disables tracking on tokenized medical/panic/invite routes
 *   (/u/, /p/, /summary/, /invite/, /blood/) so secret tokens never enter GA4.
 */
export default function GoogleAnalytics({ gaId }) {
  const pathname = usePathname();
  const validId = typeof gaId === "string" && GA_ID_RE.test(gaId.trim()) ? gaId.trim() : "";
  const isSensitive = isSensitiveAnalyticsPath(pathname);

  useEffect(() => {
    if (!validId || typeof window === "undefined") return;
    window[`ga-disable-${validId}`] = isSensitive;
  }, [validId, isSensitive]);

  if (!validId || isSensitive) return null;

  const initScript = `
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    window.gtag = gtag;
    gtag('js', new Date());
    gtag('config', '${validId}', { anonymize_ip: true });
  `;

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(validId)}`}
        strategy="afterInteractive"
      />
      <Script id="healthos-ga4-init" strategy="afterInteractive">
        {initScript}
      </Script>
    </>
  );
}
