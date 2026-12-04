import { SITE_URL } from "@/lib/site";

export default function robots() {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/emergency", "/privacy", "/terms"],
        disallow: [
          // Auth-gated workspace routes
          "/account",
          "/ai-assistant",
          "/alerts",
          "/community",
          "/dashboard",
          "/docs",
          "/emergency-history",
          "/family",
          "/hospitals",
          "/login",
          "/profile",
          // Tokenized private/medical share links (must never be crawled or indexed)
          "/u/",
          "/p/",
          "/summary/",
          "/invite/",
          "/blood/",
          // Internal/API endpoints
          "/api/",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
