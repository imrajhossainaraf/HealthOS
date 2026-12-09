"use client";

import { Radio } from "lucide-react";
import NetworkAlerts from "@/components/NetworkAlerts";
import MapView from "@/components/MapView";
import { useBeaconContext } from "@/lib/beacon";
import { useLocation } from "@/lib/location";
import { PageHeader, PanelHeader, StatusBadge } from "@/components/ui/WorkspacePrimitives";

/**
 * Active Alerts — a dedicated, network-wide view of every live SOS. Shares the
 * beacon context with the Emergency page, so Respond actions and responder
 * status sync instantly between the two.
 */
export default function AlertsPage() {
  const { recentAlerts, connected } = useBeaconContext();
  const { coords, center } = useLocation();

  const withCoords = recentAlerts.filter((a) => typeof a.lat === "number");
  const markers = withCoords.map((a) => ({
    lat: a.lat,
    lng: a.lng,
    size: 11,
    color: a.responders?.length ? "#059669" : "emergency",
    popup: `SOS: ${a.victim} — ${a.reason}`,
  }));

  return (
    <div className="mx-auto max-w-[1120px] px-3.5 py-5 sm:px-6 sm:py-7">
      <PageHeader
        title="Live Network Alerts"
        meta={
          <StatusBadge tone={connected ? "emerald" : "neutral"} dot mono>
            {connected ? "Live" : "Offline"}
          </StatusBadge>
        }
        description="Real-time SOS emergencies across your community network. Tap Respond to notify the caller and nearby volunteers that help is on the way."
      />

      <section className="app-panel mt-5 p-4.5 sm:mt-6 sm:p-6">
        <PanelHeader
          icon={Radio}
          iconTone="purple"
          title="Live Incident Map (Google Maps)"
          subtitle="Green pins indicate responded alerts; crimson pins await nearest volunteer."
          action={
            <StatusBadge tone={recentAlerts.length > 0 ? "rose" : "blue"} dot mono>
              {recentAlerts.length} active
            </StatusBadge>
          }
        />
        <div className="h-[280px] overflow-hidden rounded-2xl border border-black/[0.08] sm:h-[340px] dark:border-white/[0.09]">
          <MapView you={coords} center={center} markers={markers} height="100%" />
        </div>
      </section>

      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-landing-headline text-[16.5px] font-semibold tracking-[-0.02em] text-zinc-950 dark:text-white">
            Last 6 Hours
          </h2>
          <StatusBadge tone="purple" mono>
            {recentAlerts.length} active
          </StatusBadge>
        </div>
        <NetworkAlerts limit={50} />
      </section>
    </div>
  );
}
