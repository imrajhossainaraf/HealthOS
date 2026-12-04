const NOINDEX_HEADER = [
  { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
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
  reactCompiler: true,
  images: {
    unoptimized: true,
  },
  async headers() {
    return PRIVATE_NOINDEX_PATHS.map((source) => ({
      source,
      headers: NOINDEX_HEADER,
    }));
  },
};

export default nextConfig;
