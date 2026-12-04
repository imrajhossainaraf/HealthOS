import { absoluteUrl } from "@/lib/site";

// Only publicly accessible, indexable routes belong in the XML sitemap.
// Auth-gated workspace pages and tokenized share links are intentionally excluded.
const PUBLIC_ROUTES = [
  {
    path: "/",
    changeFrequency: "weekly",
    priority: 1.0,
  },
  {
    path: "/emergency",
    changeFrequency: "weekly",
    priority: 0.9,
  },
  {
    path: "/privacy",
    changeFrequency: "monthly",
    priority: 0.4,
  },
  {
    path: "/terms",
    changeFrequency: "monthly",
    priority: 0.4,
  },
];

export default function sitemap() {
  const lastModified = new Date();
  return PUBLIC_ROUTES.map(({ path, changeFrequency, priority }) => ({
    url: absoluteUrl(path),
    lastModified,
    changeFrequency,
    priority,
  }));
}
