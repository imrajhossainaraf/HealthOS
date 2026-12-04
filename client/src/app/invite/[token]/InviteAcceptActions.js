"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
      <p className="mt-5 text-sm font-medium text-success">
        This invitation has already been accepted.
      </p>
    );
  }

  if (status !== "authed") {
    return (
      <div className="mt-6 space-y-3">
        <p className="text-xs text-muted">
          Sign in or create a free HealthORE account to connect.
        </p>
        <Link
          href={`/login?next=/invite/${encodeURIComponent(token)}`}
          className="inline-block w-full rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white"
        >
          Sign in to Accept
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
      className="mt-6 w-full rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60"
    >
      {accepting ? "Connecting…" : "Accept & Join Care Circle"}
    </button>
  );
}
