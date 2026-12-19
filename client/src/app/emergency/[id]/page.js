"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Crosshair,
  Droplet,
  ExternalLink,
  HeartPulse,
  MapPin,
  Navigation,
  Phone,
  PhoneCall,
  Radio,
  ShieldAlert,
  Users,
  XCircle,
} from "lucide-react";
import { sosApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useBeaconContext } from "@/lib/beacon";
import { useLocation } from "@/lib/location";
import { useToast } from "@/lib/toast";
import { googleMapsDirectionsUrl, googleMapsPinUrl } from "@/lib/maps";
import {
  RESPONDER_STATUS_META,
  estimateResponderEta,
  getResponderStatusMeta,
} from "@/lib/responderTracking";
import MapView from "@/components/MapView";
import {
  PageHeader,
  PanelHeader,
  SpecularTopLine,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";

/**
 * Dedicated SOS Details screen (/emergency/[id]):
 * - Displays live Google Maps location (tracks live updates via Pusher/polling).
 * - Displays complete privacy-scoped Medical & Personal Snapshot (identity, photo,
 *   age, blood group, allergies, chronic conditions, critical medical warnings,
 *   emergency contacts & family circle).
 * - Enforces role separation: creator sees ONLY Cancel SOS; authorized responders
 *   can Respond while status === "active" and never once cancelled.
 */
export default function SosDetailsPage() {
  const params = useParams();
  const id = typeof params?.id === "string" ? params.id : "";
  const { user, status: authStatus } = useAuth();
  const { recentAlerts, myActiveAlert, respond, cancel, updateResponderStatus } = useBeaconContext();
  const { coords } = useLocation();
  const { push } = useToast();

  const [alert, setAlert] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusBusy, setStatusBusy] = useState("");
  const [focusCoords, setFocusCoords] = useState(null);

  const loadAlert = useCallback(async () => {
    if (!id || authStatus !== "authed") return;
    try {
      const res = await sosApi.getById(id);
      setAlert(res.alert || null);
      setError("");
    } catch (err) {
      setError(err?.message || "Could not load SOS details.");
    } finally {
      setLoading(false);
    }
  }, [id, authStatus]);

  useEffect(() => {
    if (!id || authStatus !== "authed") return;
    let cancelled = false;
    sosApi
      .getById(id)
      .then((res) => {
        if (!cancelled) {
          setAlert(res.alert || null);
          setError("");
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || "Could not load SOS details.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id, authStatus]);

  // Keep live location, responders, and status synced with realtime BeaconContext updates
  const liveMatch =
    (myActiveAlert?.id === id ? myActiveAlert : null) ||
    recentAlerts.find((a) => a.id === id) ||
    null;

  // Periodically refresh while active to stay synced even when Pusher is unconfigured
  useEffect(() => {
    if (!id || authStatus !== "authed" || alert?.status === "cancelled") return;
    const timer = setInterval(loadAlert, 10_000);
    return () => clearInterval(timer);
  }, [id, authStatus, alert?.status, loadAlert]);

  const current = liveMatch
    ? {
        ...alert,
        ...liveMatch,
        medicalSnapshot: liveMatch.medicalSnapshot || alert?.medicalSnapshot || null,
      }
    : alert;

  const isOwner = Boolean(user?.id && current?.userId && current.userId === user.id);
  const isCancelled = current?.status === "cancelled";
  const responders = current?.responders || [];
  const iResponded = Boolean(
    user?.id && responders.some((r) => r.userId && r.userId === user.id)
  );
  const canRespond = !isOwner && !isCancelled && !iResponded;

  const handleRespond = async () => {
    if (!canRespond || !current?.id) return;
    setBusy(true);
    try {
      const res = await respond(current.id);
      if (res?.ok !== false) {
        await loadAlert();
        push({
          variant: "success",
          title: "Response confirmed",
          body: `${current.victim} has been notified that you are on the way.`,
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResponderStatus = async (nextStatus) => {
    if (!current?.id || !iResponded || isCancelled) return;
    setStatusBusy(nextStatus);
    try {
      const res = await updateResponderStatus(current.id, nextStatus);
      if (res?.ok !== false) {
        const meta = getResponderStatusMeta(nextStatus);
        push({
          variant: "success",
          title: `Status: ${meta.label}`,
          body: "The caller and Command Radar have been updated live.",
        });
      }
    } finally {
      setStatusBusy("");
    }
  };

  const myResponderRecord =
    (user?.id && responders.find((r) => r.userId && r.userId === user.id)) || null;

  const handleCancel = async () => {
    if (!isOwner || isCancelled || !current?.id) return;
    setBusy(true);
    try {
      await cancel(current.id);
      await loadAlert();
      push({
        variant: "success",
        title: "SOS Cancelled",
        body: "Emergency marked as Cancelled and all recipients have been notified.",
      });
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1160px] space-y-5 px-4 py-8 sm:px-6">
        <div className="h-14 w-64 animate-pulse rounded-2xl bg-slate-950/[0.06] dark:bg-white/[0.06]" />
        <div className="app-panel h-80 animate-pulse" />
      </div>
    );
  }

  if (error || !current) {
    return (
      <div className="mx-auto max-w-[760px] px-4 py-12 sm:px-6">
        <div className="app-panel-elevated p-8 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-500" />
          <h1 className="mt-3 font-landing-headline text-[20px] font-semibold text-zinc-950 dark:text-white">
            SOS Alert Unavailable
          </h1>
          <p className="mt-1 text-[13.5px] text-zinc-500 dark:text-zinc-400">
            {error || "This emergency alert does not exist or you do not have permission to view it."}
          </p>
          <Link href="/emergency" className="app-btn-primary mt-5 px-5 py-2.5 text-[13px]">
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Emergency Console</span>
          </Link>
        </div>
      </div>
    );
  }

  const snap = current.medicalSnapshot || {};
  const identity = snap.identity || {};
  const medical = snap.medical || {};
  const history = snap.medicalHistory || {};
  const safety = snap.safety || {};
  const contacts = snap.contacts || {};

  const hasCoords = typeof current.lat === "number" && typeof current.lng === "number";
  const gMapsPin = googleMapsPinUrl(current.lat, current.lng);
  const gMapsDirs = googleMapsDirectionsUrl(current.lat, current.lng, current.area);
  const victimCoords = hasCoords ? [current.lat, current.lng] : null;

  const victimMarkers = hasCoords
    ? [
        {
          id: `victim-${current.id}`,
          lat: current.lat,
          lng: current.lng,
          size: 13,
          color: isCancelled ? "muted" : "emergency",
          popup: `${current.victim} — ${current.reason}`,
        },
      ]
    : [];

  const responderMarkers = responders
    .filter((r) => typeof r.lat === "number" && typeof r.lng === "number")
    .map((r, i) => {
      const meta = getResponderStatusMeta(r.status);
      const eta = hasCoords ? estimateResponderEta(r, victimCoords, r.speed) : null;
      return {
        id: `resp-${r.userId || i}`,
        lat: r.lat,
        lng: r.lng,
        size: 11,
        color: "responder",
        popup: `${r.name || "Responder"} · ${meta.label}${
          eta ? ` (${eta.distanceLabel} · ${eta.etaLabel})` : ""
        }`,
      };
    });

  const polylines = hasCoords
    ? responders
        .filter((r) => typeof r.lat === "number" && typeof r.lng === "number")
        .map((r, i) => ({
          id: `route-${r.userId || i}`,
          points: [
            [r.lat, r.lng],
            [current.lat, current.lng],
          ],
          color: r.status === "assisting" ? "#7c3aed" : "#059669",
          dashed: !r.status || r.status === "en_route",
          weight: r.status === "arrived" ? 4 : 3,
        }))
    : [];

  const markers = [...victimMarkers, ...responderMarkers];
  const trackingCount = responderMarkers.length;

  return (
    <div className="mx-auto max-w-[1180px] px-3.5 py-5 sm:px-6 sm:py-7">
      <div className="mb-4">
        <Link
          href="/emergency"
          className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Emergency Response</span>
        </Link>
      </div>

      <PageHeader
        title={`SOS · ${current.victim}`}
        meta={
          isCancelled ? (
            <StatusBadge tone="neutral">Cancelled</StatusBadge>
          ) : (
            <StatusBadge tone="rose" dot>
              {isOwner ? "SOS Ongoing (Your Alert)" : "SOS Active"}
            </StatusBadge>
          )
        }
        description={`${current.reason} · Triggered ${new Date(current.createdAt).toLocaleString()}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isOwner && !isCancelled && (
              <button
                type="button"
                disabled={busy}
                onClick={handleCancel}
                className="app-btn-danger px-4.5 py-2 text-[12.5px]"
              >
                <XCircle className="h-4 w-4" />
                <span>{busy ? "Cancelling…" : "Cancel SOS"}</span>
              </button>
            )}
            {canRespond && (
              <button
                type="button"
                disabled={busy}
                onClick={handleRespond}
                className="app-btn-emerald px-4.5 py-2 text-[12.5px]"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{busy ? "Confirming…" : "Respond to Emergency"}</span>
              </button>
            )}
            {iResponded && !isCancelled && (
              <StatusBadge tone="emerald" dot>
                You are responding
              </StatusBadge>
            )}
            <a href="tel:999" className="app-btn-danger-soft px-4 py-2 text-[12.5px]">
              <PhoneCall className="h-3.5 w-3.5" />
              <span>Call 999</span>
            </a>
          </div>
        }
      />

      {isCancelled && (
        <div className="app-panel mt-5 flex items-center gap-3 border-zinc-400/35 px-4.5 py-3.5 text-[13px] text-zinc-700 dark:text-zinc-300">
          <XCircle className="h-5 w-5 shrink-0 text-zinc-500" />
          <div>
            <p className="font-semibold text-zinc-950 dark:text-white">
              This emergency has been cancelled
            </p>
            <p className="text-[12px] text-zinc-500 dark:text-zinc-400">
              Cancelled{" "}
              {current.cancelledAt ? new Date(current.cancelledAt).toLocaleString() : "by creator"}.
              Responders can no longer accept this alert.
            </p>
          </div>
        </div>
      )}

      {iResponded && !isCancelled && (
        <section className="app-panel-elevated relative mt-5 overflow-hidden border-emerald-500/30 p-4 sm:p-4.5">
          <SpecularTopLine tone="blue" />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone="emerald" dot>
                  Live Responder Telemetry Active
                </StatusBadge>
                {myResponderRecord?.locationUpdatedAt && (
                  <span className="app-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                    GPS synced {new Date(myResponderRecord.locationUpdatedAt).toLocaleTimeString()}
                  </span>
                )}
              </div>
              <p className="mt-1 text-[12.5px] text-zinc-600 dark:text-zinc-400">
                Your live GPS position is streaming to the caller and Command Radar. Update your arrival status below:
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {Object.entries(RESPONDER_STATUS_META).map(([key, meta]) => {
                const active = (myResponderRecord?.status || "en_route") === key;
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={Boolean(statusBusy)}
                    onClick={() => handleResponderStatus(key)}
                    className={`rounded-xl px-3.5 py-2 text-[12px] font-semibold transition ${
                      active
                        ? key === "arrived"
                          ? "bg-emerald-600 text-white shadow-sm"
                          : key === "assisting"
                          ? "bg-violet-600 text-white shadow-sm"
                          : "bg-blue-600 text-white shadow-sm"
                        : "app-inset text-zinc-700 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
                    }`}
                  >
                    {statusBusy === key ? "Saving…" : meta.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      <div className="mt-6 grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-12">
        {/* Left 7 Cols: Live Google Maps Location + Responders */}
        <div className="min-w-0 space-y-5 lg:col-span-7">
          <section className="app-panel-elevated relative overflow-hidden p-4.5 sm:p-5">
            <SpecularTopLine tone={isCancelled ? "blue" : "rose"} />
            <PanelHeader
              icon={MapPin}
              iconTone={isCancelled ? "slate" : "rose"}
              title="Live Emergency Location (Google Maps)"
              subtitle={
                hasCoords
                  ? `${current.lat.toFixed(5)}°, ${current.lng.toFixed(5)}°${
                      current.locationUpdatedAt
                        ? ` · Updated ${new Date(current.locationUpdatedAt).toLocaleTimeString()}`
                        : ""
                    }`
                  : current.area || "GPS coordinates not shared"
              }
              action={
                !isCancelled && hasCoords ? (
                  <StatusBadge tone="blue" dot>
                    Live Tracking
                  </StatusBadge>
                ) : null
              }
            />

            <div className="h-[280px] overflow-hidden rounded-2xl border border-black/[0.08] sm:h-[360px] dark:border-white/[0.09]">
              <MapView
                you={coords}
                center={hasCoords ? [current.lat, current.lng] : undefined}
                focus={focusCoords || (hasCoords ? [current.lat, current.lng] : null)}
                markers={markers}
                polylines={polylines}
                zoom={15}
                height="100%"
              />
            </div>

            {hasCoords && trackingCount > 0 && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-zinc-500 dark:text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <Radio className="h-3.5 w-3.5 text-emerald-500" />
                  <span>
                    Tracking {trackingCount} moving responder{trackingCount === 1 ? "" : "s"} with live route lines
                  </span>
                </span>
                {focusCoords && (
                  <button
                    type="button"
                    onClick={() => setFocusCoords(null)}
                    className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
                  >
                    Refocus Caller Pin
                  </button>
                )}
              </div>
            )}

            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              {gMapsPin && (
                <a
                  href={gMapsPin}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="app-btn-blue w-full px-4 py-2 text-[12.5px] sm:w-auto"
                >
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <span>Open Live Location in Google Maps</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-80" />
                </a>
              )}
              {gMapsDirs && (
                <a
                  href={gMapsDirs}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="app-btn-secondary w-full px-4 py-2 text-[12.5px] sm:w-auto"
                >
                  <Navigation className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                  <span>Get Google Maps Directions</span>
                </a>
              )}
            </div>
          </section>

          {/* Responders & Timeline */}
          <section className="app-panel p-5">
            <PanelHeader
              icon={Users}
              iconTone="purple"
              title="Responders & Alert Timeline"
              action={
                <StatusBadge tone={responders.length > 0 ? "emerald" : "neutral"} mono>
                  {responders.length} responding
                </StatusBadge>
              }
            />

            <div className="mb-3 flex flex-wrap items-center gap-3 text-[12px] text-zinc-500 dark:text-zinc-400">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                Triggered: {new Date(current.createdAt).toLocaleString()}
              </span>
              <span className="app-mono">Stage {current.stage || 1} of 3</span>
            </div>

            {responders.length === 0 ? (
              <p className="app-inset p-3.5 text-[12.5px] text-zinc-500 dark:text-zinc-400">
                No responders have accepted yet.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {responders.map((r, i) => {
                  const meta = getResponderStatusMeta(r.status);
                  const hasRespGps = typeof r.lat === "number" && typeof r.lng === "number";
                  const eta =
                    hasRespGps && hasCoords ? estimateResponderEta(r, victimCoords, r.speed) : null;
                  return (
                    <li
                      key={`${r.userId || i}`}
                      className="app-inset flex flex-col gap-2 px-3.5 py-3 text-[13px] sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-zinc-950 dark:text-white">
                            🚑 {r.name || "Responder"}
                          </span>
                          <StatusBadge tone={meta.tone} dot={meta.status === "en_route"}>
                            {meta.label}
                          </StatusBadge>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-3 text-[11.5px] text-zinc-500 dark:text-zinc-400">
                          {eta ? (
                            <span className="app-mono font-semibold text-emerald-700 dark:text-emerald-400">
                              {eta.distanceLabel} · {eta.etaLabel}
                            </span>
                          ) : (
                            <span>Awaiting live GPS fix…</span>
                          )}
                          {r.locationUpdatedAt && (
                            <span className="app-mono">
                              Synced {new Date(r.locationUpdatedAt).toLocaleTimeString()}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {hasRespGps && (
                          <button
                            type="button"
                            onClick={() => setFocusCoords([r.lat, r.lng])}
                            className="app-btn-secondary px-2.5 py-1.5 text-[11.5px]"
                          >
                            <Crosshair className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>Track</span>
                          </button>
                        )}
                        <span className="app-mono text-[11.5px] text-zinc-500 dark:text-zinc-400">
                          {r.at ? new Date(r.at).toLocaleTimeString() : "Incoming"}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        {/* Right 5 Cols: SOS Medical & Personal Information */}
        <div className="min-w-0 space-y-5 lg:col-span-5">
          <section className="app-panel-elevated relative overflow-hidden p-4.5 sm:p-5">
            <SpecularTopLine tone="rose" />
            <PanelHeader
              icon={HeartPulse}
              iconTone="rose"
              title="Essential Medical & Personal Info"
              subtitle="Emergency snapshot shared for responder triage (NID & street address stay private)."
            />

            {/* Identity + Photo + Blood Group */}
            <div className="flex items-center justify-between gap-3 border-b border-black/[0.07] pb-4 dark:border-white/[0.08]">
              <div className="flex min-w-0 items-center gap-3">
                {identity.photoDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={identity.photoDataUrl}
                    alt={identity.name || current.victim}
                    className="h-14 w-14 shrink-0 rounded-2xl border border-black/10 object-cover dark:border-white/15"
                  />
                ) : (
                  <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-rose-600 font-landing-headline text-[18px] font-bold text-white">
                    {(identity.name || current.victim || "S").slice(0, 2).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate font-landing-headline text-[17px] font-semibold text-zinc-950 dark:text-white">
                    {identity.name || current.victim}
                  </p>
                  <p className="text-[12.5px] text-zinc-500 dark:text-zinc-400">
                    {[
                      identity.age != null ? `${identity.age} yrs` : null,
                      identity.gender || null,
                      current.area || null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Identity profile"}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-center rounded-xl border border-rose-500/25 bg-rose-500/[0.09] px-3.5 py-1.5">
                <span className="text-[10px] font-medium text-rose-600 dark:text-rose-400">
                  Blood
                </span>
                <span className="app-mono font-landing-headline text-[20px] font-bold text-rose-600 dark:text-rose-400">
                  {medical.bloodGroup || "—"}
                </span>
              </div>
            </div>

            {/* Critical Medical Warnings */}
            {safety.criticalWarnings?.length > 0 && (
              <div className="mt-4 rounded-xl border border-amber-500/35 bg-amber-500/[0.1] p-3.5">
                <p className="flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>Critical Medical Warnings</span>
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[13px] font-semibold text-amber-950 dark:text-amber-100">
                  {safety.criticalWarnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Allergies & Medical History */}
            <div className="mt-4 space-y-2.5">
              <div className="app-tile p-3.5">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                  <Droplet className="h-3.5 w-3.5" />
                  <span>Known Allergies</span>
                </p>
                <p className="mt-1 text-[13px] font-semibold text-zinc-950 dark:text-white">
                  {medical.allergies?.length ? medical.allergies.join(", ") : "None recorded"}
                </p>
              </div>

              <div className="app-tile p-3.5">
                <p className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                  Existing Medical Conditions
                </p>
                <p className="mt-1 text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                  {history.conditions?.length ? history.conditions.join(", ") : "None recorded"}
                </p>
              </div>

              {history.medications?.length > 0 && (
                <div className="app-tile p-3.5">
                  <p className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                    Current Medications
                  </p>
                  <p className="mt-1 text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                    {history.medications.join(", ")}
                  </p>
                </div>
              )}
            </div>

            {/* Emergency Contacts & Family */}
            <div className="mt-4 border-t border-black/[0.07] pt-4 dark:border-white/[0.08]">
              <p className="text-[11.5px] font-semibold text-zinc-500 dark:text-zinc-400">
                Emergency Contacts &amp; Family
              </p>
              <div className="mt-2 space-y-2 text-[13px]">
                {contacts.guardian && (
                  <div className="app-inset flex items-center justify-between gap-2 px-3 py-2">
                    <span className="font-medium text-zinc-950 dark:text-white">
                      {contacts.guardian.name}{" "}
                      <span className="text-[11.5px] text-violet-600 dark:text-violet-400">
                        (Guardian)
                      </span>
                    </span>
                    {contacts.guardian.phone && (
                      <a
                        href={`tel:${contacts.guardian.phone.replace(/\s/g, "")}`}
                        className="app-mono inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline dark:text-blue-400"
                      >
                        <Phone className="h-3 w-3" />
                        {contacts.guardian.phone}
                      </a>
                    )}
                  </div>
                )}

                {(contacts.emergencyContacts || []).map((c, i) => (
                  <div
                    key={`ice-${i}`}
                    className="app-inset flex items-center justify-between gap-2 px-3 py-2"
                  >
                    <span className="text-zinc-900 dark:text-zinc-100">
                      {c.name}
                      {c.relation && (
                        <span className="text-[11.5px] text-zinc-500"> ({c.relation})</span>
                      )}
                    </span>
                    {c.phone && (
                      <a
                        href={`tel:${c.phone.replace(/\s/g, "")}`}
                        className="app-mono inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline dark:text-blue-400"
                      >
                        <Phone className="h-3 w-3" />
                        {c.phone}
                      </a>
                    )}
                  </div>
                ))}

                {(contacts.familyCircle || []).map((f, i) => (
                  <div
                    key={`fam-${i}`}
                    className="app-inset flex items-center justify-between gap-2 px-3 py-2"
                  >
                    <span className="text-zinc-900 dark:text-zinc-100">
                      {f.name}{" "}
                      <span className="text-[11.5px] capitalize text-zinc-500">
                        ({f.relation})
                      </span>
                    </span>
                    {f.phone && (
                      <a
                        href={`tel:${f.phone.replace(/\s/g, "")}`}
                        className="app-mono inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline dark:text-blue-400"
                      >
                        <Phone className="h-3 w-3" />
                        {f.phone}
                      </a>
                    )}
                  </div>
                ))}

                {!contacts.guardian &&
                  !(contacts.emergencyContacts || []).length &&
                  !(contacts.familyCircle || []).length && (
                    <p className="text-[12.5px] text-zinc-500 dark:text-zinc-400">
                      No emergency contacts saved yet.
                    </p>
                  )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
