"use client";

import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Droplet,
  ExternalLink,
  MapPin,
  Radio,
  Siren,
  Users,
  XCircle,
} from "lucide-react";
import { useBeaconContext } from "@/lib/beacon";
import { useLocation } from "@/lib/location";
import { useAuth } from "@/lib/auth";
import { distanceKm } from "@/lib/geo";
import { googleMapsPinUrl } from "@/lib/maps";
import { EmptyState, StatusBadge } from "@/components/ui/WorkspacePrimitives";

/**
 * Live list of active network SOS alerts with role-enforced actions:
 * - SOS Creator sees "SOS Ongoing (Your Alert)" + Cancel SOS + Details (NEVER Respond).
 * - Eligible Responders see medical summary, Google Maps live location, Details, and Respond.
 * - Cancelled alerts cannot be responded to.
 */
export default function NetworkAlerts({
  limit = 20,
  emptyText = "No active emergencies right now. When anyone in your family or community triggers an SOS, it appears here.",
}) {
  const { recentAlerts, respond, cancel } = useBeaconContext();
  const { coords } = useLocation();
  const { user } = useAuth();

  if (!recentAlerts.length) {
    return (
      <EmptyState
        icon={Radio}
        iconTone="purple"
        title="All clear across the network"
        description={emptyText}
      />
    );
  }

  return (
    <ul className="space-y-3">
      {recentAlerts.slice(0, limit).map((a) => {
        const where =
          coords && typeof a.lat === "number"
            ? `${distanceKm([coords.lat, coords.lng], [a.lat, a.lng]).toFixed(1)} km away`
            : a.area || "Location not shared";
        const responders = a.responders || [];
        const responded = responders.length > 0;
        const isOwner = Boolean(user?.id && a.userId && a.userId === user.id);
        const isCancelled = a.status === "cancelled";
        const iResponded = Boolean(
          user?.id && responders.some((r) => r.userId && r.userId === user.id)
        );
        const gMapsUrl = googleMapsPinUrl(a.lat, a.lng);
        const snap = a.medicalSnapshot || null;
        const bloodGroup = snap?.medical?.bloodGroup || "";
        const allergies = snap?.medical?.allergies || [];
        const warnings = snap?.safety?.criticalWarnings || [];

        return (
          <li
            key={a.id || a.createdAt}
            className={`app-panel flex flex-col gap-3 p-4 transition-colors ${
              isCancelled
                ? "border-slate-300/60 opacity-75 dark:border-slate-700"
                : responded
                ? "border-blue-500/25 dark:border-blue-400/25"
                : "border-rose-500/30 dark:border-rose-400/30"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                {snap?.identity?.photoDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={snap.identity.photoDataUrl}
                    alt={a.victim}
                    className="mt-0.5 h-10 w-10 shrink-0 rounded-xl border border-rose-500/25 object-cover"
                  />
                ) : (
                  <span
                    className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl border ${
                      isCancelled
                        ? "border-zinc-500/20 bg-zinc-500/[0.08] text-zinc-500"
                        : responded
                        ? "border-blue-500/20 bg-blue-500/[0.08] text-blue-600 dark:border-blue-400/25 dark:bg-blue-500/[0.12] dark:text-blue-400"
                        : "border-rose-500/25 bg-rose-500/[0.09] text-rose-600 dark:border-rose-400/25 dark:bg-rose-500/[0.13] dark:text-rose-400"
                    }`}
                  >
                    {isCancelled ? (
                      <XCircle className="h-4.5 w-4.5" strokeWidth={1.9} />
                    ) : responded ? (
                      <CheckCircle2 className="h-4.5 w-4.5" strokeWidth={1.9} />
                    ) : (
                      <Siren className="h-4.5 w-4.5" strokeWidth={1.9} />
                    )}
                  </span>
                )}

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-landing-headline text-[14.5px] font-semibold text-slate-950 dark:text-white">
                      {a.victim}
                      {snap?.identity?.age != null && (
                        <span className="ml-1.5 text-[12px] font-normal text-slate-500 dark:text-slate-400">
                          ({snap.identity.age}y)
                        </span>
                      )}
                    </p>
                    {isCancelled ? (
                      <StatusBadge tone="neutral">Cancelled</StatusBadge>
                    ) : isOwner ? (
                      <StatusBadge tone="rose" dot>
                        SOS Ongoing · Your Alert
                      </StatusBadge>
                    ) : (
                      <StatusBadge tone={responded ? "emerald" : "rose"}>
                        {a.reason}
                      </StatusBadge>
                    )}
                    {bloodGroup && (
                      <StatusBadge tone="rose" mono>
                        <Droplet className="h-3 w-3" /> {bloodGroup}
                      </StatusBadge>
                    )}
                  </div>
                  <p className="app-mono mt-0.5 text-[11.5px] text-slate-500 dark:text-slate-400">
                    {where} · {timeAgo(a.createdAt)}
                    {a.locationUpdatedAt && a.locationUpdatedAt !== a.createdAt
                      ? ` · GPS updated ${timeAgo(a.locationUpdatedAt)}`
                      : ""}
                  </p>
                  {(warnings.length > 0 || allergies.length > 0) && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11.5px]">
                      {warnings.slice(0, 2).map((w, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 rounded-md bg-amber-500/12 px-2 py-0.5 font-medium text-amber-800 dark:text-amber-200"
                        >
                          <AlertTriangle className="h-3 w-3 shrink-0" />
                          {w}
                        </span>
                      ))}
                      {allergies.length > 0 && (
                        <span className="rounded-md bg-rose-500/10 px-2 py-0.5 font-medium text-rose-700 dark:text-rose-300">
                          Allergies: {allergies.slice(0, 3).join(", ")}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {a.id && (
                  <Link
                    href={`/emergency/${a.id}`}
                    className="app-btn-secondary px-3 py-1.5 text-[12px]"
                  >
                    <span>SOS Details</span>
                  </Link>
                )}

                {isOwner && !isCancelled ? (
                  <button
                    type="button"
                    onClick={() => cancel(a.id)}
                    className="app-btn-danger-soft px-3.5 py-1.5 text-[12px]"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    <span>Cancel SOS</span>
                  </button>
                ) : !isOwner && !isCancelled && a.id && !iResponded ? (
                  <button
                    type="button"
                    onClick={() => respond(a.id)}
                    className="app-btn-emerald px-3.5 py-1.5 text-[12px]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Respond</span>
                  </button>
                ) : null}

                {gMapsUrl && (
                  <a
                    href={gMapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="app-btn-blue px-3 py-1.5 text-[12px]"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    <span>Google Maps</span>
                    <ExternalLink className="h-3 w-3 opacity-75" />
                  </a>
                )}
              </div>
            </div>

            {responded && (
              <div className="app-inset flex items-center gap-2 px-3 py-2 text-[12px] font-medium text-blue-700 dark:text-blue-300">
                <Users className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {responders.length} responding —{" "}
                  {responders.map((r) => r.name || "Responder").join(", ")}
                </span>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function timeAgo(iso) {
  if (!iso) return "just now";
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  return `${h}h ago`;
}
