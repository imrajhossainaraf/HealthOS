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
      <a href={`tel:${reqData.contactPhone}`} className="app-btn-danger w-full px-5 py-3 text-[13.5px]">
        <Phone className="h-4 w-4" />
        <span>
          Call Attendant: <span className="app-mono">{reqData.contactPhone}</span>
        </span>
      </a>

      {reqData.status === "open" &&
        (status === "authed" ? (
          <button
            type="button"
            disabled={pledging || reqData.userPledged}
            onClick={pledge}
            className="app-btn-primary w-full px-5 py-2.5 text-[13px]"
          >
            <HeartHandshake className="h-4 w-4" />
            <span>
              {reqData.userPledged
                ? "You Pledged to Donate"
                : pledging
                ? "Pledging…"
                : "Pledge to Donate"}
            </span>
          </button>
        ) : (
          <Link
            href={`/login?next=/blood/${encodeURIComponent(id)}`}
            className="app-btn-primary w-full px-5 py-2.5 text-[13px]"
          >
            Sign in to Pledge ({reqData.pledgesCount} pledged so far)
          </Link>
        ))}

      <button
        type="button"
        onClick={() => {
          navigator.clipboard?.writeText(window.location.href).catch(() => {});
          push({
            variant: "success",
            title: "Link copied",
            body: "Share this urgent blood card.",
          });
        }}
        className="app-btn-secondary w-full px-4 py-2 text-[12.5px]"
      >
        <Copy className="h-3.5 w-3.5" />
        <span>Copy Shareable Link</span>
      </button>
    </div>
  );
}
