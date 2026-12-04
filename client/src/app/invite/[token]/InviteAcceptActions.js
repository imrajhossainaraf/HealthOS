"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, ChevronRight } from "lucide-react";
import { careCircleApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/lib/toast";

export default function InviteAcceptActions({ token, accepted }) {
  const { status } = useAuth();
  const { push } = useToast();
  const router = useRouter();
  const [accepting, setAccepting] = useState(false);

  if (accepted) {
    return (
      <p className="mt-5 inline-flex items-center gap-1.5 text-[13.5px] font-medium text-emerald-700 dark:text-emerald-400">
        <CheckCircle2 className="h-4 w-4" />
        <span>This invitation has already been accepted.</span>
      </p>
    );
  }

  if (status !== "authed") {
    return (
      <div className="mt-6 space-y-3">
        <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
          Sign in or create a free HealthORE account to connect.
        </p>
        <Link
          href={`/login?next=/invite/${encodeURIComponent(token)}`}
          className="app-btn-primary w-full px-5 py-3 text-[13.5px]"
        >
          <span>Sign in to Accept</span>
          <ChevronRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  const handleAccept = async () => {
    setAccepting(true);
    try {
      await careCircleApi.acceptInvite(token);
      push({
        variant: "success",
        title: "Joined Care Circle",
        body: "You are now connected with your family member.",
      });
      router.push("/family");
    } catch (err) {
      push({
        variant: "emergency",
        title: "Could not join",
        body: err?.message || "Try again.",
      });
    } finally {
      setAccepting(false);
    }
  };

  return (
    <button
      type="button"
      disabled={accepting}
      onClick={handleAccept}
      className="app-btn-primary mt-6 w-full px-5 py-3 text-[13.5px]"
    >
      <span>{accepting ? "Connecting…" : "Accept & Join Care Circle"}</span>
      {!accepting && <ChevronRight className="h-4 w-4" />}
    </button>
  );
}
