"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { KEYS, useLocalState, logEmergencyEvent } from "@/lib/storage";
import { MAP_FALLBACK_CENTER, distanceKm } from "@/lib/geo";
import { useLocation } from "@/lib/location";
import { useAuth } from "@/lib/auth";
import { fetchNearbyPlaces, directionsUrl } from "@/lib/hospitals";
import { useBeaconContext } from "@/lib/beacon";
import { useToast } from "@/lib/toast";
import BrandLogo from "@/components/BrandLogo";
import HealthCard from "@/components/HealthCard";
import MapView from "@/components/MapView";
import NetworkAlerts from "@/components/NetworkAlerts";

const VOLUNTEER_RADIUS_M = 2000;
const REASONS = ["Accident", "Chest Pain", "Breathing Difficulty", "Unconscious", "Other"];

const BEACON_LEVELS = [
  { level: 1, label: "Family & Guardian", tag: "L1", delay: 0, source: "family" },
  { level: 2, label: "Emergency Contacts", tag: "L2", delay: 15, source: "contacts" },
  { level: 3, label: "Nearby Responders", tag: "L3", delay: 35, source: "volunteers" },
];

const FIRST_AID = [
  { name: "CPR", code: "CPR", steps: ["Check responsiveness and call for help.", "Place hands center of chest, interlocked.", "Push hard and fast — 100–120 compressions/min, 5–6 cm deep.", "Give 2 rescue breaths every 30 compressions.", "Continue until help arrives or person revives."] },
  { name: "Choking", code: "AIR", steps: ["Ask 'Are you choking?' — encourage coughing.", "Give 5 back blows between shoulder blades.", "Give 5 abdominal thrusts (Heimlich).", "Alternate until object clears or person collapses.", "If unconscious, start CPR."] },
  { name: "Burns", code: "BRN", steps: ["Cool the burn under running water 20 minutes.", "Remove jewelry/tight items near the area.", "Cover loosely with clean non-stick dressing.", "Do not apply ice, butter, or ointments.", "Seek care for large, deep, or facial burns."] },
  { name: "Fractures", code: "FRC", steps: ["Keep the person still; don't move the limb.", "Immobilize with a splint if trained.", "Apply cold pack wrapped in cloth.", "Elevate if possible without causing pain.", "Get medical help — do not realign the bone."] },
  { name: "Stroke (FAST)", code: "FST", steps: ["Face — ask them to smile; check for droop.", "Arms — ask them to raise both arms.", "Speech — ask them to repeat a sentence.", "Time — if any sign, call emergency services now.", "Note the time symptoms started."] },
  { name: "Heart Attack", code: "HRT", steps: ["Call emergency services immediately.", "Have the person sit, rest, and stay calm.", "Loosen tight clothing.", "If prescribed, help them take aspirin/nitroglycerin.", "Begin CPR if they become unresponsive."] },
  { name: "Poisoning", code: "PSN", steps: ["Call poison control / emergency services.", "Identify the substance if safe to do so.", "Do not induce vomiting unless instructed.", "If on skin, rinse with water.", "Keep packaging for responders."] },
  { name: "Drowning", code: "DRW", steps: ["Remove from water safely — protect yourself.", "Check breathing; call for help.", "Start CPR if not breathing.", "Keep them warm to prevent hypothermia.", "Seek care even if they seem recovered."] },
];

const AMBULANCE = { id: "999", name: "National Ambulance (999)", category: "hospital", phone: "999", distanceLabel: "Dispatch" };

export default function EmergencyPage() {
  const [profile] = useLocalState(KEYS.profile, {});
  const [contacts] = useLocalState(KEYS.emergencyContacts, []);
  const [family] = useLocalState(KEYS.family, []);
  const [, setHistory] = useLocalState(KEYS.emergencyHistory, []);
  const { user, status } = useAuth();
  const [volunteerOptIn, setVolunteerOptIn] = useLocalState(KEYS.community + ":volunteerOptIn", false);

  const [arming, setArming] = useState(false);
  const [countdown, setCountdown] = useState(3);
  const [active, setActive] = useState(false);
  const [reason, setReason] = useState("Other");
  const [elapsed, setElapsed] = useState(0);
  const tickRef = useRef(null);
  const historyIdRef = useRef(null);

  const { gpsCoords, error: geoError, loading: geoLoading, request: requestLocation } = useLocation();
  const [liveReach, setLiveReach] = useState(null);
  const {
    connected,
    activate,
    cancel,
    respond,
    incomingAlert,
    clearAlert,
    recentAlerts,
    onlineVolunteers,
    sosStage,
  } = useBeaconContext();
  const { push } = useToast();

  const isAuthed = status === "authed";

  const volunteers = useMemo(() => {
    const origin = gpsCoords ? [gpsCoords.lat, gpsCoords.lng] : MAP_FALLBACK_CENTER;
    return onlineVolunteers
      .filter((v) => typeof v.lat === "number" && typeof v.lng === "number")
      .map((v) => ({
        name: v.name || "Volunteer",
        lat: v.lat,
        lng: v.lng,
        distanceKm: gpsCoords ? distanceKm(origin, [v.lat, v.lng]) : null,
      }))
      .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
  }, [gpsCoords, onlineVolunteers]);

  const inRangeVolunteers = volunteers.filter(
    (v) => typeof v.distanceKm === "number" && v.distanceKm * 1000 <= VOLUNTEER_RADIUS_M
  );

  // Reflect ONLY real server-confirmed escalation stages (never fake offline timers).
  const notified = {};
  if (active && sosStage) {
    BEACON_LEVELS.forEach((b) => {
      if (sosStage.stage >= b.level) notified[b.level] = "Notified";
    });
  }

  const recipients = {
    family: family.map((m) => m.name).filter(Boolean),
    contacts: contacts.map((c) => c.name).filter(Boolean),
    volunteers: inRangeVolunteers.map((v) => `${v.name} · ${v.distanceKm.toFixed(1)}km`),
  };

  const volunteerMarkers = volunteers.map((v) => ({
    lat: v.lat,
    lng: v.lng,
    color: active && typeof v.distanceKm === "number" && v.distanceKm * 1000 <= VOLUNTEER_RADIUS_M ? "emergency" : "primary",
    popup: v.distanceKm != null ? `${v.name} — ${v.distanceKm.toFixed(1)} km away` : v.name,
  }));

  const hasAlertLocation =
    incomingAlert && typeof incomingAlert.lat === "number" && typeof incomingAlert.lng === "number";
  const alertMarker = hasAlertLocation
    ? [{
        lat: incomingAlert.lat,
        lng: incomingAlert.lng,
        color: "emergency",
        size: 12,
        popup: `🚨 ${incomingAlert.victim || "Someone"} needs help — ${incomingAlert.reason}`,
      }]
    : [];
  const mapMarkers = [...volunteerMarkers, ...alertMarker];

  const [nearbyPlaces, setNearbyPlaces] = useState([]);
  const [placesLoading, setPlacesLoading] = useState(false);
  const gpsLat = gpsCoords?.lat ?? null;
  const gpsLng = gpsCoords?.lng ?? null;

  useEffect(() => {
    if (typeof gpsLat !== "number" || typeof gpsLng !== "number") return;
    let cancelled = false;
    queueMicrotask(() => setPlacesLoading(true));
    fetchNearbyPlaces({ lat: gpsLat, lng: gpsLng, type: "all", radius: 8000, limit: 6 })
      .then((res) => {
        if (!cancelled) setNearbyPlaces(res.places || []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setPlacesLoading(false);
      });
    return () => { cancelled = true; };
  }, [gpsLat, gpsLng]);

  const careList = [
    ...nearbyPlaces.map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      phone: p.phone || "",
      distanceLabel: `${p.distanceKm.toFixed(1)} km`,
      directions: directionsUrl(p),
    })),
    AMBULANCE,
  ];

  const fireSOS = useCallback(() => {
    setArming(false);
    setActive(true);
    setElapsed(0);
    setLiveReach(null);

    const record = logEmergencyEvent({
      type: "SOS Activated",
      reason,
      location: profile?.area || (gpsCoords ? `${gpsCoords.lat.toFixed(4)}, ${gpsCoords.lng.toFixed(4)}` : "Not shared"),
      outcome: "Ongoing",
      beaconLevels: [1],
    });
    historyIdRef.current = record.id;

    push({
      variant: "emergency",
      title: "🚨 Emergency beacon active",
      body: `Stage 1 alerting guardian & family (${reason}). Escalating if uncancelled.`,
    });

    activate({
      lat: gpsCoords?.lat ?? null,
      lng: gpsCoords?.lng ?? null,
      reason,
      area: profile?.area || profile?.city || "",
      radiusKm: VOLUNTEER_RADIUS_M / 1000,
    }).then((ack) => {
      setLiveReach(ack);
    });
  }, [activate, gpsCoords, profile?.area, profile?.city, push, reason]);

  const beginArming = useCallback(() => {
    if (!isAuthed) return;
    setCountdown(3);
    setArming(true);
  }, [isAuthed]);

  const abortArming = () => {
    setArming(false);
    setCountdown(3);
  };

  const cancelSOS = () => {
    setActive(false);
    setLiveReach(null);
    if (tickRef.current) clearInterval(tickRef.current);
    cancel();

    const hid = historyIdRef.current;
    if (hid) {
      setHistory((list) =>
        list.map((e) => (e.id === hid ? { ...e, outcome: "False Alarm" } : e))
      );
      historyIdRef.current = null;
    }

    push({
      variant: "success",
      title: "Beacon cancelled",
      body: "Your emergency alert was withdrawn and remaining escalation stages stopped.",
    });
  };

  useEffect(() => {
    if (!arming) return;
    if (countdown <= 0) {
      queueMicrotask(fireSOS);
      return;
    }
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [arming, countdown, fireSOS]);

  useEffect(() => {
    if (!active) return;
    tickRef.current = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(tickRef.current);
  }, [active]);

  const autoStartedRef = useRef(false);
  useEffect(() => {
    if (autoStartedRef.current || !isAuthed) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("sos") !== "1") return;
    autoStartedRef.current = true;
    window.history.replaceState(null, "", "/emergency");
    queueMicrotask(beginArming);
  }, [isAuthed, beginArming]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      {!isAuthed && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3 text-sm">
          <Link href="/" className="inline-flex items-center gap-2 font-display font-bold text-text hover:text-primary">
            <BrandLogo className="h-5.5 w-auto shrink-0 object-contain" />
            <span>
              Health<span className="text-primary">ORE</span>
            </span>
            <span className="text-xs font-medium text-muted">← Home</span>
          </Link>
          <div className="flex items-center gap-3">
            <span className="text-muted">Guest mode: 999, Hospitals &amp; First Aid ready</span>
            <Link href="/login" className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white">
              Sign in for Live SOS
            </Link>
          </div>
        </div>
      )}

      <h1 className="font-display text-3xl font-bold">Emergency Response</h1>
      <p className="mt-1 text-muted">
        Staged escalation through family, emergency contacts, and nearby verified responders.
      </p>

      {isAuthed && incomingAlert && (() => {
        const responders = incomingAlert.responders || [];
        const responded = responders.length > 0;
        const iResponded = Boolean(
          user?.id && responders.some((r) => r.userId && r.userId === user.id)
        );
        return (
          <div className={`mt-4 rounded-2xl border p-4 text-sm transition-colors ${responded ? "border-success bg-success/15" : "border-emergency bg-emergency/15 animate-pulse-glow"}`}>
            <div className="flex items-center justify-between gap-3">
              <span>
                {responded ? "✅" : "⚠️"} <b>{incomingAlert.victim} needs immediate assistance</b> — {incomingAlert.reason} · {incomingAlert.where}
              </span>
              <div className="flex shrink-0 items-center gap-2">
                {incomingAlert.id && !iResponded && (
                  <button type="button" onClick={() => respond(incomingAlert.id)} className="rounded-lg bg-success px-3 py-1.5 font-semibold text-white">
                    Respond
                  </button>
                )}
                <button type="button" onClick={clearAlert} className="rounded-lg bg-emergency px-3 py-1.5 font-semibold text-white">
                  Dismiss
                </button>
              </div>
            </div>
            {responded && (
              <p className="mt-2 text-xs font-medium text-success">
                🟢 {responders.length} responding — {responders.map((r) => r.name || "Responder").join(", ")}
              </p>
            )}
          </div>
        );
      })()}

      <div className="mt-6 grid gap-6 lg:grid-cols-2 lg:items-stretch">
        <section className="glass flex flex-col items-center justify-center rounded-3xl p-6 text-center">
          {!isAuthed ? (
            <div className="max-w-sm space-y-4">
              <a
                href="tel:999"
                className="mx-auto grid h-40 w-40 place-items-center rounded-full bg-emergency font-display text-2xl font-extrabold text-white animate-pulse-glow"
              >
                CALL 999
              </a>
              <p className="text-sm text-muted">
                Live multi-stage SOS beacons require a free account so responders can verify alerts and notify your saved contacts.
              </p>
              <Link href="/login" className="inline-block rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white">
                Sign in to enable Live SOS
              </Link>
            </div>
          ) : arming ? (
            <div className="space-y-4">
              <p className="font-display text-lg font-bold text-emergency">
                Sending SOS in {countdown}s…
              </p>
              <div className="mx-auto grid h-36 w-36 place-items-center rounded-full border-4 border-emergency bg-emergency/10 font-display text-5xl font-extrabold text-emergency">
                {countdown}
              </div>
              <p className="text-xs text-muted">Cancel if this was pressed by mistake.</p>
              <div className="flex justify-center gap-3">
                <button
                  type="button"
                  onClick={abortArming}
                  className="rounded-xl border border-border bg-surface-2 px-5 py-2.5 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={fireSOS}
                  className="rounded-xl bg-emergency px-5 py-2.5 text-sm font-semibold text-white"
                >
                  Send Now
                </button>
              </div>
            </div>
          ) : !active ? (
            <>
              <div className="mb-4 w-full max-w-xs">
                <label className="mb-1 block text-xs uppercase tracking-wide text-muted">
                  Reason (optional)
                </label>
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
                >
                  {REASONS.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={beginArming}
                className="mx-auto grid h-44 w-44 place-items-center rounded-full bg-emergency font-display text-3xl font-extrabold text-white animate-pulse-glow"
              >
                SOS
              </button>
              <p className="mt-4 text-sm text-muted">Press to start a 3-second SOS countdown</p>
            </>
          ) : (
            <BeaconActive
              elapsed={elapsed}
              connected={connected}
              notified={notified}
              recipients={recipients}
              reason={reason}
              onCancel={cancelSOS}
            />
          )}
        </section>

        <section id="live-map" className="flex flex-col scroll-mt-24">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-semibold">Live Location &amp; Responders</h2>
            <button
              type="button"
              onClick={requestLocation}
              className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white"
            >
              {geoLoading ? "Locating…" : gpsCoords ? "Update my GPS" : "Share my GPS"}
            </button>
          </div>

          <div className="min-h-[340px] flex-1 overflow-hidden rounded-2xl">
            <MapView
              you={gpsCoords}
              center={gpsCoords ? [gpsCoords.lat, gpsCoords.lng] : MAP_FALLBACK_CENTER}
              focus={hasAlertLocation ? [incomingAlert.lat, incomingAlert.lng] : null}
              markers={mapMarkers}
              radiusMeters={active && gpsCoords ? VOLUNTEER_RADIUS_M : 0}
              height="100%"
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            {gpsCoords ? (
              <span className="flex items-center gap-1.5"><Dot c="#0d9488" /> Your GPS</span>
            ) : (
              <span className="text-warning">Share GPS so responders &amp; nearby care match your exact location.</span>
            )}
            {isAuthed && <span className="flex items-center gap-1.5"><Dot c="#0d9488" /> Online volunteers ({volunteers.length})</span>}
            {active && gpsCoords && <span className="flex items-center gap-1.5"><Dot c="#e11d48" /> In beacon range ({inRangeVolunteers.length})</span>}
            {isAuthed && (
              <span className={`flex items-center gap-1.5 ${connected ? "text-success" : "text-muted"}`}>
                <Dot c={connected ? "#059669" : "#64748b"} /> {connected ? "Live network connected" : "Offline — dial 999 directly"}
              </span>
            )}
            {geoError && <span className="text-warning">{geoError}</span>}
          </div>
        </section>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-4">
        <a href="tel:999" className="glass glass-hover rounded-2xl p-4 text-center text-sm font-semibold">
          Call 999
        </a>
        <button type="button" onClick={requestLocation} className="glass glass-hover rounded-2xl p-4 text-center text-sm font-semibold">
          Share GPS
        </button>
        {isAuthed ? (
          <a href="#health-card" className="glass glass-hover rounded-2xl p-4 text-center text-sm font-semibold">
            Show Health Card
          </a>
        ) : (
          <Link href="/login" className="glass glass-hover rounded-2xl p-4 text-center text-sm font-semibold">
            Sign in
          </Link>
        )}
        <a href="#first-aid" className="glass glass-hover rounded-2xl p-4 text-center text-sm font-semibold">
          First Aid Guide
        </a>
      </div>

      {active && liveReach && (
        <div className="mt-4 rounded-2xl border border-primary/40 bg-primary/10 p-4 text-sm">
          {liveReach.offline || liveReach.timeout
            ? "Server unreachable — live beacon could not be delivered. Call 999 or contact your family directly."
            : `Live beacon active — confirmed stage ${sosStage?.stage || liveReach.stage || 1} of 3.`}
        </div>
      )}

      {isAuthed && (
        <>
          <label className="glass mt-4 flex cursor-pointer items-center justify-between gap-3 rounded-2xl p-4">
            <span className="text-sm">
              <b>Volunteer opt-in</b> — receive nearby emergency alerts
              <span className="block text-xs text-muted">Requires GPS permission so you appear to nearby emergencies.</span>
            </span>
            <input
              type="checkbox"
              checked={!!volunteerOptIn}
              onChange={(e) => setVolunteerOptIn(e.target.checked)}
              className="h-5 w-5 accent-primary"
            />
          </label>

          <section className="mt-8">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold">Active Network Alerts</h2>
              <span className="text-xs text-muted">{recentAlerts.length} in the last 6h</span>
            </div>
            <NetworkAlerts limit={6} />
            <Link href="/alerts" className="mt-3 inline-block text-sm font-medium text-primary hover:underline">
              View all alerts →
            </Link>
          </section>
        </>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        {isAuthed && (
          <section>
            <h2 className="mb-3 font-display text-xl font-semibold">Emergency Profile</h2>
            <HealthCard profile={profile} contacts={contacts} />
            {(!profile?.bloodGroup || contacts.length === 0) && (
              <p className="mt-2 text-sm text-warning">
                Complete your{" "}
                <Link href="/profile" className="underline">profile &amp; contacts</Link> for a full card.
              </p>
            )}
          </section>
        )}

        <section className={isAuthed ? "" : "lg:col-span-2"}>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold">Nearby Hospitals, Clinics &amp; Pharmacies</h2>
            <Link href="/hospitals" className="text-sm font-medium text-primary hover:underline">
              Full Care Finder →
            </Link>
          </div>
          {!gpsCoords ? (
            <div className="glass rounded-2xl p-5 text-sm">
              <p className="text-muted">Share your GPS location to load live nearby hospitals, clinics, and medical stores.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={requestLocation} className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white">
                  Share GPS
                </button>
                <a href="tel:999" className="rounded-lg bg-emergency px-3 py-2 text-xs font-semibold text-white">
                  Call 999
                </a>
              </div>
            </div>
          ) : placesLoading ? (
            <p className="text-sm text-muted">Loading live nearby care facilities…</p>
          ) : (
            <div className="space-y-3">
              {careList.map((h) => (
                <div key={h.id} className="glass flex items-center justify-between gap-3 rounded-2xl p-4">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{h.name}</p>
                    <p className="text-xs text-muted capitalize">{h.category} · {h.distanceLabel}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {h.directions && (
                      <a href={h.directions} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-border px-3 py-2 text-sm font-medium hover:border-primary/50">
                        Map
                      </a>
                    )}
                    {h.phone ? (
                      <a href={`tel:${h.phone.replace(/\s/g, "")}`} className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white">
                        Call
                      </a>
                    ) : (
                      <a href="tel:999" className="rounded-lg bg-emergency px-3 py-2 text-sm font-semibold text-white">
                        999
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section id="first-aid" className="mt-10 scroll-mt-24">
        <h2 className="mb-3 font-display text-xl font-semibold">First Aid Library (Offline Ready)</h2>
        <div className="grid items-start gap-3 sm:grid-cols-2">
          {FIRST_AID.map((item) => (
            <FirstAidCard key={item.name} item={item} />
          ))}
        </div>
      </section>
    </div>
  );
}

function BeaconActive({ elapsed, connected, notified, recipients, reason, onCancel }) {
  return (
    <div className="w-full max-w-md">
      <p className="font-display text-lg font-bold text-emergency">
        Beacon Active — {reason}
      </p>
      <p className="mt-1 text-sm text-muted">
        Elapsed: {elapsed}s {!connected && "· Offline — server escalation paused"}
      </p>

      <div className="mt-5 space-y-3 text-left">
        {BEACON_LEVELS.map((b) => {
          const reached = notified[b.level];
          const people = recipients[b.source] || [];
          const remaining = Math.max(0, b.delay - elapsed);
          return (
            <div
              key={b.level}
              className={`rounded-2xl border p-4 transition-colors ${
                reached ? "border-primary/50 bg-primary/10" : "border-border bg-surface"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold">
                  [{b.tag}] Stage {b.level} — {b.label}
                </span>
                <span className={`text-sm ${reached ? "text-primary" : "text-muted"}`}>
                  {reached ? "✓ Notified" : connected ? `in ${remaining}s` : "Pending connection"}
                </span>
              </div>
              {reached && (
                <p className="mt-1 text-sm text-muted">
                  {people.length ? people.join(", ") : "Escalation dispatched"}
                </p>
              )}
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onCancel}
        className="mt-5 rounded-xl border border-border bg-surface-2 px-6 py-2.5 font-semibold hover:border-emergency/50"
      >
        Cancel Beacon
      </button>
    </div>
  );
}

function Dot({ c }) {
  return <span className="inline-block h-3 w-3 rounded-full" style={{ background: c }} />;
}

function FirstAidCard({ item }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="glass rounded-2xl">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 p-4 text-left"
      >
        <span className="flex items-center gap-2 font-medium">
          <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">
            {item.code}
          </span>
          {item.name}
        </span>
        <span className="text-muted">{open ? "−" : "+"}</span>
      </button>
      {open && (
        <ol className="space-y-2 px-4 pb-4">
          {item.steps.map((s, i) => (
            <li key={i} className="flex gap-2 text-sm">
              <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                {i + 1}
              </span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
