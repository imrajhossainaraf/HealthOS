"use client";

import Link from "next/link";
import { useDeferredValue, useEffect, useState } from "react";
import {
  CalendarCheck,
  Hospital,
  Stethoscope,
  Pill,
  MapPin,
  Search,
  Star,
  Phone,
  Navigation,
  Clock,
  LocateFixed,
  RefreshCw,
} from "lucide-react";
import { useLocation } from "@/lib/location";
import {
  fetchNearbyPlaces,
  geocodeArea,
  placePhotoUrl,
  directionsUrl,
} from "@/lib/hospitals";
import MapView from "@/components/MapView";
import {
  EmptyState,
  PageHeader,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";

const TABS = [
  { id: "all", label: "All Care" },
  { id: "hospital", label: "Hospitals" },
  { id: "clinic", label: "Clinics" },
  { id: "pharmacy", label: "Medical Stores" },
];

const RADII = [
  { value: 3000, label: "3 km" },
  { value: 5000, label: "5 km" },
  { value: 10000, label: "10 km" },
  { value: 25000, label: "25 km" },
];

const CATEGORY_META = {
  hospital: {
    label: "Hospital",
    Icon: Hospital,
    tone: "rose",
    marker: "hospital",
    tile: "border-black/[0.07] bg-black/[0.025] text-rose-600 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-rose-400",
  },
  clinic: {
    label: "Clinic",
    Icon: Stethoscope,
    tone: "blue",
    marker: "clinic",
    tile: "border-black/[0.07] bg-black/[0.025] text-blue-600 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-blue-400",
  },
  pharmacy: {
    label: "Medical Store",
    Icon: Pill,
    tone: "purple",
    marker: "pharmacy",
    tile: "border-black/[0.07] bg-black/[0.025] text-violet-600 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-violet-400",
  },
};

export default function HospitalsPage() {
  const {
    coords,
    center,
    locationLabel,
    isManual,
    request: requestLocation,
    setManualLocation,
    loading: geoLoading,
  } = useLocation();

  const [type, setType] = useState("all");
  const [radius, setRadius] = useState(8000);
  const [openNow, setOpenNow] = useState(false);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);

  const [areaText, setAreaText] = useState("");
  const [areaResults, setAreaResults] = useState([]);
  const [geocoding, setGeocoding] = useState(false);
  const [areaError, setAreaError] = useState(null);

  const [places, setPlaces] = useState([]);
  const [source, setSource] = useState(null);
  const [fetchError, setFetchError] = useState(null);
  const [fetching, setFetching] = useState(false);

  const lat = coords?.lat ?? null;
  const lng = coords?.lng ?? null;

  useEffect(() => {
    if (typeof lat !== "number" || typeof lng !== "number") return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        setFetching(true);
        setFetchError(null);
      }
    });
    fetchNearbyPlaces({
      lat,
      lng,
      type,
      radius,
      limit: 20,
      q: deferredQuery,
      openNow,
    })
      .then((res) => {
        if (cancelled) return;
        setPlaces(res.places || []);
        setSource(res.source || null);
        setFetchError(res.error || null);
      })
      .catch((err) => {
        if (cancelled) return;
        setPlaces([]);
        setFetchError(err?.message || "Could not load nearby healthcare facilities.");
      })
      .finally(() => {
        if (!cancelled) setFetching(false);
      });
    return () => {
      cancelled = true;
    };
  }, [lat, lng, type, radius, deferredQuery, openNow]);

  const searchArea = async (e) => {
    e.preventDefault();
    const q = areaText.trim();
    if (q.length < 2) return;
    setGeocoding(true);
    setAreaError(null);
    try {
      const res = await geocodeArea(q);
      const list = res.results || [];
      setAreaResults(list);
      if (list.length === 1) {
        setManualLocation({ lat: list[0].lat, lng: list[0].lng, label: list[0].name });
        setAreaResults([]);
      } else if (list.length === 0) {
        setAreaError("No matching city or area found.");
      }
    } catch (err) {
      setAreaError(err?.message || "Area search failed.");
    } finally {
      setGeocoding(false);
    }
  };

  const markers = places.map((p) => {
    const meta = CATEGORY_META[p.category] || CATEGORY_META.clinic;
    return {
      lat: p.lat,
      lng: p.lng,
      color: p.healthoreDoctorId ? "doctor" : meta.marker,
      popup: `${p.name} (${p.healthoreDoctorId ? "HealthORE Doctor" : meta.label}) · ${p.distanceKm.toFixed(1)} km${
        p.phone ? ` · ${p.phone}` : ""
      }`,
    };
  });

  return (
    <div className="mx-auto max-w-[1280px] px-3.5 py-5 sm:px-6 sm:py-7">
      <PageHeader
        title="Real-Time Care Finder"
        meta={
          coords ? (
            <StatusBadge tone="blue" dot mono>
              {locationLabel}
            </StatusBadge>
          ) : null
        }
        description="Locate open trauma hospitals, diagnostic clinics, and 24-hour medical stores near your GPS or any searched neighborhood."
        actions={
          <button
            type="button"
            onClick={requestLocation}
            className="app-btn-blue px-4 py-2 text-[12.5px]"
          >
            {coords && !isManual ? (
              <RefreshCw className={`h-3.5 w-3.5 ${geoLoading ? "animate-spin" : ""}`} />
            ) : (
              <LocateFixed className="h-3.5 w-3.5" />
            )}
            <span>
              {geoLoading ? "Locating…" : coords && !isManual ? "Refresh GPS" : "Use my GPS"}
            </span>
          </button>
        }
      />

      {/* Unified Location & Filter Command Bar */}
      <section className="app-panel mt-5 space-y-4 p-4 sm:mt-6 sm:p-5">
        <form onSubmit={searchArea} className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          <div className="relative min-w-0 flex-1 basis-[12rem]">
            <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-blue-600 dark:text-blue-400" />
            <input
              value={areaText}
              onChange={(e) => setAreaText(e.target.value)}
              placeholder="Search any city, neighborhood, or address…"
              className="app-input pl-10"
            />
          </div>
          <button
            type="submit"
            disabled={geocoding || areaText.trim().length < 2}
            className="app-btn-blue shrink-0 px-4 py-2.5 text-[12.5px]"
          >
            {geocoding ? "Searching…" : "Set area"}
          </button>
          {coords && (
            <span className="app-mono w-full text-[11.5px] text-slate-500 sm:w-auto dark:text-slate-400">
              {coords.lat.toFixed(3)}, {coords.lng.toFixed(3)}
            </span>
          )}
        </form>

        {areaError && (
          <p className="text-[12.5px] font-medium text-rose-700 dark:text-rose-400">{areaError}</p>
        )}

        {areaResults.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {areaResults.map((r, i) => (
              <button
                key={`${r.lat}-${r.lng}-${i}`}
                type="button"
                onClick={() => {
                  setManualLocation({ lat: r.lat, lng: r.lng, label: r.name });
                  setAreaResults([]);
                }}
                className="app-btn-secondary px-3 py-1 text-[12px]"
              >
                {r.name}
                {r.address ? ` — ${r.address.slice(0, 45)}` : ""}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-3 border-t border-slate-200 pt-4 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between dark:border-[#263147]">
          <div role="tablist" aria-label="Facility categories" className="app-pill-tabs w-full sm:w-auto">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={type === t.id}
                data-active={type === t.id}
                onClick={() => setType(t.id)}
                className="app-pill-tab flex-1 justify-center sm:flex-none"
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <div className="relative col-span-2 sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter name or specialty…"
                className="app-input w-full py-2 pl-8.5 sm:text-[13px]"
              />
            </div>

            <select
              value={radius}
              onChange={(e) => setRadius(Number(e.target.value))}
              aria-label="Search radius"
              className="app-select py-2 sm:w-auto sm:text-[13px]"
            >
              {RADII.map((r) => (
                <option key={r.value} value={r.value}>
                  Within {r.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setOpenNow((v) => !v)}
              aria-pressed={openNow}
              className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full border px-3.5 py-2 text-[12.5px] font-medium transition-colors ${
                openNow
                  ? "border-blue-500/35 bg-blue-500/[0.1] text-blue-700 dark:border-blue-400/35 dark:bg-blue-500/[0.15] dark:text-blue-300"
                  : "border-black/[0.09] bg-white text-zinc-600 hover:border-black/[0.18] hover:text-zinc-950 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:text-white"
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>Open now</span>
            </button>
          </div>
        </div>
      </section>

      {/* Results + Map Workspace */}
      {!coords ? (
        <EmptyState
          className="mt-6 py-12"
          icon={LocateFixed}
          iconTone="blue"
          title="Location needed for live results"
          description="Enable GPS or search any city or neighborhood above to fetch real-time hospitals, clinics, and medical stores."
          action={
            <button
              type="button"
              onClick={requestLocation}
              className="app-btn-blue px-5 py-2.5 text-[13px]"
            >
              <LocateFixed className="h-4 w-4" />
              <span>Enable GPS location</span>
            </button>
          }
        />
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-5 sm:mt-6 lg:grid-cols-12">
          {/* Scrollable Directory List (5 cols) */}
          <div className="min-w-0 lg:col-span-5">
            {fetchError && (
              <div className="app-inset mb-3 border-amber-500/35 bg-amber-500/[0.08] p-3.5 text-[13px] text-amber-800 dark:text-amber-300">
                {fetchError}
              </div>
            )}

            {fetching ? (
              <div className="space-y-3">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="app-panel h-32 animate-pulse" />
                ))}
              </div>
            ) : places.length === 0 ? (
              <EmptyState
                icon={Hospital}
                title="No matching facilities found"
                description={`No facilities matched within ${radius / 1000} km. Try expanding the radius or clearing filters.`}
              />
            ) : (
              <ul className="space-y-3">
                {places.map((p) => {
                  const meta = CATEGORY_META[p.category] || CATEGORY_META.clinic;
                  const photo = p.photoDataUrl || placePhotoUrl(p.photoName, 360);
                  return (
                    <li
                      key={p.id}
                      className="app-panel flex gap-3 overflow-hidden p-3 transition-[border-color] duration-150 hover:border-blue-300 sm:gap-3.5 sm:p-3.5 dark:hover:border-blue-700"
                    >
                      <div
                        className={`grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl border sm:h-22 sm:w-22 ${
                          photo
                            ? "border-slate-200 bg-slate-100 dark:border-[#2c3a54] dark:bg-[#1e2738]"
                            : meta.tile
                        }`}
                      >
                        {photo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={photo}
                            alt={p.name}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <meta.Icon className="h-6 w-6" strokeWidth={1.85} />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusBadge tone={p.healthoreDoctorId ? "emerald" : meta.tone}>
                              {p.healthoreDoctorId ? "HealthORE Doctor" : meta.label}
                            </StatusBadge>
                            {p.openNow === true && (
                              <StatusBadge tone="emerald" dot>
                                Open now
                              </StatusBadge>
                            )}
                            {p.openNow === false && (
                              <StatusBadge tone="neutral">Closed</StatusBadge>
                            )}
                          </div>
                          <span className="app-mono text-[11.5px] font-semibold text-blue-700 dark:text-blue-300">
                            {p.distanceKm.toFixed(2)} km
                          </span>
                        </div>

                        <p className="mt-1.5 truncate font-landing-headline text-[14.5px] font-semibold text-slate-900 dark:text-slate-50">
                          {p.name}
                        </p>

                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-slate-500 dark:text-slate-400">
                          {p.address && <span className="truncate">{p.address}</span>}
                          {typeof p.rating === "number" && (
                            <span className="app-mono inline-flex shrink-0 items-center gap-0.5 font-medium text-slate-800 dark:text-slate-200">
                              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                              {p.rating.toFixed(1)}
                              {p.userRatingCount ? (
                                <span className="text-slate-400">({p.userRatingCount})</span>
                              ) : null}
                            </span>
                          )}
                        </div>

                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          {p.phone ? (
                            <a
                              href={`tel:${p.phone.replace(/\s/g, "")}`}
                              className="app-btn-blue px-3 py-1.5 text-[11.5px]"
                            >
                              <Phone className="h-3 w-3" />
                              <span className="app-mono">{p.phone}</span>
                            </a>
                          ) : p.category === "hospital" ? (
                            <a href="tel:999" className="app-btn-danger px-3 py-1.5 text-[11.5px]">
                              <Phone className="h-3 w-3" />
                              <span>Call 999</span>
                            </a>
                          ) : null}
                          <a
                            href={directionsUrl(p)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="app-btn-secondary px-3 py-1.5 text-[11.5px]"
                          >
                            <Navigation className="h-3 w-3 text-blue-700 dark:text-blue-300" />
                            <span>Directions</span>
                          </a>
                          {p.healthoreDoctorId && (
                            <Link
                              href={`/appointments?doctorId=${encodeURIComponent(p.healthoreDoctorId)}`}
                              className="app-btn-emerald px-3 py-1.5 text-[11.5px]"
                            >
                              <CalendarCheck className="h-3 w-3" />
                              <span>Book Slot</span>
                            </Link>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Sticky Framed Map (7 cols) */}
          <div className="min-w-0 lg:sticky lg:top-22 lg:col-span-7 lg:self-start">
            <div className="app-panel overflow-hidden p-3 sm:p-3.5">
              <div className="h-[320px] overflow-hidden rounded-2xl border border-black/[0.08] sm:h-[420px] lg:h-[520px] dark:border-white/[0.09]">
                <MapView you={coords} center={center} markers={markers} height="100%" zoom={13} />
              </div>
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-1.5 text-[11.5px] text-slate-500 dark:text-slate-400">
                <StatusBadge tone="blue" mono>
                  {places.length} live result{places.length === 1 ? "" : "s"}
                </StatusBadge>
                <span>
                  {source === "google"
                    ? "Live · Google Places & Google Maps"
                    : source === "geoapify"
                    ? "Live · Geoapify Places & Leaflet OSM Map"
                    : "Live · OpenStreetMap Overpass & Leaflet Map"}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
