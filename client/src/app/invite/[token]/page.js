"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldAlert, UsersRound } from "lucide-react";
import { careCircleApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/lib/toast";
import BrandLogo from "@/components/BrandLogo";

export default function InviteAcceptPage({ params }) {
  const { token } = use(params);
  const { status } = useAuth();
  const { push } = useToast();
  const router = useRouter();
  const [invite, setInvite] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    careCircleApi
      .previewInvite(token)
      .then((res) => {
        if (!cancelled) setInvite(res.invite);
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || "Invite not found or expired.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleAccept = async () => {
    setAccepting(true);
    try {
      await careCircleApi.acceptInvite(token);
      push({ variant: "success", title: "Joined Care Circle", body: "You are now connected with your family member." });
      router.push("/family");
    } catch (err) {
      push({ variant: "emergency", title: "Could not join", body: err?.message || "Try again." });
    } finally {
      setAccepting(false);
    }
  };

  if (loading) {
    return <div className="mx-auto max-w-lg px-4 py-16 text-sm text-muted">Loading invitation…</div>;
  }

  if (error || !invite) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="rounded-2xl border border-border bg-surface p-8">
          <ShieldAlert className="mx-auto h-10 w-10 text-emergency" />
          <h1 className="mt-3 font-display text-xl font-bold">Invite Invalid or Expired</h1>
          <p className="mt-1 text-sm text-muted">{error}</p>
          <Link href="/dashboard" className="mt-5 inline-block rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white">
            Go to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-12">
      <div className="mb-5 flex items-center justify-center">
        <Link href="/" className="inline-flex items-center gap-2 font-display text-base font-bold text-text">
          <BrandLogo className="h-6 w-auto shrink-0 object-contain" />
          <span>
            Health<span className="text-primary">ORE</span>
          </span>
        </Link>
      </div>
      <div className="rounded-2xl border border-border bg-surface p-8 text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-family/10 text-family">
          <UsersRound className="h-6 w-6" />
        </span>
        <h1 className="mt-4 font-display text-2xl font-bold">Care Circle Invitation</h1>
        <p className="mt-2 text-sm text-muted">
          <b className="text-text">{invite.inviterName}</b> invited you to join their Family Care Circle as{" "}
          <b className="capitalize text-text">{invite.relation}</b>
          {invite.label ? ` (${invite.label})` : ""}.
        </p>

        {invite.accepted ? (
          <p className="mt-5 text-sm font-medium text-success">This invitation has already been accepted.</p>
        ) : status !== "authed" ? (
          <div className="mt-6 space-y-3">
            <p className="text-xs text-muted">Sign in or create a free HealthORE account to connect.</p>
            <Link
              href={`/login?next=/invite/${encodeURIComponent(token)}`}
              className="inline-block w-full rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white"
            >
              Sign in to Accept
            </Link>
          </div>
        ) : (
          <button
            type="button"
            disabled={accepting}
            onClick={handleAccept}
            className="mt-6 w-full rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60"
          >
            {accepting ? "Connecting…" : "Accept & Join Care Circle"}
          </button>
        )}
      </div>
    </div>
  );
}
