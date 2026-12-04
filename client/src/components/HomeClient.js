"use client";

import Image from "next/image";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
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
          <Image
            src="/images/healthos-logo.png"
            alt=""
            width={160}
            height={119}
            loading="eager"
            className="h-7 w-auto shrink-0"
          />
          HealthOS
        </span>
      </div>
    );
  }

  return <Landing />;
}
