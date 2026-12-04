const NOINDEX_HEADER = [
  { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
];

const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=()" },
  ...(process.env.NODE_ENV === "production"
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
  "/docs",
  "/emergency-history",
  "/family",
  "/hospitals",
  "/invite/:path*",
  "/login",
  "/p/:path*",
  "/profile",
  "/summary/:path*",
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
    unoptimized: true,
  },
  async headers() {
    return [
      { source: "/(.*)", headers: SECURITY_HEADERS },
      ...PRIVATE_NOINDEX_PATHS.map((source) => ({
        source,
        headers: NOINDEX_HEADER,
      })),
    ];
  },
};

export default nextConfig;
