// Centralized site URL, SEO metadata constants, and Google integrations config.

const PLACEHOLDER_RE = /^__.*__$/;
const GTM_ID_RE = /^(?:GTM|GT)-[A-Z0-9]+$/i;
const DEFAULT_GOOGLE_TAG_ID = "GTM-PS6SZ92S";

function normalizeOrigin(raw) {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || PLACEHOLDER_RE.test(trimmed)) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withProtocol);
    return url.origin;
  } catch {
    return null;
  }
}

export function getSiteUrl() {
  return (
    normalizeOrigin(process.env.NEXT_PUBLIC_SITE_URL) ||
    normalizeOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL) ||
    normalizeOrigin(process.env.VERCEL_URL) ||
    "http://localhost:3000"
  );
}

export const SITE_URL = getSiteUrl();

export function absoluteUrl(path = "/") {
  const clean = path.startsWith("/") ? path : `/${path}`;
  return clean === "/" ? SITE_URL : `${SITE_URL}${clean}`;
}

export function getGoogleTagId() {
  const raw = (process.env.NEXT_PUBLIC_GTM_ID || "").trim();
  if (!raw || PLACEHOLDER_RE.test(raw)) return DEFAULT_GOOGLE_TAG_ID;
  return GTM_ID_RE.test(raw) ? raw : DEFAULT_GOOGLE_TAG_ID;
}

export const GOOGLE_TAG_ID = getGoogleTagId();
export const GOOGLE_TAG_SCRIPT_SRC = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(GOOGLE_TAG_ID)}`;
export const GOOGLE_TAG_INIT = [
  "window.dataLayer = window.dataLayer || [];",
  "window.dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });",
  "function gtag(){dataLayer.push(arguments);}",
  "gtag('js', new Date());",
].join("\n");

const DEFAULT_GOOGLE_SITE_VERIFICATION =
  "K61sEPpn49pgjpdS6znuw8D7qaam6bK5VPwZpJ2hAEU";

export function getGoogleSiteVerification() {
  const raw = (process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || "").trim();
  if (!raw || PLACEHOLDER_RE.test(raw)) return DEFAULT_GOOGLE_SITE_VERIFICATION;
  return raw;
}

export const SITE_NAME = "HealthORE";
export const SITE_TITLE = "HealthORE — Family Care & Emergency Response OS";
export const SITE_DESCRIPTION =
  "Connecting families, medical records, and emergency responders when seconds matter. Emergency SOS, blood donor matching, family care, and smart medical IDs in one platform.";
