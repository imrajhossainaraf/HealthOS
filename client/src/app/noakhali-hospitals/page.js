"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Ambulance,
  BedDouble,
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  Crosshair,
  HeartPulse,
  Mail,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  Search,
  ShieldAlert,
  Siren,
  X,
} from "lucide-react";
import MapView from "@/components/MapView";
import {
  EmptyState,
  MetricTile,
  PageHeader,
  PanelHeader,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";
import { noakhaliHospitalsApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { distanceKm } from "@/lib/geo";
import { useI18n } from "@/lib/i18n";
import { useLocation } from "@/lib/location";
import { googleMapsDirectionsUrl } from "@/lib/maps";
import {
  computeBedFreshness,
  filterNoakhaliHospitals,
  NOAKHALI_CENTER,
  NOAKHALI_HOSPITALS,
  NOAKHALI_TYPES,
  NOAKHALI_ZONES,
} from "@/lib/noakhaliHospitals";
import { useToast } from "@/lib/toast";

function telHref(phone) {
  const cleaned = String(phone || "").replace(/[^\d+]/g, "");
  return `tel:${cleaned}`;
}

function formatAgeLabel(ageMinutes, isBn) {
  if (ageMinutes === null || ageMinutes === undefined) {
    return isBn ? "কোনো লাইভ আপডেট নেই" : "No live update yet";
  }
  if (ageMinutes < 1) return isBn ? "এইমাত্র আপডেট" : "Just now";
  if (ageMinutes < 60) return isBn ? `${ageMinutes} মি. আগে` : `${ageMinutes}m ago`;
  const hrs = Math.round(ageMinutes / 60);
  if (hrs < 24) return isBn ? `${hrs} ঘণ্টা আগে` : `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  return isBn ? `${days} দিন আগে` : `${days}d ago`;
}

function statusBadgeProps(status, isStale, isBn) {
  if (!status || isStale) {
    return {
      tone: "neutral",
      label: isBn ? "ফোন করে নিশ্চিত হোন" : "Call desk to confirm",
    };
  }
  if (status === "available") {
    return {
      tone: "blue",
      label: isBn ? "সিট খালি আছে" : "Seats Available",
    };
  }
  if (status === "limited") {
    return {
      tone: "amber",
      label: isBn ? "সীমিত সিট" : "Limited Seats",
    };
  }
  if (status === "full") {
    return {
      tone: "rose",
      label: isBn ? "পূর্ণ / কল করুন" : "Full · Call Desk",
    };
  }
  return {
    tone: "neutral",
    label: isBn ? "ফোন করে নিশ্চিত হোন" : "Call desk to confirm",
  };
}

function roleLabel(role, isBn) {
  if (role === "hospital_staff") return isBn ? "হাসপাতাল স্টাফ" : "Hospital Staff";
  if (role === "volunteer") return isBn ? "ভলান্টিয়ার" : "Volunteer";
  return isBn ? "রোগী/স্বজন" : "Patient Family";
}

function typeBadge(type, isBn) {
  if (type === "government") {
    return { tone: "blue", label: isBn ? "সরকারি" : "Government" };
  }
  if (type === "private") {
    return { tone: "purple", label: isBn ? "বেসরকারি" : "Private Hospital" };
  }
  return { tone: "neutral", label: isBn ? "ডায়াগনস্টিক" : "Diagnostic" };
}

export default function NoakhaliHospitalsPage() {
  const { lang } = useI18n();
  const isBn = lang === "bn";
  const { status: authStatus } = useAuth();
  const { coords, request: requestGps, loading: gpsLoading } = useLocation();
  const toast = useToast();

  const [zone, setZone] = useState("all");
  const [type, setType] = useState("all");
  const [query, setQuery] = useState("");
  const [emergencyOnly, setEmergencyOnly] = useState(false);
  const [icuOnly, setIcuOnly] = useState(false);
  const [withLiveSeatsOnly, setWithLiveSeatsOnly] = useState(false);
  const [sortByDistance, setSortByDistance] = useState(false);

  const [reportsById, setReportsById] = useState({});
  const [loadingBeds, setLoadingBeds] = useState(true);
  const [nowMs, setNowMs] = useState(0);

  const [selectedHospitalId, setSelectedHospitalId] = useState(NOAKHALI_HOSPITALS[0].id);
  const [pinnedHospitalId, setPinnedHospitalId] = useState(null);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Modal state for live bed update
  const [modalHospital, setModalHospital] = useState(null);
  const [formStatus, setFormStatus] = useState("available");
  const [formGeneral, setFormGeneral] = useState("");
  const [formCabin, setFormCabin] = useState("");
  const [formIcu, setFormIcu] = useState("");
  const [formRole, setFormRole] = useState("patient_family");
  const [formNote, setFormNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadBeds = useCallback(
    async (focusId = null) => {
      setLoadingBeds(true);
      try {
        const res = await noakhaliHospitalsApi.getBeds(focusId || undefined);
        setReportsById(res?.reportsById || {});
        if (focusId && Array.isArray(res?.history)) {
          setHistory(res.history);
        }
        setNowMs(Date.now());
      } catch (err) {
        toast.push({
          title: isBn ? "লাইভ সিট তথ্য লোড হয়নি" : "Failed to load bed status",
          description: err?.message || "Please try again.",
          tone: "error",
        });
      } finally {
        setLoadingBeds(false);
      }
    },
    [isBn, toast]
  );

  useEffect(() => {
    let cancelled = false;
    noakhaliHospitalsApi
      .getBeds()
      .then((res) => {
        if (cancelled) return;
        setReportsById(res?.reportsById || {});
        setNowMs(Date.now());
        setLoadingBeds(false);
      })
      .catch(() => {
        if (cancelled) return;
        setNowMs(Date.now());
        setLoadingBeds(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedHospitalId) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) setHistoryLoading(true);
    });
    noakhaliHospitalsApi
      .getBeds(selectedHospitalId)
      .then((res) => {
        if (cancelled) return;
        setHistory(Array.isArray(res?.history) ? res.history : []);
        setHistoryLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setHistory([]);
        setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedHospitalId]);

  const effectiveNow = nowMs || 0;

  const filteredHospitals = useMemo(() => {
    const list = filterNoakhaliHospitals(NOAKHALI_HOSPITALS, {
      zone,
      type,
      query,
      emergencyOnly,
      icuOnly,
      withLiveSeatsOnly,
      reportsById,
      now: effectiveNow || undefined,
    });

    if (sortByDistance && coords) {
      return [...list].sort(
        (a, b) =>
          distanceKm([coords.lat, coords.lng], [a.lat, a.lng]) -
          distanceKm([coords.lat, coords.lng], [b.lat, b.lng])
      );
    }
    return list;
  }, [
    zone,
    type,
    query,
    emergencyOnly,
    icuOnly,
    withLiveSeatsOnly,
    reportsById,
    effectiveNow,
    sortByDistance,
    coords,
  ]);

  const stats = useMemo(() => {
    const totalFacilities = NOAKHALI_HOSPITALS.length;
    const totalOfficialBeds = NOAKHALI_HOSPITALS.reduce((s, h) => s + (h.officialBeds || 0), 0);
    const emergencyReadyCount = NOAKHALI_HOSPITALS.filter((h) => h.hasEmergency247).length;
    const icuOrNicuCount = NOAKHALI_HOSPITALS.filter((h) => h.hasIcu || h.hasNicu).length;
    const freshReportsCount = NOAKHALI_HOSPITALS.filter((h) => {
      const rep = reportsById[h.id];
      if (!rep) return false;
      return !computeBedFreshness(rep.updatedAt, effectiveNow || undefined).isStale;
    }).length;
    return {
      totalFacilities,
      totalOfficialBeds,
      emergencyReadyCount,
      icuOrNicuCount,
      freshReportsCount,
    };
  }, [reportsById, effectiveNow]);

  const selectedHospital = useMemo(
    () =>
      NOAKHALI_HOSPITALS.find((h) => h.id === selectedHospitalId) ||
      filteredHospitals[0] ||
      NOAKHALI_HOSPITALS[0],
    [selectedHospitalId, filteredHospitals]
  );

  const mapMarkers = useMemo(() => {
    return filteredHospitals.map((h) => {
      const isFocused = selectedHospital?.id === h.id;
      const color = isFocused
        ? "doctor"
        : h.type === "government"
        ? "hospital"
        : h.type === "private"
        ? "clinic"
        : "pharmacy";
      const rep = reportsById[h.id];
      const fresh = rep ? computeBedFreshness(rep.updatedAt, effectiveNow || undefined) : null;
      const statusText =
        rep && fresh && !fresh.isStale
          ? `${rep.status.toUpperCase()} (${formatAgeLabel(fresh.ageMinutes, false)})`
          : h.officialCapacityLabel;
      return {
        id: h.id,
        lat: h.lat,
        lng: h.lng,
        color,
        popup: `${isBn ? h.nameBn : h.name} — ${statusText}`,
      };
    });
  }, [filteredHospitals, selectedHospital, reportsById, effectiveNow, isBn]);

  const mapCenterAndZoom = useMemo(() => {
    if (zone === "sonaimuri") return { center: [23.028, 91.109], zoom: 13 };
    if (zone === "maijdee") return { center: [22.871, 91.097], zoom: 14 };
    if (zone === "chowmuhani") return { center: [22.946, 91.118], zoom: 14 };
    return { center: NOAKHALI_CENTER, zoom: 11 };
  }, [zone]);

  const mapFocus = useMemo(() => {
    if (!pinnedHospitalId) return null;
    const h = NOAKHALI_HOSPITALS.find((item) => item.id === pinnedHospitalId);
    return h ? [h.lat, h.lng] : null;
  }, [pinnedHospitalId]);

  const handleCopyPhone = useCallback(
    async (phone) => {
      try {
        await navigator.clipboard.writeText(phone);
        toast.push({
          title: isBn ? "নম্বর কপি হয়েছে" : "Phone copied",
          description: phone,
          tone: "success",
        });
      } catch {
        toast.push({
          title: phone,
          description: isBn ? "কল করতে নম্বরে ট্যাপ করুন" : "Tap the phone button to dial",
        });
      }
    },
    [isBn, toast]
  );

  const openReportModal = useCallback(
    (hospital) => {
      const existing = reportsById[hospital.id];
      setModalHospital(hospital);
      setFormStatus(existing?.status || "available");
      setFormGeneral(
        existing?.generalAvailable !== null && existing?.generalAvailable !== undefined
          ? String(existing.generalAvailable)
          : ""
      );
      setFormCabin(
        existing?.cabinAvailable !== null && existing?.cabinAvailable !== undefined
          ? String(existing.cabinAvailable)
          : ""
      );
      setFormIcu(
        existing?.icuAvailable !== null && existing?.icuAvailable !== undefined
          ? String(existing.icuAvailable)
          : ""
      );
      setFormRole(existing?.reporterRole || "patient_family");
      setFormNote("");
    },
    [reportsById]
  );

  const handleSubmitReport = async (e) => {
    e.preventDefault();
    if (!modalHospital || submitting) return;
    setSubmitting(true);
    try {
      const toNullableInt = (val) => {
        const trimmed = String(val || "").trim();
        if (!trimmed) return null;
        const n = Number(trimmed);
        return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
      };
      const payload = {
        hospitalId: modalHospital.id,
        status: formStatus,
        generalAvailable: toNullableInt(formGeneral),
        cabinAvailable: toNullableInt(formCabin),
        icuAvailable: toNullableInt(formIcu),
        reporterRole: formRole,
        note: formNote.trim(),
      };
      const res = await noakhaliHospitalsApi.reportBeds(payload);
      if (res?.report) {
        setReportsById((prev) => ({
          ...prev,
          [modalHospital.id]: res.report,
        }));
        setNowMs(Date.now());
        if (selectedHospitalId === modalHospital.id) {
          setHistory((prev) => [res.report, ...prev].slice(0, 5));
        }
      }
      toast.push({
        title: isBn ? "লাইভ সিট তথ্য আপডেট হয়েছে" : "Live seat status updated",
        description: isBn ? modalHospital.nameBn : modalHospital.name,
        tone: "success",
      });
      setModalHospital(null);
    } catch (err) {
      toast.push({
        title: isBn ? "আপডেট করা যায়নি" : "Could not update status",
        description: err?.message || "Please sign in and try again.",
        tone: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1280px] space-y-5 px-3.5 py-5 sm:space-y-6 sm:px-6 sm:py-7">
      <PageHeader
        title={isBn ? "নোয়াখালী ও সোনাইমুড়ী হাসপাতাল" : "Noakhali & Sonaimuri Hospitals"}
        description={
          isBn
            ? "সোনাইমুড়ী, মাইজদী (সদর) ও চৌমুহনীর সরকারি ও বেসরকারি হাসপাতালের জরুরি ফোন নম্বর, অনুমোদিত শয্যা এবং লাইভ সিটের অবস্থা।"
            : "Verified directories, 24/7 hotlines, official sanctioned bed capacities, and live community/staff seat reports across Sonaimuri, Maijdee (Sadar), and Chowmuhani."
        }
        meta={
          <StatusBadge tone="blue" dot>
            {isBn ? "১৫টি যাচাইকৃত কেন্দ্র" : "15 Verified Facilities"}
          </StatusBadge>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="tel:999"
              className="app-btn-danger px-3.5 py-2 text-[12.5px] font-semibold"
            >
              <Siren className="h-3.5 w-3.5" />
              <span>{isBn ? "জরুরি ৯৯৯" : "Emergency 999"}</span>
            </a>
            <button
              type="button"
              onClick={() => {
                requestGps();
                setSortByDistance(true);
              }}
              disabled={gpsLoading}
              className="app-btn-blue px-3.5 py-2 text-[12.5px]"
            >
              <Crosshair className="h-3.5 w-3.5" />
              <span>
                {gpsLoading
                  ? isBn
                    ? "লোকেশন খুঁজছে…"
                    : "Locating…"
                  : coords
                  ? isBn
                    ? "দূরত্ব অনুযায়ী"
                    : "Sorted by GPS"
                  : isBn
                  ? "আমার দূরত্ব দেখুন"
                  : "Use GPS Distance"}
              </span>
            </button>
          </div>
        }
      />

      {/* 4-KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile
          icon={Building2}
          tone="blue"
          label={isBn ? "মোট হাসপাতাল" : "Verified Facilities"}
          value={stats.totalFacilities}
          unit={isBn ? "৩টি এলাকা" : "3 zones"}
          subtext={isBn ? "সোনাইমুড়ী (৬), মাইজদী (৫), চৌমুহনী (৪)" : "Sonaimuri (6), Maijdee (5), Chowmuhani (4)"}
        />
        <MetricTile
          icon={BedDouble}
          tone="purple"
          label={isBn ? "মোট অনুমোদিত শয্যা" : "Sanctioned Capacity"}
          value={`${stats.totalOfficialBeds}+`}
          unit={isBn ? "শয্যা ও কেবিন" : "beds & cabins"}
          subtext={isBn ? "সরকারি ও বেসরকারি অনুমোদিত আসন" : "Combined official capacity"}
        />
        <MetricTile
          icon={HeartPulse}
          tone="rose"
          label={isBn ? "২৪/৭ জরুরি ও আইসিইউ" : "24/7 Emergency & ICU"}
          value={stats.emergencyReadyCount}
          unit={`${stats.icuOrNicuCount} ICU/NICU`}
          subtext={isBn ? "তাৎক্ষণিক ভর্তির আগে কল করুন" : "Call front desk before ambulance dispatch"}
        />
        <MetricTile
          icon={Clock}
          tone="blue"
          label={isBn ? "লাইভ সিট রিপোর্ট" : "Live Seat Reports"}
          value={stats.freshReportsCount}
          unit={isBn ? "সক্রিয় (<১২ ঘণ্টা)" : "active (<12h)"}
          badge={loadingBeds ? (isBn ? "লোড হচ্ছে" : "Syncing") : isBn ? "লাইভ বোর্ড" : "Live Board"}
          badgeTone={stats.freshReportsCount > 0 ? "blue" : "neutral"}
          subtext={
            isBn
              ? "স্টাফ ও রোগীর স্বজনদের দেওয়া সর্বশেষ তথ্য"
              : "Staff & family crowd updates · Call if unreported"
          }
        />
      </div>

      {/* Filters & Search */}
      <section className="app-panel space-y-3.5 p-4 sm:p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                isBn
                  ? "হাসপাতালের নাম, রোড বা সেবা খুঁজুন (যেমন: Sadar, NICU, Sonaimuri)…"
                  : "Search hospital, road, ICU, NICU, maternity, or phone…"
              }
              className="app-input w-full pl-10"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEmergencyOnly((v) => !v)}
              aria-pressed={emergencyOnly}
              className={`rounded-full border px-3.5 py-2 text-[12px] font-medium transition-colors ${
                emergencyOnly
                  ? "border-rose-500/35 bg-rose-500/[0.1] text-rose-700 dark:border-rose-400/35 dark:bg-rose-500/[0.15] dark:text-rose-300"
                  : "border-black/[0.09] bg-white text-zinc-600 hover:text-zinc-950 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:text-white"
              }`}
            >
              {isBn ? "২৪/৭ জরুরি" : "24/7 Emergency"}
            </button>
            <button
              type="button"
              onClick={() => setIcuOnly((v) => !v)}
              aria-pressed={icuOnly}
              className={`rounded-full border px-3.5 py-2 text-[12px] font-medium transition-colors ${
                icuOnly
                  ? "border-violet-500/35 bg-violet-500/[0.1] text-violet-700 dark:border-violet-400/35 dark:bg-violet-500/[0.15] dark:text-violet-300"
                  : "border-black/[0.09] bg-white text-zinc-600 hover:text-zinc-950 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:text-white"
              }`}
            >
              ICU / NICU
            </button>
            <button
              type="button"
              onClick={() => setWithLiveSeatsOnly((v) => !v)}
              aria-pressed={withLiveSeatsOnly}
              className={`rounded-full border px-3.5 py-2 text-[12px] font-medium transition-colors ${
                withLiveSeatsOnly
                  ? "border-blue-500/35 bg-blue-500/[0.1] text-blue-700 dark:border-blue-400/35 dark:bg-blue-500/[0.15] dark:text-blue-300"
                  : "border-black/[0.09] bg-white text-zinc-600 hover:text-zinc-950 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:text-white"
              }`}
            >
              {isBn ? "শুধু সিট খালি থাকা" : "Live Seats Only"}
            </button>
            <button
              type="button"
              onClick={() => loadBeds(selectedHospitalId)}
              disabled={loadingBeds}
              className="app-btn-secondary px-3.5 py-2 text-[12px]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingBeds ? "animate-spin" : ""}`} />
              <span>{isBn ? "রিফ্রেশ" : "Refresh"}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-black/[0.06] pt-3.5 lg:flex-row lg:items-center lg:justify-between dark:border-white/[0.07]">
          <div role="tablist" aria-label="Noakhali zones" className="app-pill-tabs overflow-x-auto">
            {NOAKHALI_ZONES.map((z) => (
              <button
                key={z.id}
                role="tab"
                type="button"
                aria-selected={zone === z.id}
                data-active={zone === z.id}
                onClick={() => {
                  setZone(z.id);
                  setPinnedHospitalId(null);
                }}
                className="app-pill-tab shrink-0"
              >
                {isBn ? z.labelBn : z.labelEn}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              aria-label={isBn ? "হাসপাতালের ধরন" : "Facility type"}
              className="app-select py-2 sm:w-auto sm:text-[13px]"
            >
              {NOAKHALI_TYPES.map((tp) => (
                <option key={tp.id} value={tp.id}>
                  {isBn ? tp.labelBn : tp.labelEn}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Main Split View: Hospital Cards + Sticky Interactive Map */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          {filteredHospitals.length === 0 ? (
            <EmptyState
              icon={Building2}
              title={isBn ? "কোনো হাসপাতাল পাওয়া যায়নি" : "No matching hospitals found"}
              description={
                isBn
                  ? "ফিল্টার পরিবর্তন করুন অথবা সব এলাকা দেখুন।"
                  : "Try clearing one of your zone, ICU, or live seat filters."
              }
              action={
                <button
                  type="button"
                  onClick={() => {
                    setZone("all");
                    setType("all");
                    setQuery("");
                    setEmergencyOnly(false);
                    setIcuOnly(false);
                    setWithLiveSeatsOnly(false);
                  }}
                  className="app-btn-primary rounded-xl px-4 py-2 text-[12.5px] font-semibold"
                >
                  {isBn ? "সব ফিল্টার রিসেট" : "Reset All Filters"}
                </button>
              }
            />
          ) : (
            filteredHospitals.map((h) => {
              const report = reportsById[h.id] || null;
              const freshness = computeBedFreshness(report?.updatedAt, effectiveNow || undefined);
              const badge = statusBadgeProps(report?.status, freshness.isStale, isBn);
              const tBadge = typeBadge(h.type, isBn);
              const isSelected = selectedHospital?.id === h.id;
              const dist = coords ? distanceKm([coords.lat, coords.lng], [h.lat, h.lng]) : null;
              const hasNumericCounts =
                report &&
                !freshness.isStale &&
                (report.generalAvailable !== null ||
                  report.cabinAvailable !== null ||
                  report.icuAvailable !== null);

              return (
                <article
                  key={h.id}
                  className={`app-panel group p-4 transition sm:p-5 ${
                    isSelected
                      ? "ring-2 ring-blue-500/45 dark:ring-blue-400/40"
                      : "hover:border-black/15 dark:hover:border-white/20"
                  }`}
                >
                  {h.image && (
                    <div className="relative mb-3.5 h-44 w-full overflow-hidden rounded-xl border border-black/[0.06] sm:h-48 dark:border-white/[0.08]">
                      <Image
                        src={h.image}
                        alt={isBn ? h.nameBn : h.name}
                        fill
                        sizes="(max-width: 1024px) 100vw, 55vw"
                        className="object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-black/10"
                      />
                      <span className="absolute top-2.5 right-2.5 rounded-full border border-white/25 bg-black/55 px-2.5 py-0.5 text-[10.5px] font-medium text-white backdrop-blur-sm">
                        {h.imageType === "official"
                          ? isBn
                            ? "অফিসিয়াল ছবি"
                            : "Official Photo"
                          : isBn
                          ? "প্রতিষ্ঠানের চিত্র"
                          : "Facility Preview"}
                      </span>
                    </div>
                  )}

                  {/* Header Row */}
                  <div className="flex flex-wrap items-start justify-between gap-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge tone={tBadge.tone}>{tBadge.label}</StatusBadge>
                        <StatusBadge tone="neutral">
                          {isBn ? h.zoneLabelBn : h.zoneLabel}
                        </StatusBadge>
                        {dist !== null && (
                          <StatusBadge tone="blue" mono>
                            {dist.toFixed(1)} km
                          </StatusBadge>
                        )}
                      </div>
                      <h3 className="font-landing-headline mt-2 text-[16.5px] leading-snug font-semibold tracking-[-0.02em] text-zinc-950 dark:text-white">
                        {isBn ? h.nameBn : h.name}
                      </h3>
                      <p className="text-[12px] text-zinc-500 dark:text-zinc-400">
                        {isBn ? h.name : h.nameBn}
                      </p>
                      <p className="mt-1.5 flex items-start gap-1.5 text-[12.5px] text-zinc-600 dark:text-zinc-300">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
                        <span>{isBn ? h.addressBn : h.address}</span>
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-1.5">
                      <StatusBadge tone={badge.tone} dot>
                        {badge.label}
                      </StatusBadge>
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {report
                          ? `${formatAgeLabel(freshness.ageMinutes, isBn)} · ${roleLabel(
                              report.reporterRole,
                              isBn
                            )}`
                          : isBn
                          ? "সরাসরি কল করে সিট জানুন"
                          : "No live report · Call desk"}
                      </span>
                    </div>
                  </div>

                  {/* Capability Chips */}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {h.hasEmergency247 && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-rose-500/10 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                        <ShieldAlert className="h-3 w-3" />
                        {isBn ? "২৪/৭ জরুরি" : "24/7 Emergency"}
                      </span>
                    )}
                    {h.hasIcu && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-violet-500/10 px-2 py-0.5 text-[11px] font-medium text-violet-700 dark:text-violet-300">
                        ICU
                      </span>
                    )}
                    {h.hasNicu && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-blue-500/10 px-2 py-0.5 text-[11px] font-medium text-blue-700 dark:text-blue-300">
                        NICU
                      </span>
                    )}
                    {h.hasCabin && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-black/[0.045] px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:bg-white/[0.07] dark:text-zinc-300">
                        {isBn ? "কেবিন সুবিধা" : "Cabins"}
                      </span>
                    )}
                    {h.hasAmbulance && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-black/[0.045] px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:bg-white/[0.07] dark:text-zinc-300">
                        <Ambulance className="h-3 w-3" />
                        {isBn ? "অ্যাম্বুলেন্স" : "Ambulance"}
                      </span>
                    )}
                  </div>

                  {/* Seat & Bed Availability Panel */}
                  <div className="app-inset mt-3.5 rounded-2xl p-3 sm:p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold tracking-wider text-zinc-500 uppercase dark:text-zinc-400">
                          {isBn ? "অনুমোদিত ধারণক্ষমতা" : "Official Capacity"}
                        </span>
                        <p className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100">
                          {isBn ? h.officialCapacityLabelBn : h.officialCapacityLabel}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openReportModal(h)}
                        className="app-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11.5px] font-semibold"
                      >
                        <BedDouble className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                        {isBn ? "সিট তথ্য আপডেট করুন" : "Update Seat Status"}
                      </button>
                    </div>

                    {hasNumericCounts ? (
                      <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-black/[0.06] pt-2.5 dark:border-white/[0.07]">
                        <div className="rounded-xl bg-white/75 px-2.5 py-1.5 dark:bg-black/30">
                          <span className="block text-[10.5px] text-zinc-500 dark:text-zinc-400">
                            {isBn ? "জেনারেল বেড" : "General Beds"}
                          </span>
                          <span className="app-mono text-[14px] font-semibold text-zinc-950 dark:text-white">
                            {report.generalAvailable ?? "—"}
                          </span>
                        </div>
                        <div className="rounded-xl bg-white/75 px-2.5 py-1.5 dark:bg-black/30">
                          <span className="block text-[10.5px] text-zinc-500 dark:text-zinc-400">
                            {isBn ? "কেবিন" : "Cabins"}
                          </span>
                          <span className="app-mono text-[14px] font-semibold text-zinc-950 dark:text-white">
                            {report.cabinAvailable ?? "—"}
                          </span>
                        </div>
                        <div className="rounded-xl bg-white/75 px-2.5 py-1.5 dark:bg-black/30">
                          <span className="block text-[10.5px] text-zinc-500 dark:text-zinc-400">
                            ICU / NICU
                          </span>
                          <span className="app-mono text-[14px] font-semibold text-zinc-950 dark:text-white">
                            {report.icuAvailable ?? "—"}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-2 border-t border-black/[0.06] pt-2 text-[12px] text-zinc-500 dark:border-white/[0.07] dark:text-zinc-400">
                        {h.type === "diagnostic"
                          ? isBn
                            ? "এটি আউটপেশেন্ট ডায়াগনস্টিক ও কনসালটেশন সেন্টার (ভর্তি শয্যা নেই)।"
                            : "Outpatient diagnostic & consultation center (no inpatient wards)."
                          : freshness.tier === "stale"
                          ? isBn
                            ? "সর্বশেষ রিপোর্ট ১২ ঘণ্টার বেশি পুরনো — ভর্তির আগে নিচের নম্বরে কল করে সিট নিশ্চিত করুন।"
                            : "Last crowd report is over 12h old — call front desk below to confirm current seat availability."
                          : isBn
                          ? "হাসপাতালের রিসেপশনে কল করে তাৎক্ষণিক কেবিন বা শয্যা খালি আছে কিনা জানুন অথবা লাইভ তথ্য শেয়ার করুন।"
                          : "Call the hospital desk directly to confirm immediate ward/cabin seats, or post a verified desk update."}
                      </p>
                    )}

                    {report?.note && !freshness.isStale && (
                      <p className="mt-2 text-[11.5px] text-zinc-600 italic dark:text-zinc-300">
                        “{report.note}”
                      </p>
                    )}
                  </div>

                  {/* Services tags */}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {h.services.map((svc) => (
                      <span
                        key={svc}
                        className="rounded-md border border-black/[0.06] px-2 py-0.5 text-[11px] text-zinc-600 dark:border-white/[0.08] dark:text-zinc-400"
                      >
                        {svc}
                      </span>
                    ))}
                  </div>

                  {/* Contacts & Map Actions */}
                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] pt-3 dark:border-white/[0.07]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {h.phones.map((ph) => (
                        <div key={ph} className="inline-flex items-center">
                          <a
                            href={telHref(ph)}
                            className="app-btn-primary inline-flex items-center gap-1.5 rounded-l-xl px-2.5 py-1.5 text-[12px] font-medium"
                          >
                            <Phone className="h-3 w-3" />
                            <span className="app-mono">{ph}</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => handleCopyPhone(ph)}
                            title={isBn ? "নম্বর কপি করুন" : "Copy number"}
                            className="inline-flex items-center rounded-r-xl border border-l-0 border-black/[0.1] bg-black/[0.03] px-2 py-1.5 text-zinc-600 hover:bg-black/[0.07] dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-zinc-300"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                      {h.email && (
                        <a
                          href={`mailto:${h.email}`}
                          className="app-btn-secondary inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11.5px]"
                        >
                          <Mail className="h-3 w-3" />
                          <span className="hidden sm:inline">{h.email}</span>
                          <span className="sm:hidden">Email</span>
                        </a>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedHospitalId(h.id);
                          setPinnedHospitalId(h.id);
                        }}
                        className={`rounded-xl border px-2.5 py-1.5 text-[12px] font-medium transition ${
                          pinnedHospitalId === h.id
                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                            : isSelected
                            ? "border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300"
                            : "border-black/[0.08] text-zinc-600 hover:bg-black/[0.04] dark:border-white/[0.1] dark:text-zinc-300"
                        }`}
                      >
                        {pinnedHospitalId === h.id
                          ? isBn
                            ? "ম্যাপে পিন করা"
                            : "Pinned"
                          : isBn
                          ? "ম্যাপে দেখুন"
                          : "Pin"}
                      </button>
                      <a
                        href={googleMapsDirectionsUrl(h.lat, h.lng)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="app-btn-secondary inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[12px] font-medium"
                      >
                        <Navigation className="h-3.5 w-3.5" />
                        {isBn ? "দিকনির্দেশনা" : "Directions"}
                      </a>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Sticky Interactive Map & Selected Facility Activity */}
        <aside className="space-y-4 lg:col-span-5">
          <div className="app-panel space-y-4 p-4 sm:p-5 lg:sticky lg:top-28">
            <PanelHeader
              icon={MapPin}
              iconTone="blue"
              title={isBn ? "নোয়াখালী ও সোনাইমুড়ী ম্যাপ" : "Noakhali & Sonaimuri Map"}
              subtitle={
                selectedHospital
                  ? isBn
                    ? selectedHospital.nameBn
                    : selectedHospital.name
                  : isBn
                  ? "পিন ট্যাপ করে বিস্তারিত দেখুন"
                  : "Tap any hospital pin for details"
              }
              action={
                pinnedHospitalId ? (
                  <button
                    type="button"
                    onClick={() => setPinnedHospitalId(null)}
                    className="app-btn-secondary px-2.5 py-1 text-[11px]"
                  >
                    {isBn ? "সব পিন দেখুন" : "Reset Map"}
                  </button>
                ) : null
              }
            />

            <div className="h-[340px] overflow-hidden rounded-2xl border border-black/[0.08] sm:h-[380px] dark:border-white/[0.08]">
              <MapView
                center={mapCenterAndZoom.center}
                zoom={mapCenterAndZoom.zoom}
                you={coords ? { lat: coords.lat, lng: coords.lng } : null}
                focus={mapFocus}
                markers={mapMarkers}
                height="100%"
                onSelectMarker={(m) => {
                  if (m?.id) {
                    setSelectedHospitalId(m.id);
                    setPinnedHospitalId(m.id);
                  }
                }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-500 dark:text-zinc-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-600" />
                {isBn ? "সরকারি" : "Government"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
                {isBn ? "বেসরকারি" : "Private"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-violet-600" />
                {isBn ? "ডায়াগনস্টিক" : "Diagnostic"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-600 ring-2 ring-emerald-400/40" />
                {isBn ? "নির্বাচিত" : "Selected"}
              </span>
            </div>

            {selectedHospital && (
              <div className="app-inset space-y-2.5 rounded-2xl p-3.5">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    {selectedHospital.image && (
                      <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded-xl border border-black/[0.08] dark:border-white/[0.1]">
                        <Image
                          src={selectedHospital.image}
                          alt={isBn ? selectedHospital.nameBn : selectedHospital.name}
                          fill
                          sizes="80px"
                          className="object-cover"
                        />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold tracking-wider text-zinc-500 uppercase dark:text-zinc-400">
                        {isBn ? "সাম্প্রতিক সিট আপডেট লগ" : "Recent Seat Update Log"}
                      </p>
                      <h4 className="font-landing-headline text-[14px] leading-snug font-semibold text-zinc-950 dark:text-white">
                        {isBn ? selectedHospital.nameBn : selectedHospital.name}
                      </h4>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openReportModal(selectedHospital)}
                    className="shrink-0 text-[11.5px] font-semibold text-blue-600 hover:underline dark:text-blue-400"
                  >
                    + {isBn ? "আপডেট দিন" : "Post Update"}
                  </button>
                </div>

                {historyLoading ? (
                  <p className="text-[12px] text-zinc-500">
                    {isBn ? "লগ লোড হচ্ছে…" : "Loading recent updates…"}
                  </p>
                ) : history.length === 0 ? (
                  <p className="text-[12px] text-zinc-500 dark:text-zinc-400">
                    {isBn
                      ? "এখনো কোনো কমিউনিটি বা স্টাফ রিপোর্ট পাওয়া যায়নি। হাসপাতালে কল করে নিশ্চিত হয়ে তথ্য শেয়ার করতে পারেন।"
                      : "No seat status reports posted yet for this facility. Call desk to confirm and share an update for others."}
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {history.map((item) => {
                      const fr = computeBedFreshness(item.updatedAt, effectiveNow || undefined);
                      return (
                        <li
                          key={item.id}
                          className="rounded-xl border border-black/[0.06] bg-white/75 px-3 py-2 text-[12px] dark:border-white/[0.08] dark:bg-black/30"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-zinc-900 capitalize dark:text-zinc-100">
                              {item.status} · {roleLabel(item.reporterRole, isBn)}
                            </span>
                            <span className="text-[11px] text-zinc-500">
                              {formatAgeLabel(fr.ageMinutes, isBn)}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11.5px] text-zinc-600 dark:text-zinc-300">
                            {item.generalAvailable !== null && `Gen: ${item.generalAvailable} `}
                            {item.cabinAvailable !== null && `· Cabin: ${item.cabinAvailable} `}
                            {item.icuAvailable !== null && `· ICU: ${item.icuAvailable}`}
                          </div>
                          {item.note && (
                            <p className="mt-0.5 text-[11px] text-zinc-500 italic">{item.note}</p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Live Bed Update Modal */}
      {modalHospital && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="app-panel relative w-full max-w-lg p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3 border-b border-black/[0.07] pb-3.5 dark:border-white/[0.08]">
              <div>
                <p className="text-[11px] font-semibold tracking-wider text-blue-600 uppercase dark:text-blue-400">
                  {isBn ? "লাইভ সিট / বেড আপডেট" : "Report Live Seat Availability"}
                </p>
                <h3 className="font-landing-headline mt-0.5 text-[17px] font-semibold text-zinc-950 dark:text-white">
                  {isBn ? modalHospital.nameBn : modalHospital.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalHospital(null)}
                className="rounded-lg p-1 text-zinc-500 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {authStatus !== "authed" ? (
              <div className="mt-4 space-y-4">
                <p className="text-[13px] leading-relaxed text-zinc-600 dark:text-zinc-300">
                  {isBn
                    ? "ভুয়া তথ্য প্রতিরোধের জন্য সিট/বেড স্ট্যাটাস আপডেট করতে HealthORE অ্যাকাউন্টে লগইন করতে হবে। লগইন ছাড়াই আপনি হাসপাতালের নম্বর ও ম্যাপ ব্যবহার করতে পারবেন।"
                    : "Sign in to your HealthORE account to post verified bed/cabin availability updates (helps prevent spam). Viewing directories and dialing hospital hotlines always works without signing in."}
                </p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setModalHospital(null)}
                    className="app-btn-secondary rounded-xl px-4 py-2 text-[12.5px]"
                  >
                    {isBn ? "বন্ধ করুন" : "Cancel"}
                  </button>
                  <Link
                    href="/login"
                    className="app-btn-primary rounded-xl px-4 py-2 text-[12.5px] font-semibold"
                  >
                    {isBn ? "লগইন করুন" : "Sign In to Update"}
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitReport} className="mt-4 space-y-4">
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-zinc-700 dark:text-zinc-300">
                    {isBn ? "বর্তমান সিট অবস্থা" : "Current Seat Status"}
                  </label>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {[
                      { id: "available", labelEn: "Available", labelBn: "খালি আছে" },
                      { id: "limited", labelEn: "Limited", labelBn: "সীমিত" },
                      { id: "full", labelEn: "Full", labelBn: "পূর্ণ" },
                      { id: "unknown", labelEn: "Uncertain", labelBn: "অনিশ্চিত" },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setFormStatus(opt.id)}
                        className={`rounded-xl border px-3 py-2 text-[12px] font-semibold transition ${
                          formStatus === opt.id
                            ? "border-blue-500 bg-blue-500/12 text-blue-700 dark:text-blue-300"
                            : "border-black/[0.08] text-zinc-600 dark:border-white/[0.1] dark:text-zinc-300"
                        }`}
                      >
                        {isBn ? opt.labelBn : opt.labelEn}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[11.5px] font-medium text-zinc-600 dark:text-zinc-400">
                      {isBn ? "জেনারেল বেড" : "General Beds"}
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="1000"
                      value={formGeneral}
                      onChange={(e) => setFormGeneral(e.target.value)}
                      placeholder="e.g. 6"
                      className="app-input w-full"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11.5px] font-medium text-zinc-600 dark:text-zinc-400">
                      {isBn ? "কেবিন" : "Cabins"}
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="500"
                      value={formCabin}
                      onChange={(e) => setFormCabin(e.target.value)}
                      placeholder="e.g. 2"
                      className="app-input w-full"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11.5px] font-medium text-zinc-600 dark:text-zinc-400">
                      ICU / NICU
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="200"
                      value={formIcu}
                      onChange={(e) => setFormIcu(e.target.value)}
                      placeholder="e.g. 1"
                      className="app-input w-full"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-zinc-700 dark:text-zinc-300">
                    {isBn ? "আপনি কে?" : "Your Source / Role"}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: "hospital_staff", labelEn: "Hospital Staff", labelBn: "হাসপাতাল স্টাফ" },
                      { id: "patient_family", labelEn: "Patient Family", labelBn: "রোগীর স্বজন" },
                      { id: "volunteer", labelEn: "Volunteer", labelBn: "ভলান্টিয়ার" },
                    ].map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setFormRole(r.id)}
                        className={`rounded-xl border px-2.5 py-2 text-[11.5px] font-medium transition ${
                          formRole === r.id
                            ? "border-violet-500 bg-violet-500/12 text-violet-700 dark:text-violet-300"
                            : "border-black/[0.08] text-zinc-600 dark:border-white/[0.1] dark:text-zinc-300"
                        }`}
                      >
                        {isBn ? r.labelBn : r.labelEn}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[12px] font-medium text-zinc-700 dark:text-zinc-300">
                    {isBn ? "নোট (ঐচ্ছিক)" : "Desk Note (Optional)"}
                  </label>
                  <input
                    type="text"
                    maxLength={240}
                    value={formNote}
                    onChange={(e) => setFormNote(e.target.value)}
                    placeholder={
                      isBn
                        ? "যেমন: রিসেপশন থেকে জানা গেছে ২টি নন-এসি কেবিন খালি"
                        : "e.g., Confirmed 2 non-AC cabins open at reception desk"
                    }
                    className="app-input w-full"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalHospital(null)}
                    className="app-btn-secondary rounded-xl px-4 py-2 text-[12.5px]"
                  >
                    {isBn ? "বাতিল" : "Cancel"}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="app-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-[12.5px] font-semibold"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {submitting
                      ? isBn
                        ? "সংরক্ষণ হচ্ছে…"
                        : "Saving…"
                      : isBn
                      ? "আপডেট পোস্ট করুন"
                      : "Post Live Update"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
