"use client";

import { CheckCircle2, MapPin, Radio, Siren, Users } from "lucide-react";
import { useBeaconContext } from "@/lib/beacon";
import { useLocation } from "@/lib/location";
import { useAuth } from "@/lib/auth";
import { distanceKm } from "@/lib/geo";
import { EmptyState, StatusBadge } from "@/components/ui/WorkspacePrimitives";

/**
 * Live list of active network SOS alerts with Respond + Map actions.
 * Never displays raw responder email addresses.
 */
export default function NetworkAlerts({
  limit = 20,
  emptyText = "No active emergencies right now. When anyone in the network escalates an SOS, it appears here.",
}) {
  const { recentAlerts, respond } = useBeaconContext();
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
        const iResponded = Boolean(
          user?.id && responders.some((r) => r.userId && r.userId === user.id)
        );

        return (
          <li
            key={a.id || a.createdAt}
            className={`app-panel flex flex-col gap-3 p-4 transition-colors ${
              responded
                ? "border-blue-500/25 dark:border-blue-400/25"
                : "border-rose-500/30 dark:border-rose-400/30"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <span
                  className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl border ${
                    responded
                      ? "border-blue-500/20 bg-blue-500/[0.08] text-blue-600 dark:border-blue-400/25 dark:bg-blue-500/[0.12] dark:text-blue-400"
                      : "border-rose-500/25 bg-rose-500/[0.09] text-rose-600 dark:border-rose-400/25 dark:bg-rose-500/[0.13] dark:text-rose-400"
                  }`}
                >
                  {responded ? (
                    <CheckCircle2 className="h-4.5 w-4.5" strokeWidth={1.9} />
                  ) : (
                    <Siren className="h-4.5 w-4.5" strokeWidth={1.9} />
                  )}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-landing-headline text-[14.5px] font-semibold text-slate-950 dark:text-white">
                      {a.victim}
                    </p>
                    <StatusBadge tone={responded ? "emerald" : "rose"}>
                      {a.reason}
                    </StatusBadge>
                  </div>
                  <p className="app-mono mt-0.5 text-[11.5px] text-slate-500 dark:text-slate-400">
                    {where} · {timeAgo(a.createdAt)}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {a.id && !iResponded && (
                  <button
                    type="button"
                    onClick={() => respond(a.id)}
                    className="app-btn-emerald px-3.5 py-1.5 text-[12px]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Respond</span>
                  </button>
                )}
                {typeof a.lat === "number" && (
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${a.lat}&mlon=${a.lng}#map=15/${a.lat}/${a.lng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="app-btn-danger-soft px-3.5 py-1.5 text-[12px]"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    <span>Open map</span>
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
