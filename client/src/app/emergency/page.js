"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  HeartPulse,
  Hospital,
  IdCard,
  LocateFixed,
  Navigation,
  Phone,
  PhoneCall,
  QrCode,
  Radio,
  ShieldCheck,
  Siren,
  Users,
} from "lucide-react";
import { KEYS, useLocalState, logEmergencyEvent, readStorage, writeStorage } from "@/lib/storage";
import { MAP_FALLBACK_CENTER, distanceKm } from "@/lib/geo";
import { googleMapsDirectionsUrl, googleMapsPinUrl } from "@/lib/maps";
import { useLocation } from "@/lib/location";
import { useAuth } from "@/lib/auth";
import { userApi, vitalsApi } from "@/lib/api";
import { fetchNearbyPlaces, directionsUrl } from "@/lib/hospitals";
import { useBeaconContext } from "@/lib/beacon";
import { useToast } from "@/lib/toast";
import HealthCard from "@/components/HealthCard";
import MapView from "@/components/MapView";
import NetworkAlerts from "@/components/NetworkAlerts";
import ThemeToggle from "@/components/ThemeToggle";
import {
  BrandWordmark,
  PageHeader,
  PanelHeader,
  SpecularTopLine,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";

const VOLUNTEER_RADIUS_M = 2000;
const REASONS = ["Accident", "Chest Pain", "Breathing Difficulty", "Unconscious", "Other"];
const ESCALATION_RULES = [
  { sec: 15, label: "15s (Default)" },
  { sec: 30, label: "30s" },
  { sec: 60, label: "60s" },
  { sec: 0, label: "Immediate" },
];

const BEACON_LEVELS = [
  {
    level: 1,
    num: "01",
    label: "Family & Care Circle (Priority 1)",
    desc: "Instant push, live SOS card & email with Google Maps + medical info",
    delay: 0,
    source: "family",
  },
  {
    level: 2,
    num: "02",
    label: "Emergency Contacts",
    desc: "Auto-escalates halfway through the window if unanswered",
    delay: 7,
    source: "contacts",
  },
  {
    level: 3,
    num: "03",
    label: "Community Volunteers & Responders (Priority 2)",
    desc: "Alerts nearby verified volunteers with live location & medical info",
    delay: 15,
    source: "volunteers",
  },
];

const FIRST_AID = [
  {
    name: "CPR",
    code: "CPR",
    steps: [
      "Check responsiveness and call for help.",
      "Place hands center of chest, interlocked.",
      "Push hard and fast — 100–120 compressions/min, 5–6 cm deep.",
      "Give 2 rescue breaths every 30 compressions.",
      "Continue until help arrives or person revives.",
    ],
  },
  {
    name: "Choking",
    code: "AIR",
    steps: [
      "Ask 'Are you choking?' — encourage coughing.",
      "Give 5 back blows between shoulder blades.",
      "Give 5 abdominal thrusts (Heimlich).",
      "Alternate until object clears or person collapses.",
      "If unconscious, start CPR.",
    ],
  },
  {
    name: "Burns",
    code: "BRN",
    steps: [
      "Cool the burn under running water 20 minutes.",
      "Remove jewelry/tight items near the area.",
      "Cover loosely with clean non-stick dressing.",
      "Do not apply ice, butter, or ointments.",
      "Seek care for large, deep, or facial burns.",
    ],
  },
  {
    name: "Fractures",
    code: "FRC",
    steps: [
      "Keep the person still; don't move the limb.",
      "Immobilize with a splint if trained.",
      "Apply cold pack wrapped in cloth.",
      "Elevate if possible without causing pain.",
      "Get medical help — do not realign the bone.",
    ],
  },
  {
    name: "Stroke (FAST)",
    code: "FST",
    steps: [
      "Face — ask them to smile; check for droop.",
      "Arms — ask them to raise both arms.",
      "Speech — ask them to repeat a sentence.",
      "Time — if any sign, call emergency services now.",
      "Note the time symptoms started.",
    ],
  },
  {
    name: "Heart Attack",
    code: "HRT",
    steps: [
      "Call emergency services immediately.",
      "Have the person sit, rest, and stay calm.",
      "Loosen tight clothing.",
      "If prescribed, help them take aspirin/nitroglycerin.",
      "Begin CPR if they become unresponsive.",
    ],
  },
  {
    name: "Poisoning",
    code: "PSN",
    steps: [
      "Call poison control / emergency services.",
      "Identify the substance if safe to do so.",
      "Do not induce vomiting unless instructed.",
      "If on skin, rinse with water.",
      "Keep packaging for responders.",
    ],
  },
  {
    name: "Drowning",
    code: "DRW",
    steps: [
      "Remove from water safely — protect yourself.",
      "Check breathing; call for help.",
      "Start CPR if not breathing.",
      "Keep them warm to prevent hypothermia.",
      "Seek care even if they seem recovered.",
    ],
  },
];

const AMBULANCE = {
  id: "999",
  name: "National Ambulance (999)",
  category: "hospital",
  phone: "999",
  distanceLabel: "Dispatch",
};

export default function EmergencyPage() {
  const [profile] = useLocalState(KEYS.profile, {});
  const [contacts] = useLocalState(KEYS.emergencyContacts, []);
  const [family] = useLocalState(KEYS.family, []);
  const [, setHistory] = useLocalState(KEYS.emergencyHistory, []);
  const { user, status } = useAuth();
  const [volunteerOptIn, setVolunteerOptIn] = useLocalState(
    KEYS.community + ":volunteerOptIn",
    false
  );

  const [escalationDelaySec, setEscalationDelaySec] = useLocalState(
    KEYS.community + ":sosEscalationDelaySec",
    15
  );
  const [reason, setReason] = useState("Other");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const historyIdRef = useRef(null);

  const {
    gpsCoords,
    watching,
    startLiveWatch,
    error: geoError,
    loading: geoLoading,
    request: requestLocation,
  } = useLocation();
  const [liveReach, setLiveReach] = useState(null);
  const [selectedSosId, setSelectedSosId] = useState(null);
  const [cardMeta, setCardMeta] = useState(null);
  const [latestVitals, setLatestVitals] = useState([]);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const cached = readStorage("healthos:cardMetaCache", null);
      if (cached) setCardMeta(cached);
    });
    Promise.allSettled([
      userApi.cardMeta(),
      vitalsApi.list({ memberId: "self", limit: 8 }),
    ]).then(([mRes, vRes]) => {
      if (cancelled) return;
      if (mRes.status === "fulfilled") {
        setCardMeta(mRes.value);
        writeStorage(
          "healthos:cardMetaCache",
          {
            publicCardToken: mRes.value?.publicCardToken || null,
            cardPrivacy: mRes.value?.cardPrivacy || null,
          },
          { sync: false }
        );
      }
      if (vRes.status === "fulfilled") setLatestVitals(vRes.value.vitals || []);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);
  const {
    connected,
    activate,
    cancel,
    respond,
    incomingAlert,
    myActiveAlert,
    clearAlert,
    recentAlerts,
    onlineVolunteers,
    sosStage,
  } = useBeaconContext();
  const { push } = useToast();

  const isAuthed = status === "authed";
  const active = Boolean(myActiveAlert && myActiveAlert.status === "active");
  const activeReason = myActiveAlert?.reason || reason;
  const activeDelay =
    typeof myActiveAlert?.escalationDelaySec === "number"
      ? myActiveAlert.escalationDelaySec
      : Number(escalationDelaySec) || 0;
  const elapsed =
    active && myActiveAlert?.createdAt
      ? Math.max(0, Math.floor((nowMs - new Date(myActiveAlert.createdAt).getTime()) / 1000))
      : 0;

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

  const notified = {};
  const currentStage = Math.max(sosStage?.stage || 0, myActiveAlert?.stage || 0);
  if (active && currentStage > 0) {
    BEACON_LEVELS.forEach((b) => {
      if (currentStage >= b.level) notified[b.level] = "Notified";
    });
  }

  const recipients = {
    family: family.map((m) => m.name).filter(Boolean),
    contacts: contacts.map((c) => c.name).filter(Boolean),
    volunteers: inRangeVolunteers.map((v) => `${v.name} · ${v.distanceKm.toFixed(1)} km`),
  };

  // Merge every active SOS alert (network feed + incoming push + own active SOS)
  // so every user's /emergency map displays live patient locations immediately.
  const activeSosAlerts = useMemo(() => {
    const map = new Map();
    const sources = [
      ...(Array.isArray(recentAlerts) ? recentAlerts : []),
      ...(incomingAlert ? [incomingAlert] : []),
      ...(myActiveAlert ? [myActiveAlert] : []),
    ];
    for (const a of sources) {
      if (!a?.id || a.status === "cancelled") continue;
      const prev = map.get(a.id);
      if (!prev) {
        map.set(a.id, a);
      } else {
        map.set(a.id, {
          ...prev,
          ...a,
          lat: typeof a.lat === "number" ? a.lat : prev.lat,
          lng: typeof a.lng === "number" ? a.lng : prev.lng,
        });
      }
    }
    return [...map.values()].sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );
  }, [recentAlerts, incomingAlert, myActiveAlert]);

  const activeSosWithCoords = useMemo(
    () => activeSosAlerts.filter((a) => typeof a.lat === "number" && typeof a.lng === "number"),
    [activeSosAlerts]
  );

  const currentUserId = user?.id || null;

  // Pick which active SOS patient to focus on the map: user selection -> other active patient -> own active SOS.
  const focusedSos = useMemo(() => {
    if (activeSosWithCoords.length === 0) return null;
    if (selectedSosId) {
      const explicit = activeSosWithCoords.find((a) => a.id === selectedSosId);
      if (explicit) return explicit;
    }
    const otherPatient = activeSosWithCoords.find((a) => a.userId !== currentUserId);
    return otherPatient || activeSosWithCoords[0];
  }, [activeSosWithCoords, selectedSosId, currentUserId]);

  const focusedSosId = focusedSos?.id || null;

  const sosMarkers = useMemo(
    () =>
      activeSosWithCoords.map((a) => {
        const isMine = Boolean(currentUserId && a.userId === currentUserId);
        const dist =
          gpsCoords && typeof a.lat === "number" && typeof a.lng === "number"
            ? `${distanceKm([gpsCoords.lat, gpsCoords.lng], [a.lat, a.lng]).toFixed(1)} km away`
            : a.area || "";
        return {
          id: a.id,
          lat: a.lat,
          lng: a.lng,
          color: "emergency",
          size: 13,
          defaultOpen: focusedSosId === a.id,
          href: a.id ? `/emergency/${a.id}` : undefined,
          popup: `LIVE SOS: ${a.victim || "Patient"}${isMine ? " (You)" : ""} · ${a.reason}${
            dist ? ` · ${dist}` : ""
          }`,
        };
      }),
    [activeSosWithCoords, focusedSosId, gpsCoords, currentUserId]
  );

  const volunteerMarkers = volunteers.map((v) => ({
    lat: v.lat,
    lng: v.lng,
    color: "primary",
    popup: v.distanceKm != null ? `${v.name} — ${v.distanceKm.toFixed(1)} km away` : v.name,
  }));

  // Active SOS patient pins always render first (highest priority on both SDK & embed maps).
  const mapMarkers = [...sosMarkers, ...volunteerMarkers];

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
    return () => {
      cancelled = true;
    };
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
    if (!isAuthed || active) return;
    // Start continuous GPS immediately inside the click gesture so mobile/desktop browsers
    // lock & broadcast live patient coordinates onto every user's emergency map right away.
    startLiveWatch();
    setLiveReach(null);
    setNowMs(Date.now());

    const record = logEmergencyEvent({
      type: "SOS Activated",
      reason,
      location:
        profile?.area ||
        (gpsCoords ? `${gpsCoords.lat.toFixed(4)}, ${gpsCoords.lng.toFixed(4)}` : "Not shared"),
      outcome: "Ongoing",
      beaconLevels: [1],
    });
    historyIdRef.current = record.id;

    push({
      variant: "emergency",
      title: "SOS Ongoing — Family Alerted Immediately",
      body: `Priority 1 notifying Family & Care Circle (${reason}). Escalating to community volunteers if unanswered.`,
    });

    activate({
      lat: gpsCoords?.lat ?? null,
      lng: gpsCoords?.lng ?? null,
      accuracy: gpsCoords?.accuracy ?? null,
      reason,
      area: profile?.area || profile?.city || "",
      radiusKm: VOLUNTEER_RADIUS_M / 1000,
      escalationDelaySec: Number(escalationDelaySec) >= 0 ? Number(escalationDelaySec) : 15,
    }).then((ack) => {
      setLiveReach(ack);
    });
  }, [activate, active, escalationDelaySec, gpsCoords, isAuthed, profile?.area, profile?.city, push, reason, startLiveWatch]);

  const cancelSOS = async () => {
    setLiveReach(null);
    await cancel(myActiveAlert?.id);

    const hid = historyIdRef.current;
    if (hid) {
      setHistory((list) =>
        list.map((e) => (e.id === hid ? { ...e, outcome: "Cancelled" } : e))
      );
      historyIdRef.current = null;
    }

    push({
      variant: "success",
      title: "SOS Cancelled",
      body: "Your emergency status is now Cancelled and all alerted users have been notified.",
    });
  };

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);

  const autoStartedRef = useRef(false);
  useEffect(() => {
    if (autoStartedRef.current || !isAuthed || active) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("sos") !== "1") return;
    autoStartedRef.current = true;
    window.history.replaceState(null, "", "/emergency");
    queueMicrotask(fireSOS);
  }, [isAuthed, active, fireSOS]);

  return (
    <div className="mx-auto max-w-[1280px] px-3.5 py-5 sm:px-6 sm:py-8 lg:py-10">
      {/* Guest Flagship Floating Pill Navbar */}
      {!isAuthed && (
        <div className="app-navbar mb-5 flex items-center justify-between gap-2 rounded-full px-3 py-2 sm:mb-7 sm:gap-3 sm:px-4 sm:py-2.5">
          <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
            <BrandWordmark href="/" size="sm" />
            <Link
              href="/"
              className="hidden items-center gap-1 text-[12px] font-medium text-zinc-500 hover:text-zinc-950 sm:inline-flex dark:text-zinc-400 dark:hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Home</span>
            </Link>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <span className="hidden text-[12px] text-zinc-500 md:inline dark:text-zinc-400">
              Guest mode: 999, Hospitals &amp; Offline First Aid ready
            </span>
            <ThemeToggle className="h-8! w-8!" />
            <Link href="/login" className="app-btn-primary px-3 py-1.5 text-[12px] sm:px-3.5">
              <span className="sm:hidden">Sign in</span>
              <span className="hidden sm:inline">Sign in for Live SOS</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      )}

      <PageHeader
        title="Emergency Response"
        meta={
          isAuthed ? (
            <StatusBadge tone={connected ? "blue" : "neutral"} dot mono>
              {connected ? "Live Beacon Ready" : "Offline · 999 Direct"}
            </StatusBadge>
          ) : (
            <StatusBadge tone="rose" dot>
              999 &amp; First Aid Active
            </StatusBadge>
          )
        }
        description="Instant one-tap SOS with zero countdown: alerts Family & Care Circle first, then escalates to nearby community volunteers with live Google Maps tracking and essential medical info."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/scan" className="app-btn-secondary px-3.5 py-2 text-[12.5px]">
              <QrCode className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <span>Scan QR Offline</span>
            </Link>
            <a href="tel:999" className="app-btn-danger px-4.5 py-2 text-[12.5px]">
              <PhoneCall className="h-3.5 w-3.5" />
              <span>Call 999 Dispatch</span>
            </a>
          </div>
        }
      />

      {/* Incoming Active Network Alert (never shown for the creator's own SOS) */}
      {isAuthed &&
        incomingAlert &&
        incomingAlert.userId !== user?.id &&
        incomingAlert.status !== "cancelled" &&
        (() => {
          const responders = incomingAlert.responders || [];
          const responded = responders.length > 0;
          const iResponded = Boolean(
            user?.id && responders.some((r) => r.userId && r.userId === user.id)
          );
          const gMapsUrl = googleMapsPinUrl(incomingAlert.lat, incomingAlert.lng);
          return (
            <div
              className={`app-panel-elevated mt-5 p-4 text-[13.5px] ${
                responded
                  ? "border-emerald-300 dark:border-emerald-800/80"
                  : "border-rose-300 dark:border-rose-800/80"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl border ${
                      responded
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/80 dark:bg-emerald-950/80 dark:text-emerald-300"
                        : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/80 dark:bg-rose-950/80 dark:text-rose-300"
                    }`}
                  >
                    {responded ? (
                      <CheckCircle2 className="h-4.5 w-4.5" />
                    ) : (
                      <AlertTriangle className="h-4.5 w-4.5" />
                    )}
                  </span>
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-50">
                      {incomingAlert.victim} needs immediate assistance
                    </p>
                    <p className="app-mono text-[12px] text-slate-600 dark:text-slate-400">
                      {incomingAlert.reason} · {incomingAlert.where}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {incomingAlert.id && (
                    <Link
                      href={`/emergency/${incomingAlert.id}`}
                      className="app-btn-secondary px-3.5 py-1.5 text-[12px]"
                    >
                      SOS Details
                    </Link>
                  )}
                  {gMapsUrl && (
                    <a
                      href={gMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="app-btn-blue px-3.5 py-1.5 text-[12px]"
                    >
                      Google Maps
                    </a>
                  )}
                  {incomingAlert.id && !iResponded && (
                    <button
                      type="button"
                      onClick={() => respond(incomingAlert.id)}
                      className="app-btn-emerald px-4 py-1.5 text-[12px]"
                    >
                      Respond
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={clearAlert}
                    className="app-btn-secondary px-3.5 py-1.5 text-[12px]"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
              {responded && (
                <p className="mt-2.5 flex items-center gap-1.5 text-[12px] font-medium text-emerald-700 dark:text-emerald-300">
                  <Users className="h-3.5 w-3.5" />
                  <span>
                    {responders.length} responding —{" "}
                    {responders.map((r) => r.name || "Responder").join(", ")}
                  </span>
                </p>
              )}
            </div>
          );
        })()}

      {/* Main Split: SOS Control Console (5 cols) + Live Responder Map (7 cols) */}
      <div className="mt-5 grid grid-cols-1 gap-4 sm:mt-6 sm:gap-5 lg:grid-cols-12 lg:items-stretch">
        <section className="app-panel-elevated relative flex min-w-0 flex-col overflow-hidden p-4.5 sm:p-6 lg:col-span-5">
          <SpecularTopLine tone="rose" />
          <PanelHeader
            icon={Siren}
            iconTone="rose"
            title="SOS Dispatch Console"
            subtitle={
              active
                ? "SOS Ongoing — live location & medical info active"
                : "Instant activation · No countdown"
            }
            action={
              <StatusBadge tone="rose" dot={active} mono>
                {active ? "SOS Ongoing" : "Instant"}
              </StatusBadge>
            }
          />

          <div className="flex flex-1 flex-col items-center justify-center py-4 text-center">
            {!isAuthed ? (
              <div className="w-full max-w-sm space-y-5">
                <div className="mx-auto inline-flex rounded-full border border-rose-500/20 bg-rose-500/[0.04] p-2.5 sm:p-3">
                  <a
                    href="tel:999"
                    className="grid h-36 w-36 place-items-center rounded-full bg-gradient-to-b from-rose-500 to-rose-600 font-landing-headline text-[21px] font-bold tracking-[-0.02em] text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.35),0_18px_38px_-14px_rgba(225,29,72,0.6)] transition-transform hover:scale-[1.02] active:scale-[0.97] sm:h-40 sm:w-40 sm:text-[22px]"
                  >
                    CALL 999
                  </a>
                </div>
                <p className="text-[13px] leading-relaxed text-zinc-500 sm:text-[13.5px] dark:text-zinc-400">
                  Live multi-stage SOS beacons require a free account so responders can verify alerts
                  and notify your saved family &amp; contacts.
                </p>
                <Link href="/login" className="app-btn-primary w-full px-5 py-2.5 text-[13px] sm:w-auto">
                  <span>Sign in to enable Live SOS</span>
                  <ChevronRight className="h-4 w-4" />
                </Link>
              </div>
            ) : !active ? (
              <div className="flex w-full flex-col items-center">
                <div className="mb-5 w-full">
                  <p className="mb-2 text-[12px] font-medium text-zinc-500 dark:text-zinc-400">
                    Select emergency reason (optional)
                  </p>
                  <div className="flex flex-wrap justify-center gap-1.5">
                    {REASONS.map((r) => {
                      const selected = reason === r;
                      return (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setReason(r)}
                          className={`cursor-pointer rounded-full border px-3.5 py-1 text-[12px] font-medium transition-colors ${
                            selected
                              ? "border-rose-500/40 bg-rose-500/[0.1] text-rose-600 dark:border-rose-400/40 dark:bg-rose-500/[0.16] dark:text-rose-300"
                              : "border-black/[0.08] bg-black/[0.025] text-zinc-600 hover:border-black/[0.16] hover:text-zinc-950 dark:border-white/[0.09] dark:bg-white/[0.035] dark:text-zinc-400 dark:hover:text-white"
                          }`}
                        >
                          {r}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Precision Hardware-Style Instant SOS Trigger */}
                <div className="mx-auto inline-flex rounded-full border border-rose-500/20 bg-rose-500/[0.045] p-2.5 sm:p-3 dark:border-rose-400/20 dark:bg-rose-500/[0.06]">
                  <button
                    type="button"
                    onClick={fireSOS}
                    className="grid h-36 w-36 cursor-pointer place-items-center rounded-full bg-gradient-to-b from-rose-500 to-rose-600 font-landing-headline text-[30px] font-bold tracking-[-0.02em] text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.35),0_18px_40px_-14px_rgba(225,29,72,0.58)] transition-[transform,filter] duration-150 hover:scale-[1.02] hover:brightness-105 active:scale-[0.97] sm:h-40 sm:w-40 sm:text-[32px]"
                  >
                    SOS
                  </button>
                </div>

                <p className="mt-4 text-[13px] font-semibold text-rose-700 dark:text-rose-400">
                  Press to activate SOS immediately (no countdown)
                </p>

                <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-medium">
                  <span className="app-mono rounded-full border border-rose-500/25 bg-rose-500/[0.08] px-2.5 py-0.5 text-rose-700 dark:text-rose-300">
                    1st: Family &amp; Care Circle (0s)
                  </span>
                  <span className="text-zinc-400">→</span>
                  <span className="app-mono rounded-full border border-blue-500/20 bg-blue-500/[0.08] px-2.5 py-0.5 text-blue-700 dark:text-blue-300">
                    2nd: Community Volunteers
                  </span>
                </div>

                <div className="mt-4 w-full rounded-xl border border-black/[0.06] bg-black/[0.02] p-3 text-left dark:border-white/[0.08] dark:bg-white/[0.025]">
                  <p className="mb-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    Escalate to community volunteers if unanswered after:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {ESCALATION_RULES.map((opt) => {
                      const sel = Number(escalationDelaySec) === opt.sec;
                      return (
                        <button
                          key={opt.sec}
                          type="button"
                          onClick={() => setEscalationDelaySec(opt.sec)}
                          className={`app-mono cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            sel
                              ? "border-blue-500/40 bg-blue-500/[0.12] text-blue-700 dark:border-blue-400/40 dark:text-blue-300"
                              : "border-black/[0.08] text-zinc-600 hover:text-zinc-950 dark:border-white/[0.09] dark:text-zinc-400 dark:hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <BeaconActive
                alertId={myActiveAlert?.id}
                elapsed={elapsed}
                connected={connected}
                watching={watching}
                notified={notified}
                recipients={recipients}
                responders={myActiveAlert?.responders || []}
                escalationDelaySec={activeDelay}
                reason={activeReason}
                onCancel={cancelSOS}
              />
            )}
          </div>
        </section>

        <section
          id="live-map"
          className="app-panel flex min-w-0 scroll-mt-24 flex-col p-4.5 sm:p-6 lg:col-span-7"
        >
          <PanelHeader
            icon={Radio}
            iconTone={activeSosAlerts.length > 0 ? "rose" : "blue"}
            title={
              activeSosAlerts.length > 0
                ? "Live Emergency Map · Active SOS"
                : "Live Location & Responders"
            }
            subtitle={
              focusedSos
                ? `Tracking ${focusedSos.victim || "Patient"} (${focusedSos.reason}) · ${focusedSos.lat.toFixed(4)}° N, ${focusedSos.lng.toFixed(4)}° E`
                : gpsCoords
                ? `${gpsCoords.lat.toFixed(4)}° N · ${gpsCoords.lng.toFixed(4)}° E`
                : "Share GPS so nearby care & responders match your coordinates"
            }
            action={
              <button
                type="button"
                onClick={requestLocation}
                className="app-btn-blue px-3.5 py-1.5 text-[12px]"
              >
                <LocateFixed className="h-3.5 w-3.5" />
                <span>
                  {geoLoading ? "Locating…" : gpsCoords ? "Update GPS" : "Share GPS"}
                </span>
              </button>
            }
          />

          {/* Live Active SOS Patient Selector & Map Tracking Strip (visible to all signed-in users) */}
          {isAuthed && activeSosAlerts.length > 0 && (
            <div className="mb-3 space-y-2 rounded-2xl border border-rose-500/30 bg-rose-500/[0.06] p-3 dark:border-rose-400/30 dark:bg-rose-500/[0.1]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusBadge tone="rose" dot mono>
                    {activeSosAlerts.length} Active SOS Live
                  </StatusBadge>
                  {activeSosAlerts.map((a) => {
                    const hasGps = typeof a.lat === "number" && typeof a.lng === "number";
                    const isFocused = focusedSos?.id === a.id;
                    const isMine = Boolean(user?.id && a.userId === user.id);
                    return (
                      <button
                        key={a.id}
                        type="button"
                        disabled={!hasGps}
                        onClick={() => hasGps && setSelectedSosId(a.id)}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition-colors disabled:cursor-default disabled:opacity-70 ${
                          isFocused
                            ? "border-rose-600 bg-rose-600 text-white"
                            : "border-rose-500/30 bg-white/90 text-rose-700 hover:bg-rose-50 dark:bg-zinc-900/80 dark:text-rose-300"
                        }`}
                      >
                        <Siren className="h-3 w-3 shrink-0" />
                        <span>
                          {a.victim || "Patient"}
                          {isMine ? " (You)" : ""}
                        </span>
                        {!hasGps && <span className="text-[10px] opacity-80">· GPS pending</span>}
                      </button>
                    );
                  })}
                </div>

                {focusedSos && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {focusedSos.id && (
                      <Link
                        href={`/emergency/${focusedSos.id}`}
                        className="app-btn-secondary px-2.5 py-1 text-[11.5px]"
                      >
                        SOS Details
                      </Link>
                    )}
                    {googleMapsDirectionsUrl(focusedSos.lat, focusedSos.lng, focusedSos.area) && (
                      <a
                        href={googleMapsDirectionsUrl(
                          focusedSos.lat,
                          focusedSos.lng,
                          focusedSos.area
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="app-btn-blue px-2.5 py-1 text-[11.5px]"
                      >
                        <Navigation className="h-3 w-3" />
                        <span>Directions</span>
                      </a>
                    )}
                    {focusedSos.userId !== user?.id &&
                      !(focusedSos.responders || []).some((r) => r.userId === user?.id) && (
                        <button
                          type="button"
                          onClick={() => respond(focusedSos.id)}
                          className="app-btn-emerald px-3 py-1 text-[11.5px]"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          <span>Respond</span>
                        </button>
                      )}
                  </div>
                )}
              </div>

              {!focusedSos && (
                <p className="text-[12px] text-rose-700 dark:text-rose-300">
                  Emergency SOS is active — waiting for patient&apos;s device GPS lock to pin their
                  exact coordinates on the map.
                </p>
              )}
            </div>
          )}

          <div className="h-[280px] min-h-[280px] w-full flex-1 overflow-hidden rounded-2xl border border-black/[0.08] sm:h-auto sm:min-h-[340px] dark:border-white/[0.09]">
            <MapView
              you={gpsCoords}
              center={gpsCoords ? [gpsCoords.lat, gpsCoords.lng] : MAP_FALLBACK_CENTER}
              focus={focusedSos ? [focusedSos.lat, focusedSos.lng] : null}
              markers={mapMarkers}
              radiusMeters={active && gpsCoords ? VOLUNTEER_RADIUS_M : 0}
              height="100%"
            />
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2 text-[12px]">
            {activeSosWithCoords.length > 0 && (
              <StatusBadge tone="rose" dot mono>
                {activeSosWithCoords.length} SOS pinned live
              </StatusBadge>
            )}
            {gpsCoords ? (
              <StatusBadge tone="blue" dot>
                GPS locked
              </StatusBadge>
            ) : (
              <StatusBadge tone="purple" dot>
                GPS not shared yet
              </StatusBadge>
            )}
            {isAuthed && (
              <StatusBadge tone="neutral" dot mono>
                {volunteers.length} volunteers online
              </StatusBadge>
            )}
            {active && gpsCoords && (
              <StatusBadge tone="rose" dot mono>
                {inRangeVolunteers.length} in 2 km range
              </StatusBadge>
            )}
            {geoError && <StatusBadge tone="purple">{geoError}</StatusBadge>}
          </div>
        </section>
      </div>

      {/* Quick Action 4-Tile Strip — Seamless Monochrome Glass with Refined Icon Accents */}
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
        <a
          href="tel:999"
          className="app-panel flex items-center justify-center gap-2 p-3.5 text-[12.5px] font-medium text-zinc-950 transition-colors hover:border-rose-500/35 sm:gap-2.5 sm:p-4 sm:text-[13px] dark:text-white dark:hover:border-rose-400/35"
        >
          <PhoneCall className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
          <span className="truncate">Call 999</span>
        </a>
        <button
          type="button"
          onClick={requestLocation}
          className="app-panel flex cursor-pointer items-center justify-center gap-2 p-3.5 text-[12.5px] font-medium text-zinc-950 transition-colors hover:border-blue-500/35 sm:gap-2.5 sm:p-4 sm:text-[13px] dark:text-white dark:hover:border-blue-400/35"
        >
          <LocateFixed className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
          <span className="truncate">Share GPS</span>
        </button>
        {isAuthed ? (
          <a
            href="#health-card"
            className="app-panel flex items-center justify-center gap-2 p-3.5 text-[12.5px] font-medium text-zinc-950 transition-colors hover:border-violet-500/35 sm:gap-2.5 sm:p-4 sm:text-[13px] dark:text-white dark:hover:border-violet-400/35"
          >
            <IdCard className="h-4 w-4 shrink-0 text-violet-600 dark:text-violet-400" />
            <span className="truncate">Health Card</span>
          </a>
        ) : (
          <Link
            href="/login"
            className="app-panel flex items-center justify-center gap-2 p-3.5 text-[12.5px] font-medium text-zinc-950 transition-colors hover:border-violet-500/35 sm:gap-2.5 sm:p-4 sm:text-[13px] dark:text-white dark:hover:border-violet-400/35"
          >
            <ShieldCheck className="h-4 w-4 shrink-0 text-violet-600 dark:text-violet-400" />
            <span className="truncate">Sign in</span>
          </Link>
        )}
        <Link
          href="/first-aid"
          className="app-panel flex items-center justify-center gap-2 p-3.5 text-[12.5px] font-medium text-zinc-950 transition-colors hover:border-blue-500/35 sm:gap-2.5 sm:p-4 sm:text-[13px] dark:text-white dark:hover:border-blue-400/35"
        >
          <HeartPulse className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
          <span className="truncate">Offline First Aid</span>
        </Link>
      </div>

      {/* Live Beacon Server Status Confirmation */}
      {active && liveReach && (
        <div className="app-panel mt-4 border-blue-500/25 px-4 py-3 text-[13px] font-medium text-blue-700 dark:text-blue-300">
          {liveReach.offline || liveReach.timeout
            ? "Server unreachable — live beacon could not be delivered. Call 999 or contact your family directly."
            : `Live beacon active — confirmed stage ${sosStage?.stage || liveReach.stage || 1} of 3.`}
        </div>
      )}

      {/* Volunteer Opt-In & Network Alerts */}
      {isAuthed && (
        <>
          <label className="app-panel mt-5 flex cursor-pointer items-center justify-between gap-4 p-4.5">
            <div className="flex items-center gap-3.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-violet-500/20 bg-violet-500/[0.08] text-violet-600 dark:border-violet-400/25 dark:bg-violet-500/[0.12] dark:text-violet-300">
                <Users className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[13.5px] font-semibold text-zinc-950 dark:text-white">
                  Volunteer Responder Opt-In
                </p>
                <p className="text-[12px] text-zinc-500 dark:text-zinc-400">
                  Receive nearby emergency alerts. Requires GPS permission so you appear to nearby
                  incidents.
                </p>
              </div>
            </div>
            <span
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                volunteerOptIn
                  ? "bg-blue-600"
                  : "bg-zinc-300 dark:bg-zinc-700"
              }`}
            >
              <input
                type="checkbox"
                checked={!!volunteerOptIn}
                onChange={(e) => setVolunteerOptIn(e.target.checked)}
                className="sr-only"
              />
              <span
                className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform ${
                  volunteerOptIn ? "translate-x-5.5" : "translate-x-1"
                }`}
              />
            </span>
          </label>

          <section className="mt-7">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-landing-headline text-[18px] font-semibold tracking-[-0.02em] text-slate-950 dark:text-white">
                Active Network Alerts
              </h2>
              <div className="flex items-center gap-3">
                <span className="app-mono text-[11.5px] text-slate-500 dark:text-slate-400">
                  {recentAlerts.length} in last 6h
                </span>
                <Link
                  href="/alerts"
                  className="inline-flex items-center gap-1 text-[12.5px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  <span>View all</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
            <NetworkAlerts limit={6} />
          </section>
        </>
      )}

      {/* Emergency Profile + Nearby Care */}
      <div className="mt-7 grid grid-cols-1 gap-5 sm:mt-8 sm:gap-6 lg:grid-cols-2">
        {isAuthed && (
          <section className="min-w-0">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-landing-headline text-[17px] font-semibold tracking-[-0.02em] text-slate-950 sm:text-[18px] dark:text-white">
                Emergency Profile
              </h2>
              <Link
                href="/scan"
                className="inline-flex items-center gap-1 text-[12.5px] font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                <QrCode className="h-3.5 w-3.5" />
                <span>Scan QR Offline</span>
              </Link>
            </div>
            <HealthCard
              profile={profile}
              contacts={contacts}
              publicCardToken={cardMeta?.publicCardToken || null}
              cardPrivacy={cardMeta?.cardPrivacy || null}
              latestVitals={latestVitals}
            />
            {(!profile?.bloodGroup || contacts.length === 0) && (
              <p className="mt-2.5 text-[12.5px] text-amber-700 dark:text-amber-300">
                Complete your{" "}
                <Link href="/profile" className="font-semibold underline">
                  profile &amp; contacts
                </Link>{" "}
                for a full emergency card.
              </p>
            )}
          </section>
        )}

        <section className={`min-w-0 ${isAuthed ? "" : "lg:col-span-2"}`}>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-landing-headline text-[17px] leading-snug font-semibold tracking-[-0.02em] text-slate-950 sm:text-[18px] dark:text-white">
              Nearby Hospitals, Clinics &amp; Pharmacies
            </h2>
            <Link
              href="/hospitals"
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[12.5px] font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              <span>Full Care Finder</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {!gpsCoords ? (
            <div className="app-panel p-4.5 sm:p-6">
              <div className="flex items-start gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800/80 dark:bg-blue-950/80 dark:text-blue-300">
                  <Hospital className="h-4.5 w-4.5" />
                </span>
                <div>
                  <p className="font-landing-headline text-[14.5px] font-semibold text-slate-900 dark:text-slate-50">
                    Enable GPS for live nearby care
                  </p>
                  <p className="mt-1 text-[13px] text-slate-500 dark:text-slate-400">
                    Share your GPS location to load nearby emergency rooms, clinics, and 24-hour
                    pharmacies.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={requestLocation}
                      className="app-btn-blue px-4 py-2 text-[12.5px]"
                    >
                      <LocateFixed className="h-3.5 w-3.5" />
                      <span>Share GPS</span>
                    </button>
                    <a href="tel:999" className="app-btn-danger px-4 py-2 text-[12.5px]">
                      <PhoneCall className="h-3.5 w-3.5" />
                      <span>Call 999</span>
                    </a>
                  </div>
                </div>
              </div>
            </div>
          ) : placesLoading ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((n) => (
                <div key={n} className="app-panel h-18 animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="space-y-2.5">
              {careList.map((h) => (
                <div
                  key={h.id}
                  className="app-panel flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-3 sm:flex-nowrap sm:gap-3 sm:px-4 sm:py-3.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-semibold text-slate-950 dark:text-white">
                      {h.name}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-slate-500 dark:text-slate-400">
                      <span className="capitalize">{h.category}</span>
                      <span>·</span>
                      <span className="app-mono font-medium text-blue-600 dark:text-blue-400">
                        {h.distanceLabel}
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {h.directions && (
                      <a
                        href={h.directions}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="app-btn-secondary px-3 py-1.5 text-[12px]"
                      >
                        <Navigation className="h-3.5 w-3.5" />
                        <span>Map</span>
                      </a>
                    )}
                    {h.phone ? (
                      <a
                        href={`tel:${h.phone.replace(/\s/g, "")}`}
                        className="app-btn-primary px-3.5 py-1.5 text-[12px]"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        <span>Call</span>
                      </a>
                    ) : (
                      <a href="tel:999" className="app-btn-danger px-3.5 py-1.5 text-[12px]">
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

      {/* Offline First Aid Quick Reference */}
      <section id="first-aid" className="mt-10 scroll-mt-24">
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <h2 className="font-landing-headline text-[18px] font-semibold tracking-[-0.02em] text-slate-950 dark:text-white">
            First Aid Library
          </h2>
          <StatusBadge tone="teal">Offline Ready</StatusBadge>
        </div>
        <div className="grid grid-cols-1 items-start gap-2.5 sm:grid-cols-2 sm:gap-3">
          {FIRST_AID.map((item) => (
            <FirstAidCard key={item.name} item={item} />
          ))}
        </div>
      </section>
    </div>
  );
}

function BeaconActive({
  alertId,
  elapsed,
  connected,
  watching,
  notified,
  recipients,
  responders = [],
  escalationDelaySec = 15,
  reason,
  onCancel,
}) {
  const stage2Delay = Math.floor(escalationDelaySec / 2);
  const dynamicDelays = { 1: 0, 2: stage2Delay, 3: escalationDelaySec };

  return (
    <div className="w-full text-left">
      <div className="flex items-center justify-between gap-2 border-b border-slate-900/[0.07] pb-3.5 dark:border-white/[0.07]">
        <div className="flex items-center gap-2">
          <Siren className="h-4 w-4 animate-pulse text-rose-600 dark:text-rose-400" />
          <span className="font-landing-headline text-[15px] font-semibold text-rose-700 dark:text-rose-400">
            SOS Ongoing · {reason}
          </span>
        </div>
        <span className="app-mono text-[12px] font-medium text-slate-500 dark:text-slate-400">
          {String(Math.floor(elapsed / 60)).padStart(2, "0")}:
          {String(elapsed % 60).padStart(2, "0")}
        </span>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <StatusBadge tone="rose" dot>
          Active · Only you can cancel
        </StatusBadge>
        {watching && (
          <StatusBadge tone="blue" dot>
            Live GPS streaming
          </StatusBadge>
        )}
      </div>

      {!connected && (
        <p className="mt-2.5 text-[12px] text-amber-700 dark:text-amber-300">
          Offline — server escalation paused. Call 999 directly.
        </p>
      )}

      {responders.length > 0 && (
        <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.09] px-3.5 py-2.5 text-[12.5px] font-medium text-emerald-800 dark:text-emerald-200">
          🚑 {responders.length} responder{responders.length > 1 ? "s" : ""} incoming:{" "}
          <strong>{responders.map((r) => r.name || "Responder").join(", ")}</strong>
        </div>
      )}

      <div className="mt-4 space-y-2.5">
        {BEACON_LEVELS.map((b) => {
          const reached = Boolean(notified[b.level]);
          const people = recipients[b.source] || [];
          const delaySec = dynamicDelays[b.level] ?? b.delay;
          const remaining = Math.max(0, delaySec - elapsed);
          return (
            <div
              key={b.level}
              className={`rounded-xl border p-3.5 transition-colors ${
                reached
                  ? "border-rose-500/35 bg-rose-500/[0.07]"
                  : "border-slate-900/[0.07] bg-white/50 dark:border-white/[0.07] dark:bg-white/[0.02]"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`app-mono inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold ${
                      reached
                        ? "bg-rose-600 text-white"
                        : "bg-slate-950/[0.06] text-slate-600 dark:bg-white/[0.08] dark:text-slate-300"
                    }`}
                  >
                    {b.num}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] leading-snug font-semibold text-slate-950 dark:text-white">
                      {b.label}
                    </p>
                    <p className="mt-0.5 text-[11.5px] leading-snug text-slate-500 dark:text-slate-400">
                      {reached && people.length ? people.join(", ") : b.desc}
                    </p>
                  </div>
                </div>
                <span
                  className={`app-mono shrink-0 text-[11.5px] font-medium ${
                    reached
                      ? "text-rose-700 dark:text-rose-400"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  {reached ? "Notified" : connected ? `+${remaining}s` : "Paused"}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        {alertId && (
          <Link
            href={`/emergency/${alertId}`}
            className="app-btn-secondary flex-1 px-4 py-2.5 text-[12.5px]"
          >
            View SOS Details
          </Link>
        )}
        <button
          type="button"
          onClick={onCancel}
          className="app-btn-danger flex-1 px-5 py-2.5 text-[13px]"
        >
          Cancel SOS
        </button>
      </div>
    </div>
  );
}

function FirstAidCard({ item }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="app-panel overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full cursor-pointer items-center justify-between gap-3 px-4.5 py-3.5 text-left transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
      >
        <span className="flex items-center gap-2.5 text-[13.5px] font-semibold text-zinc-950 dark:text-white">
          <span className="app-mono rounded-lg border border-blue-500/20 bg-blue-500/[0.08] px-2 py-0.5 text-[10.5px] font-semibold text-blue-700 dark:border-blue-400/25 dark:bg-blue-500/[0.12] dark:text-blue-300">
            {item.code}
          </span>
          <span>{item.name}</span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>
      {open && (
        <ol className="space-y-2.5 border-t border-black/[0.06] px-4.5 py-4 dark:border-white/[0.07]">
          {item.steps.map((s, i) => (
            <li
              key={i}
              className="flex items-start gap-2.5 text-[13px] leading-relaxed text-zinc-700 dark:text-zinc-300"
            >
              <span className="app-mono mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border border-violet-500/20 bg-violet-500/[0.08] text-[10.5px] font-semibold text-violet-700 dark:border-violet-400/25 dark:bg-violet-500/[0.12] dark:text-violet-300">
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
