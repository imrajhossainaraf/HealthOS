const NOINDEX_HEADER = [
  { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
];

const isProd = process.env.NODE_ENV === "production";
const pusherHost = (process.env.NEXT_PUBLIC_PUSHER_HOST || "").trim();
const pusherConnectHosts = pusherHost
  ? ` https://${pusherHost} wss://${pusherHost}`
  : "";

const CSP_DIRECTIVES = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"} https://www.googletagmanager.com https://maps.googleapis.com`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: blob: https://*.basemaps.cartocdn.com https://tile.openstreetmap.org https://*.tile.openstreetmap.org https://maps.googleapis.com https://maps.gstatic.com https://*.ggpht.com https://*.googleusercontent.com https://www.google-analytics.com https://www.googletagmanager.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  `connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://www.googletagmanager.com https://maps.googleapis.com https://*.pusher.com wss://*.pusher.com${pusherConnectHosts}`,
  "frame-src 'self' https://maps.google.com https://www.google.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  ...(isProd ? ["upgrade-insecure-requests"] : []),
].join("; ");

const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Content-Security-Policy", value: CSP_DIRECTIVES },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=()" },
  ...(isProd
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]
    : []),
];

const PRIVATE_NOINDEX_PATHS = [
  "/account",
  "/ai-assistant",
  "/alerts",
  "/blood/:path*",
  "/community",
  "/dashboard",
  "/doctor/:path*",
  "/docs",
  "/emergency-history",
  "/family",
  "/hospitals",
  "/invite/:path*",
  "/login",
  "/medilens",
  "/offline-card",
  "/p/:path*",
  "/profile",
  "/summary/:path*",
  "/symptom-checker",
  "/u/:path*",
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  reactCompiler: true,
  serverExternalPackages: [
    "mongodb",
    "web-push",
    "nodemailer",
    "bcryptjs",
    "jsonwebtoken",
  ],
  images: {
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    return [
      { source: "/(.*)", headers: SECURITY_HEADERS },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      ...PRIVATE_NOINDEX_PATHS.map((source) => ({
        source,
        headers: NOINDEX_HEADER,
      })),
    ];
  },
};

export default nextConfig;
