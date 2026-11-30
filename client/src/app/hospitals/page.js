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
} from "lucide-react";
import { useLocation } from "@/lib/location";
import {
  fetchNearbyPlaces,
  geocodeArea,
  placePhotoUrl,
  directionsUrl,
} from "@/lib/hospitals";
import MapView from "@/components/MapView";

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
  hospital: { label: "Hospital", Icon: Hospital, badge: "bg-emergency/10 text-emergency", marker: "hospital" },
  clinic: { label: "Clinic", Icon: Stethoscope, badge: "bg-info/10 text-info", marker: "clinic" },
  pharmacy: { label: "Medical Store", Icon: Pill, badge: "bg-success/10 text-success", marker: "pharmacy" },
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

  // Live area / city geocoder state
  const [areaText, setAreaText] = useState("");
  const [areaResults, setAreaResults] = useState([]);
  const [geocoding, setGeocoding] = useState(false);
  const [areaError, setAreaError] = useState(null);

  // Live places state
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
      popup: `${p.name} (${meta.label}) · ${p.distanceKm.toFixed(1)} km${p.phone ? ` · ${p.phone}` : ""}`,
    };
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">Real-Time Care Finder</h1>
          <p className="mt-1 text-muted">
            Live hospitals, clinics, and medical stores near your location or any searched area.
          </p>
        </div>
        <button
          type="button"
          onClick={requestLocation}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white"
        >
          <LocateFixed className="h-4 w-4" />
          {geoLoading ? "Locating…" : coords && !isManual ? "↻ Refresh GPS" : "Use my GPS"}
        </button>
      </div>

      {/* Location bar (live area search + active location badge) */}
      <div className="glass mt-5 rounded-2xl p-4">
        <form onSubmit={searchArea} className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[14rem] flex-1">
            <MapPin className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
            <input
              value={areaText}
              onChange={(e) => setAreaText(e.target.value)}
              placeholder="Search any city, neighborhood, or address…"
              className="w-full rounded-lg border border-border bg-surface py-2 pl-9 pr-3 text-sm outline-none focus:border-primary/60"
            />
          </div>
          <button
            type="submit"
            disabled={geocoding || areaText.trim().length < 2}
            className="rounded-lg border border-border bg-surface-2 px-4 py-2 text-sm font-semibold hover:border-primary/50 disabled:opacity-50"
          >
            {geocoding ? "Searching…" : "Set area"}
          </button>
          {coords && (
            <span className="text-xs text-muted">
              Active: <b className="text-text">{locationLabel}</b> ({coords.lat.toFixed(3)}, {coords.lng.toFixed(3)})
            </span>
          )}
        </form>

        {areaError && <p className="mt-2 text-xs text-emergency">{areaError}</p>}

        {areaResults.length > 1 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {areaResults.map((r, i) => (
              <button
                key={`${r.lat}-${r.lng}-${i}`}
                type="button"
                onClick={() => {
                  setManualLocation({ lat: r.lat, lng: r.lng, label: r.name });
                  setAreaResults([]);
                }}
                className="rounded-full border border-border bg-surface px-3 py-1 text-xs hover:border-primary/50"
              >
                {r.name}{r.address ? ` — ${r.address.slice(0, 45)}` : ""}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Filters & Category Tabs */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl border border-border bg-surface p-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setType(t.id)}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${
                type === t.id ? "bg-primary text-white" : "text-muted hover:text-text"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by name or specialty…"
              className="w-48 rounded-lg border border-border bg-surface py-2 pl-8 pr-3 text-sm outline-none focus:border-primary/60 sm:w-56"
            />
          </div>
          <select
            value={radius}
            onChange={(e) => setRadius(Number(e.target.value))}
            aria-label="Search radius"
            className="rounded-lg border border-border bg-surface px-3 py-2 text-sm"
          >
            {RADII.map((r) => (
              <option key={r.value} value={r.value}>
                Within {r.label}
              </option>
            ))}
          </select>
          <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-sm">
            <input
              type="checkbox"
              checked={openNow}
              onChange={(e) => setOpenNow(e.target.checked)}
              className="accent-primary"
            />
            <span>Open now</span>
          </label>
        </div>
      </div>

      {/* Main Content */}
      {!coords ? (
        <div className="glass mt-6 rounded-2xl p-8 text-center">
          <p className="font-display text-lg font-semibold">Location needed for live results</p>
          <p className="mt-1 text-sm text-muted">
            Enable GPS or search any city/area above to fetch real-time hospitals, clinics, and medical stores.
          </p>
          <button
            type="button"
            onClick={requestLocation}
            className="mt-4 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white"
          >
            Enable GPS location
          </button>
        </div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1.05fr_1fr]">
          {/* Results list */}
          <div>
            {fetchError && (
              <div className="mb-3 rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm text-warning">
                {fetchError}
              </div>
            )}

            {fetching ? (
              <div className="space-y-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="glass h-28 animate-pulse rounded-2xl" />
                ))}
              </div>
            ) : places.length === 0 ? (
              <div className="glass rounded-2xl p-6 text-sm text-muted">
                No matching facilities found within {radius / 1000} km. Try expanding the radius or clearing filters.
              </div>
            ) : (
              <ul className="space-y-3">
                {places.map((p) => {
                  const meta = CATEGORY_META[p.category] || CATEGORY_META.clinic;
                  const photo = placePhotoUrl(p.photoName, 360);
                  return (
                    <li key={p.id} className="glass glass-hover flex gap-3 overflow-hidden rounded-2xl p-3">
                      <div className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-xl bg-surface-2">
                        {photo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={photo}
                            alt={p.name}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <meta.Icon className="h-7 w-7 text-muted" strokeWidth={1.75} />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${meta.badge}`}>
                            {meta.label}
                          </span>
                          {p.openNow === true && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-[11px] font-semibold text-success">
                              <Clock className="h-3 w-3" /> Open now
                            </span>
                          )}
                          {p.openNow === false && (
                            <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted">
                              Closed
                            </span>
                          )}
                          {typeof p.rating === "number" && (
                            <span className="inline-flex items-center gap-0.5 text-xs font-medium text-text">
                              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                              {p.rating.toFixed(1)}
                              {p.userRatingCount ? (
                                <span className="text-muted">({p.userRatingCount})</span>
                              ) : null}
                            </span>
                          )}
                        </div>

                        <p className="mt-1 truncate font-semibold text-text">{p.name}</p>
                        {p.address && <p className="truncate text-xs text-muted">{p.address}</p>}
                        <p className="mt-0.5 text-xs text-muted">{p.distanceKm.toFixed(2)} km away</p>

                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                          {p.phone ? (
                            <a
                              href={`tel:${p.phone.replace(/\s/g, "")}`}
                              className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 font-semibold text-white"
                            >
                              <Phone className="h-3.5 w-3.5" /> {p.phone}
                            </a>
                          ) : p.category === "hospital" ? (
                            <a
                              href="tel:999"
                              className="inline-flex items-center gap-1 rounded-lg bg-emergency px-3 py-1.5 font-semibold text-white"
                            >
                              <Phone className="h-3.5 w-3.5" /> Call 999
                            </a>
                          ) : null}
                          <a
                            href={directionsUrl(p)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 font-medium hover:border-primary/50"
                          >
                            <Navigation className="h-3.5 w-3.5" /> Directions
                          </a>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Map */}
          <div className="lg:sticky lg:top-24 lg:self-start">
            <MapView you={coords} center={center} markers={markers} height={480} zoom={13} />
            <p className="mt-2 text-xs text-muted">
              {places.length} live result{places.length === 1 ? "" : "s"} ·{" "}
              {source === "google" && googleConfigured
                ? "Live · Google Places"
                : "Live · OpenStreetMap (set GOOGLE_PLACES_API_KEY on server for ratings, hours & photos)"}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
