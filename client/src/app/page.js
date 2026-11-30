"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { HeartPulse } from "lucide-react";
import { useAuth } from "@/lib/auth";
import Landing from "@/components/Landing";

export default function Home() {
  const { status } = useAuth();
  const router = useRouter();

  // Signed-in users go straight to their dashboard; guests see the landing page.
  useEffect(() => {
    if (status === "authed") router.replace("/dashboard");
  }, [status, router]);

  if (status === "guest") return <Landing />;

  // loading, or authed and redirecting → brief splash.
  return (
    <div className="grid min-h-screen place-items-center text-primary">
      <span className="inline-flex animate-pulse items-center gap-2 font-display text-lg font-bold">
        <HeartPulse className="h-5 w-5" /> HealthOS
      </span>
    </div>
  );
}
