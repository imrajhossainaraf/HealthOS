"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import BrandLogo from "@/components/BrandLogo";

// Routes a signed-out visitor is allowed to see. Everything else requires auth.
//  /          → landing page
//  /login     → sign in / register / reset password
//  /u/...     → public emergency card (scanned from QR)
//  /p/...     → confirmation-gated panic link
//  /emergency → emergency 999, nearby hospitals & offline first aid
function isPublicPath(pathname) {
  return (
    pathname === "/" ||
    pathname === "/login" ||
    pathname === "/emergency" ||
    pathname === "/privacy" ||
    pathname === "/terms" ||
    pathname.startsWith("/u/") ||
    pathname.startsWith("/p/") ||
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
      router.replace("/");
    }
  }, [status, allowed, router]);

  if (allowed) return children;
  if (status === "authed") return children;

  return (
    <div className="grid min-h-[60vh] place-items-center bg-base text-muted">
      <span className="inline-flex animate-pulse items-center gap-2.5 font-display text-lg font-bold text-text">
        <BrandLogo className="h-7 w-auto shrink-0 object-contain" />
        <span>
          Health<span className="text-primary">ORE</span>
        </span>
      </span>
    </div>
  );
}
