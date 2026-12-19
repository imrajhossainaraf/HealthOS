"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Crosshair,
  Maximize2,
  Minimize2,
  Play,
  Radio,
  RotateCcw,
  ShieldAlert,
  Siren,
  Square,
  Users,
} from "lucide-react";
import NetworkAlerts from "@/components/NetworkAlerts";
import MapView from "@/components/MapView";
import { useBeaconContext } from "@/lib/beacon";
import { useLocation } from "@/lib/location";
import { estimateResponderEta, getResponderStatusMeta } from "@/lib/responderTracking";
import {
  MetricTile,
  PageHeader,
  PanelHeader,
  SpecularTopLine,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";

// Purely client-side demo scenario for educational fair booths when indoor GPS is weak.
// Never writes fake alerts to MongoDB or Pusher.
const DEMO_CENTER = { lat: 22.9765, lng: 91.0972 }; // Sonaimuri, Noakhali
const DEMO_STEPS = 24;

function buildDemoDrill(step) {
  const t = Math.min(1, Math.max(0, step / DEMO_STEPS));
  const lerp = (a, b, f) => a + (b - a) * f;

  const r1Start = { lat: DEMO_CENTER.lat + 0.0115, lng: DEMO_CENTER.lng - 0.0135 };
  const r2Start = { lat: DEMO_CENTER.lat - 0.0085, lng: DEMO_CENTER.lng + 0.012 };

  const t1 = Math.min(1, t * 1.15);
  const t2 = Math.min(1, Math.max(0, t - 0.08) * 1.02);

  const status1 = t1 >= 1 ? "assisting" : t1 >= 0.9 ? "arrived" : "en_route";
  const status2 = t2 >= 0.98 ? "arrived" : "en_route";

  return {
    id: "demo-drill-1",
    victim: "Fair Drill · Booth Patient",
    reason: "Chest Pain (Simulated Drill)",
    area: "Sonaimuri Fair Venue",
    lat: DEMO_CENTER.lat,
    lng: DEMO_CENTER.lng,
    stage: 3,
    status: "active",
    demo: true,
    createdAt: new Date(Date.now() - Math.max(1, step) * 2000).toISOString(),
    responders: [
      {
        userId: "demo-r1",
        name: "Dr. Rafiq (Volunteer)",
        status: status1,
        lat: lerp(r1Start.lat, DEMO_CENTER.lat + 0.0002, t1),
        lng: lerp(r1Start.lng, DEMO_CENTER.lng - 0.0002, t1),
        speed: status1 === "en_route" ? 7.5 : 0,
        locationUpdatedAt: new Date().toISOString(),
      },
      {
        userId: "demo-r2",
        name: "Amina (First-Aid Team)",
        status: status2,
        lat: lerp(r2Start.lat, DEMO_CENTER.lat - 0.00025, t2),
        lng: lerp(r2Start.lng, DEMO_CENTER.lng + 0.00025, t2),
        speed: status2 === "en_route" ? 5.2 : 0,
        locationUpdatedAt: new Date().toISOString(),
      },
    ],
  };
}

/**
 * Live Network Alerts & Fair Command Wall (/alerts).
 * Shows real-time SOS beacons, live moving responders, connecting route lines,
 * and an optional client-only Fair Demo Simulation toggle for booth presentations.
 */
export default function AlertsPage() {
  const { recentAlerts, onlineVolunteers, connected } = useBeaconContext();
  const { coords, center } = useLocation();

  const [commandWall, setCommandWall] = useState(false);
  const [demoMode, setDemoMode] = useState(false);
  const [demoStep, setDemoStep] = useState(0);
  const [focusCoords, setFocusCoords] = useState(null);

  useEffect(() => {
    if (!demoMode) return;
    const timer = setInterval(() => {
      setDemoStep((s) => (s >= DEMO_STEPS ? DEMO_STEPS : s + 1));
    }, 1200);
    return () => clearInterval(timer);
  }, [demoMode]);

  const demoAlert = useMemo(
    () => (demoMode ? buildDemoDrill(demoStep) : null),
    [demoMode, demoStep]
  );

  const displayedAlerts = useMemo(() => {
    if (demoMode && demoAlert) return [demoAlert, ...recentAlerts];
    return recentAlerts;
  }, [demoMode, demoAlert, recentAlerts]);

  const { markers, polylines, responderRows, trackingCount } = useMemo(() => {
    const markerList = [];
    const lineList = [];
    const rows = [];
    let liveResponderPins = 0;

    for (const alert of displayedAlerts) {
      const hasVictimCoords = typeof alert.lat === "number" && typeof alert.lng === "number";
      const responders = Array.isArray(alert.responders) ? alert.responders : [];

      if (hasVictimCoords) {
        markerList.push({
          id: `victim-${alert.id}`,
          lat: alert.lat,
          lng: alert.lng,
          size: 13,
          color: "emergency",
          popup: `${alert.demo ? "[DEMO] " : "SOS: "}${alert.victim} — ${alert.reason}`,
          href: alert.demo ? undefined : `/emergency/${alert.id}`,
        });
      }

      for (const [idx, r] of responders.entries()) {
        const hasRespCoords = typeof r.lat === "number" && typeof r.lng === "number";
        const meta = getResponderStatusMeta(r.status);
        const eta =
          hasRespCoords && hasVictimCoords
            ? estimateResponderEta(r, [alert.lat, alert.lng], r.speed)
            : null;

        if (hasRespCoords) {
          liveResponderPins += 1;
          markerList.push({
            id: `resp-${alert.id}-${r.userId || idx}`,
            lat: r.lat,
            lng: r.lng,
            size: 11,
            color: "responder",
            popup: `${alert.demo ? "[DEMO] " : ""}${r.name || "Responder"} · ${meta.label}${
              eta ? ` (${eta.distanceLabel} · ${eta.etaLabel})` : ""
            }`,
          });

          if (hasVictimCoords) {
            lineList.push({
              id: `route-${alert.id}-${r.userId || idx}`,
              points: [
                [r.lat, r.lng],
                [alert.lat, alert.lng],
              ],
              color: r.status === "assisting" ? "#7c3aed" : "#059669",
              dashed: !r.status || r.status === "en_route",
              weight: r.status === "arrived" ? 4 : 3,
            });
          }
        }

        rows.push({
          key: `${alert.id}-${r.userId || idx}`,
          alertId: alert.id,
          alertVictim: alert.victim,
          demo: Boolean(alert.demo),
          name: r.name || "Responder",
          statusMeta: meta,
          eta,
          lat: r.lat,
          lng: r.lng,
          updatedAt: r.locationUpdatedAt || r.at,
        });
      }
    }

    return {
      markers: markerList,
      polylines: lineList,
      responderRows: rows,
      trackingCount: liveResponderPins,
    };
  }, [displayedAlerts]);

  const mapCenter =
    focusCoords ||
    (demoMode ? [DEMO_CENTER.lat, DEMO_CENTER.lng] : center);

  const toggleDemo = () => {
    setFocusCoords(null);
    setDemoStep(0);
    setDemoMode((v) => !v);
  };

  return (
    <div
      className={`mx-auto px-3.5 py-5 sm:px-6 sm:py-7 ${
        commandWall ? "max-w-[1600px]" : "max-w-[1240px]"
      }`}
    >
      <PageHeader
        title="Live Emergency Command Radar"
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={connected ? "emerald" : "neutral"} dot mono>
              {connected ? "Pusher Live" : "Offline"}
            </StatusBadge>
            {demoMode && (
              <StatusBadge tone="amber" dot>
                Demo Simulation Only
              </StatusBadge>
            )}
          </div>
        }
        description="Real-time SOS beacons, live moving responder pins, connecting ETA routes, and a booth-ready Command Wall."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleDemo}
              className={
                demoMode
                  ? "app-btn-danger-soft px-3.5 py-2 text-[12px]"
                  : "app-btn-secondary px-3.5 py-2 text-[12px]"
              }
            >
              {demoMode ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />}
              <span>{demoMode ? "Stop Demo Drill" : "Fair Demo Simulation"}</span>
            </button>
            {demoMode && (
              <button
                type="button"
                onClick={() => setDemoStep(0)}
                className="app-btn-secondary px-3 py-2 text-[12px]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setCommandWall((v) => !v)}
              className="app-btn-primary px-3.5 py-2 text-[12px]"
            >
              {commandWall ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              <span>{commandWall ? "Exit Wall" : "Command Wall"}</span>
            </button>
          </div>
        }
      />

      {demoMode && (
        <div className="app-panel mt-4 flex flex-wrap items-center justify-between gap-2 border-amber-500/35 bg-amber-500/[0.06] px-4 py-3 text-[12.5px] text-amber-900 dark:text-amber-200">
          <span className="inline-flex items-center gap-2 font-medium">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>
              Simulated Fair Drill running locally on this screen (step {demoStep}/{DEMO_STEPS}). No real SOS alerts or database records are created.
            </span>
          </span>
          <span className="app-mono text-[11px]">
            {demoStep >= DEMO_STEPS ? "All responders arrived" : "Streaming simulated GPS…"}
          </span>
        </div>
      )}

      {/* Telemetry KPI Strip */}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MetricTile
          label="Active SOS"
          value={recentAlerts.length}
          hint={demoMode ? "+1 demo drill on map" : "Live incidents"}
          tone={recentAlerts.length > 0 ? "rose" : "neutral"}
          icon={Siren}
        />
        <MetricTile
          label="Tracking Responders"
          value={trackingCount}
          hint="Moving GPS pins"
          tone={trackingCount > 0 ? "emerald" : "neutral"}
          icon={Radio}
        />
        <MetricTile
          label="Online Volunteers"
          value={onlineVolunteers.length}
          hint="Standby nearby"
          tone="blue"
          icon={Users}
        />
        <MetricTile
          label="Realtime Link"
          value={connected ? "LIVE" : "POLL"}
          hint="Pusher Channels"
          tone={connected ? "emerald" : "amber"}
          icon={Activity}
        />
      </div>

      {/* Map + Live Responder Telemetry Grid */}
      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="app-panel-elevated relative overflow-hidden p-4.5 sm:p-5 lg:col-span-8">
          <SpecularTopLine tone={recentAlerts.length > 0 ? "rose" : "blue"} />
          <PanelHeader
            icon={Radio}
            iconTone="purple"
            title="Live Incident & Responder Radar"
            subtitle="Crimson pins = active SOS callers · Emerald pins = moving responders · Dashed lines = en route."
            action={
              focusCoords ? (
                <button
                  type="button"
                  onClick={() => setFocusCoords(null)}
                  className="app-btn-secondary px-2.5 py-1 text-[11.5px]"
                >
                  Recenter
                </button>
              ) : (
                <StatusBadge tone={displayedAlerts.length > 0 ? "rose" : "blue"} dot mono>
                  {displayedAlerts.length} on radar
                </StatusBadge>
              )
            }
          />
          <div
            className={`overflow-hidden rounded-2xl border border-black/[0.08] dark:border-white/[0.09] ${
              commandWall ? "h-[460px] sm:h-[580px]" : "h-[320px] sm:h-[410px]"
            }`}
          >
            <MapView
              you={demoMode ? null : coords}
              center={mapCenter}
              focus={focusCoords}
              markers={markers}
              polylines={polylines}
              zoom={demoMode ? 14 : 13}
              height="100%"
            />
          </div>
        </section>

        <section className="app-panel p-4.5 sm:p-5 lg:col-span-4">
          <PanelHeader
            icon={Users}
            iconTone="emerald"
            title="Live Responder Telemetry"
            subtitle="Real-time distance, ETA, and arrival status."
            action={
              <StatusBadge tone={responderRows.length > 0 ? "emerald" : "neutral"} mono>
                {responderRows.length}
              </StatusBadge>
            }
          />

          {responderRows.length === 0 ? (
            <div className="app-inset p-4 text-[12.5px] text-zinc-500 dark:text-zinc-400">
              <p className="font-medium text-zinc-700 dark:text-zinc-200">
                No responders currently moving
              </p>
              <p className="mt-1">
                When someone accepts an active SOS, their live GPS pin and ETA stream here automatically — or press{" "}
                <strong className="font-semibold">Fair Demo Simulation</strong> above for a live booth drill.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {responderRows.map((row) => (
                <li key={row.key} className="app-inset p-3 text-[12.5px]">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-zinc-950 dark:text-white">
                        {row.name}
                      </p>
                      <p className="truncate text-[11.5px] text-zinc-500 dark:text-zinc-400">
                        {row.demo ? "[Demo] " : ""}
                        {row.alertVictim}
                      </p>
                    </div>
                    <StatusBadge
                      tone={row.statusMeta.tone}
                      dot={row.statusMeta.status === "en_route"}
                    >
                      {row.statusMeta.label}
                    </StatusBadge>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <span className="app-mono text-[11.5px] font-semibold text-emerald-700 dark:text-emerald-400">
                      {row.eta
                        ? `${row.eta.distanceLabel} · ${row.eta.etaLabel}`
                        : "Awaiting GPS…"}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {typeof row.lat === "number" && typeof row.lng === "number" && (
                        <button
                          type="button"
                          onClick={() => setFocusCoords([row.lat, row.lng])}
                          className="app-btn-secondary px-2 py-1 text-[11px]"
                        >
                          <Crosshair className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                          <span>Track</span>
                        </button>
                      )}
                      {!row.demo && (
                        <Link
                          href={`/emergency/${row.alertId}`}
                          className="app-btn-secondary px-2 py-1 text-[11px]"
                        >
                          Open
                        </Link>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-landing-headline text-[16.5px] font-semibold tracking-[-0.02em] text-zinc-950 dark:text-white">
            Active Network Alerts (Last 6 Hours)
          </h2>
          <StatusBadge tone="purple" mono>
            {recentAlerts.length} live
          </StatusBadge>
        </div>
        <NetworkAlerts limit={50} />
      </section>
    </div>
  );
}
