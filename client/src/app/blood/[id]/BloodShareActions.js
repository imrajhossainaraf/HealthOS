"use client";

import { useState } from "react";
import Link from "next/link";
import { Copy, HeartHandshake, Phone } from "lucide-react";
import { bloodRequestApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/lib/toast";

export default function BloodShareActions({ id, initialRequest }) {
  const { status } = useAuth();
  const { push } = useToast();
  const [reqData, setReqData] = useState(initialRequest);
  const [pledging, setPledging] = useState(false);

  const pledge = async () => {
    setPledging(true);
    try {
      const res = await bloodRequestApi.pledge(id, {});
      setReqData(res.request);
      push({
        variant: "success",
        title: "Pledge recorded",
        body: "Please call the attendant using the number below.",
      });
    } catch (err) {
      push({
        variant: "emergency",
        title: "Could not pledge",
        body: err?.message || "Try again.",
      });
    } finally {
      setPledging(false);
    }
  };

  return (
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
            {reqData.userPledged
              ? "You Pledged to Donate"
              : pledging
              ? "Pledging…"
              : "Pledge to Donate"}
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
          push({
            variant: "success",
            title: "Link copied",
            body: "Share this urgent blood card.",
          });
        }}
        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-base px-4 py-2 text-xs font-medium text-muted hover:text-text"
      >
        <Copy className="h-3.5 w-3.5" /> Copy Shareable Link
      </button>
    </div>
  );
}
