"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import BrandLogo from "@/components/BrandLogo";
import Landing from "@/components/Landing";

export default function HomeClient() {
  const { status } = useAuth();
  const router = useRouter();

  // Signed-in users go straight to their dashboard; guests and search crawlers
  // receive the full SSR landing page immediately with zero splash-screen delay.
  useEffect(() => {
    if (status === "authed") router.replace("/dashboard");
  }, [status, router]);

  if (status === "authed") {
    return (
      <div className="grid min-h-screen place-items-center text-primary">
        <span className="inline-flex animate-pulse items-center gap-2.5 font-display text-lg font-bold">
          <BrandLogo className="h-7 w-auto shrink-0 object-contain" />
          HealthORE
        </span>
      </div>
    );
  }

  return <Landing />;
}
