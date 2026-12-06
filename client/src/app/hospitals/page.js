"use client";

import { useDeferredValue, useEffect, useState } from "react";
import {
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
  const [googleConfigured, setGoogleConfigured] = useState(false);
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
        setGoogleConfigured(Boolean(res.googleConfigured));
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
      color: meta.marker,
      popup: `${p.name} (${meta.label}) · ${p.distanceKm.toFixed(1)} km${
        p.phone ? ` · ${p.phone}` : ""
      }`,
    };
  });

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-7 sm:px-6">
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
      <section className="app-panel mt-6 space-y-4 p-4 sm:p-5">
        <form onSubmit={searchArea} className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[14rem] flex-1">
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
            className="app-btn-blue px-4 py-2.5 text-[12.5px]"
          >
            {geocoding ? "Searching…" : "Set area"}
          </button>
          {coords && (
            <span className="app-mono text-[11.5px] text-slate-500 dark:text-slate-400">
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

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-[#263147]">
          <div role="tablist" aria-label="Facility categories" className="app-pill-tabs">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={type === t.id}
                data-active={type === t.id}
                onClick={() => setType(t.id)}
                className="app-pill-tab"
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter name or specialty…"
                className="app-input w-48 py-2 pl-8.5 text-[13px] sm:w-56"
              />
            </div>

            <select
              value={radius}
              onChange={(e) => setRadius(Number(e.target.value))}
              aria-label="Search radius"
              className="app-select w-auto py-2 text-[13px]"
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
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-2 text-[12.5px] font-medium transition-colors ${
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
        <div className="mt-6 grid gap-5 lg:grid-cols-12">
          {/* Scrollable Directory List (5 cols) */}
          <div className="lg:col-span-5">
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
                  const photo = placePhotoUrl(p.photoName, 360);
                  return (
                    <li
                      key={p.id}
                      className="app-panel flex gap-3.5 overflow-hidden p-3.5 transition-[border-color] duration-150 hover:border-blue-300 dark:hover:border-blue-700"
                    >
                      <div
                        className={`grid h-22 w-22 shrink-0 place-items-center overflow-hidden rounded-xl border ${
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
                            <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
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
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Sticky Framed Map (7 cols) */}
          <div className="lg:sticky lg:top-22 lg:col-span-7 lg:self-start">
            <div className="app-panel overflow-hidden p-3.5">
              <div className="overflow-hidden rounded-2xl border border-black/[0.08] dark:border-white/[0.09]">
                <MapView you={coords} center={center} markers={markers} height={520} zoom={13} />
              </div>
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-1.5 text-[11.5px] text-slate-500 dark:text-slate-400">
                <StatusBadge tone="blue" mono>
                  {places.length} live result{places.length === 1 ? "" : "s"}
                </StatusBadge>
                <span>
                  {source === "google" && googleConfigured
                    ? "Live · Google Places & Google Maps"
                    : "Google Maps · Configure GOOGLE_PLACES_API_KEY for live Care Finder results"}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
