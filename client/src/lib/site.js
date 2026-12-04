// Centralized site URL, SEO metadata constants, and Google integrations config.

const PLACEHOLDER_RE = /^__.*__$/;
const GA_ID_RE = /^G-[A-Z0-9]+$/i;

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

export function getGaMeasurementId() {
  const raw = (process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || "").trim();
  return GA_ID_RE.test(raw) ? raw : "";
}

const DEFAULT_GOOGLE_SITE_VERIFICATION =
  "K61sEPpn49pgjpdS6znuw8D7qaam6bK5VPwZpJ2hAEU";

export function getGoogleSiteVerification() {
  const raw = (process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || "").trim();
  if (!raw || PLACEHOLDER_RE.test(raw)) return DEFAULT_GOOGLE_SITE_VERIFICATION;
  return raw;
}

export const SITE_NAME = "HealthOS";
export const SITE_TITLE = "HealthOS — Family Care & Emergency Response OS";
export const SITE_DESCRIPTION =
  "Connecting families, medical records, and emergency responders when seconds matter. Emergency SOS, blood donor matching, family care, and smart medical IDs in one platform.";
