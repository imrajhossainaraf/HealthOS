// Privacy-safe Google Analytics 4 (GA4) helpers.
// Prevents opaque medical/panic/summary/invite share tokens from leaking into GA4.

const SENSITIVE_PREFIXES = ["/u/", "/p/", "/summary/", "/invite/", "/blood/"];

export function isSensitiveAnalyticsPath(pathname) {
  if (!pathname || typeof pathname !== "string") return false;
  return SENSITIVE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export function trackEvent(eventName, params = {}) {
  if (typeof window === "undefined" || !eventName) return;
  if (isSensitiveAnalyticsPath(window.location.pathname)) return;
  if (typeof window.gtag === "function") {
    window.gtag("event", eventName, params);
  }
}
