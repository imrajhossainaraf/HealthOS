"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { Copy, Droplet, HeartHandshake, MapPin, Phone, ShieldAlert } from "lucide-react";
import { bloodRequestApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/lib/toast";
import BrandLogo from "@/components/BrandLogo";

export default function BloodShareCardPage({ params }) {
  const { id } = use(params);
  const { status } = useAuth();
  const { push } = useToast();
  const [reqData, setReqData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [pledging, setPledging] = useState(false);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    bloodRequestApi
      .getPublic(id)
      .then((res) => {
        if (!cancelled) setReqData(res.request);
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || "Blood request not found.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const pledge = async () => {
    setPledging(true);
    try {
      const res = await bloodRequestApi.pledge(id, {});
      setReqData(res.request);
      push({ variant: "success", title: "Pledge recorded", body: "Please call the attendant using the number below." });
    } catch (err) {
      push({ variant: "emergency", title: "Could not pledge", body: err?.message || "Try again." });
    } finally {
      setPledging(false);
    }
  };

  if (loading) {
    return <div className="mx-auto max-w-lg px-4 py-16 text-sm text-muted">Loading blood request…</div>;
  }

  if (error || !reqData) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="rounded-2xl border border-border bg-surface p-8">
          <ShieldAlert className="mx-auto h-10 w-10 text-emergency" />
          <h1 className="mt-3 font-display text-xl font-bold">Request Unavailable</h1>
          <p className="mt-1 text-sm text-muted">{error}</p>
          <Link href="/community" className="mt-5 inline-block rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white">
            Open Blood Network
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
      <div className="rounded-2xl border border-emergency/30 bg-surface p-6">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-emergency/10 px-2.5 py-0.5 text-[11px] font-bold uppercase text-emergency">
              <Droplet className="h-3 w-3" /> {reqData.urgency} · {reqData.status}
            </span>
            <h1 className="mt-2 font-display text-2xl font-bold text-text">
              {reqData.bloodGroup} Blood Needed
            </h1>
            <p className="text-sm text-muted">
              {reqData.unitsNeeded} unit{reqData.unitsNeeded > 1 ? "s" : ""} for {reqData.patientName}
            </p>
          </div>
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-emergency font-display text-2xl font-extrabold text-white">
            {reqData.bloodGroup}
          </span>
        </div>

        <div className="mt-4 space-y-2.5 text-sm">
          <p className="flex items-center gap-2 text-text">
            <MapPin className="h-4 w-4 text-primary" />
            <span>
              <b>{reqData.hospitalName}</b> · {reqData.area}
            </span>
          </p>
          <p className="text-xs text-muted">
            <b className="text-text">Compatible Donor Groups:</b> {(reqData.compatibleGroups || []).join(", ")}
          </p>
          {reqData.notes && <p className="rounded-lg bg-base p-3 text-xs text-muted">{reqData.notes}</p>}
        </div>

        <div className="mt-6 flex flex-col gap-2.5">
          <a
            href={`tel:${reqData.contactPhone}`}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emergency px-4 py-3 text-sm font-semibold text-white"
          >
            <Phone className="h-4 w-4" /> Call Attendant: {reqData.contactPhone}
          </a>

          {reqData.status === "open" &&
            (status === "authed" ? (
              <button
                type="button"
                disabled={pledging || reqData.userPledged}
                onClick={pledge}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-primary bg-primary/10 px-4 py-2.5 text-sm font-semibold text-primary disabled:opacity-60"
              >
                <HeartHandshake className="h-4 w-4" />
                {reqData.userPledged ? "You Pledged to Donate" : pledging ? "Pledging…" : "Pledge to Donate"}
              </button>
            ) : (
              <Link
                href={`/login?next=/blood/${encodeURIComponent(id)}`}
                className="inline-flex items-center justify-center rounded-xl border border-border bg-base px-4 py-2.5 text-xs font-semibold text-text"
              >
                Sign in to Pledge ({reqData.pledgesCount} pledged so far)
              </Link>
            ))}

          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(window.location.href);
              push({ variant: "success", title: "Link copied", body: "Share this urgent blood card." });
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-base px-4 py-2 text-xs font-medium text-muted hover:text-text"
          >
            <Copy className="h-3.5 w-3.5" /> Copy Shareable Link
          </button>
        </div>
      </div>
    </div>
  );
}
