"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { BrandWordmark } from "@/components/ui/WorkspacePrimitives";

// Routes a signed-out visitor is allowed to see. Everything else requires auth.
//  /          → landing page
//  /login     → sign in / register / reset password
//  /u/...         → public emergency card (scanned from QR)
//  /offline-card  → offline QR emergency card fallback
//  /scan          → offline camera / photo Health Card QR scanner
//  /first-aid     → offline emergency first-aid playbooks
//  /p/...         → confirmation-gated panic link
//  /emergency     → emergency 999, nearby hospitals & offline first aid
function isPublicPath(pathname) {
  return (
    pathname === "/" ||
    pathname === "/login" ||
    pathname === "/emergency" ||
    pathname === "/scan" ||
    pathname === "/offline-card" ||
    pathname === "/first-aid" ||
    pathname === "/noakhali-hospitals" ||
    pathname === "/privacy" ||
    pathname === "/terms" ||
    pathname.startsWith("/u/") ||
    pathname.startsWith("/p/") ||
    pathname.startsWith("/doctor/") ||
    pathname.startsWith("/summary/") ||
    pathname.startsWith("/invite/") ||
    pathname.startsWith("/blood/")
  );
}

/**
 * Client-side route guard. Redirects guests away from protected pages to `/`
 * and avoids flashing protected content while auth resolves.
 */
export default function AuthGate({ children }) {
  const { status } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const allowed = isPublicPath(pathname);

  useEffect(() => {
    if (status === "guest" && !allowed) {
      const search = typeof window !== "undefined" ? window.location.search : "";
      const next = `${pathname || ""}${search}`;
      router.replace(
        next && next !== "/" ? `/login?next=${encodeURIComponent(next)}` : "/"
      );
    }
  }, [status, allowed, pathname, router]);

  if (allowed) return children;
  if (status === "authed") return children;

  return (
    <div className="grid min-h-[70vh] place-items-center px-4">
      <div className="app-panel-elevated flex items-center gap-3 rounded-full px-5 py-3">
        <BrandWordmark size="md" />
        <span className="h-2 w-2 animate-pulse rounded-full bg-blue-600 dark:bg-blue-400" />
      </div>
    </div>
  );
}
