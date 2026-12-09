"use client";

import dynamic from "next/dynamic";
import { ExternalLink, MapPin, Navigation, Siren } from "lucide-react";
import { googleMapsDirectionsUrl, googleMapsEmbedUrl, googleMapsPinUrl } from "@/lib/maps";

const loading = () => (
  <div
    className="app-inset grid place-items-center text-[12.5px] text-slate-500 dark:text-slate-400"
    style={{ height: 360 }}
  >
    <span className="app-mono animate-pulse">Loading Google Map…</span>
  </div>
);

const GoogleMapView = dynamic(() => import("./GoogleMapView"), { ssr: false, loading });

const GOOGLE_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

/**
 * Unified Google Maps renderer across HealthOS.
 * Uses @vis.gl/react-google-maps when NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is configured,
 * and falls back to a native Google Maps embed + Google Maps pin/directions links if unset.
 */
export default function MapView(props) {
  if (GOOGLE_KEY) return <GoogleMapView apiKey={GOOGLE_KEY} {...props} />;

  const {
    center = [23.8103, 90.4125],
    zoom = 14,
    you = null,
    focus = null,
    markers = [],
    height = 360,
  } = props;

  const validMarkers = Array.isArray(markers)
    ? markers.filter((m) => typeof m?.lat === "number" && typeof m?.lng === "number")
    : [];
  const emergencyMarker = validMarkers.find((m) => m.color === "emergency") || null;
  const firstMarker = validMarkers[0] || null;

  const target =
    focus ||
    (emergencyMarker ? [emergencyMarker.lat, emergencyMarker.lng] : null) ||
    (firstMarker ? [firstMarker.lat, firstMarker.lng] : null) ||
    (you ? [you.lat, you.lng] : center);

  const lat = Number(target?.[0]);
  const lng = Number(target?.[1]);
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lng);
  const pinnedMarker = hasCoords
    ? validMarkers.find(
        (m) => Math.abs(m.lat - lat) < 0.0005 && Math.abs(m.lng - lng) < 0.0005
      ) || emergencyMarker
    : null;

  const embedSrc = hasCoords ? googleMapsEmbedUrl(lat, lng, zoom) : null;
  const openUrl = hasCoords ? googleMapsPinUrl(lat, lng) : null;
  const dirsUrl = hasCoords ? googleMapsDirectionsUrl(lat, lng) : null;

  return (
    <div
      className="relative flex w-full flex-col overflow-hidden rounded-2xl bg-slate-100 dark:bg-[#0e1320]"
      style={{ height }}
    >
      {pinnedMarker?.color === "emergency" && pinnedMarker.popup && (
        <div className="pointer-events-none absolute top-3 left-3 right-3 z-10 flex items-center">
          <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-600/95 px-3 py-1 text-[11.5px] font-semibold text-white shadow-md backdrop-blur-sm">
            <Siren className="h-3.5 w-3.5 shrink-0 animate-pulse" />
            <span className="truncate">{pinnedMarker.popup}</span>
          </span>
        </div>
      )}

      {embedSrc ? (
        <iframe
          title="Google Maps live view"
          src={embedSrc}
          className="h-full w-full flex-1 border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      ) : (
        <div className="grid flex-1 place-items-center p-6 text-center text-[13px] text-slate-500 dark:text-slate-400">
          <p>Share GPS or pick a location to view on Google Maps.</p>
        </div>
      )}

      {openUrl && (
        <div className="pointer-events-none absolute inset-x-2.5 bottom-2.5 z-10 flex flex-wrap items-center justify-end gap-1.5 sm:left-auto sm:right-3 sm:bottom-3 sm:gap-2">
          {dirsUrl && (
            <a
              href={dirsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="app-btn-secondary pointer-events-auto bg-white/95 px-2.5 py-1.5 text-[11px] shadow-md sm:px-3 sm:text-[11.5px] dark:bg-zinc-900/95"
            >
              <Navigation className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
              <span>Directions</span>
            </a>
          )}
          <a
            href={openUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="app-btn-primary pointer-events-auto px-2.5 py-1.5 text-[11px] shadow-md sm:px-3 sm:text-[11.5px]"
          >
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">Google Maps</span>
            <span className="hidden sm:inline">Open in Google Maps</span>
            <ExternalLink className="h-3 w-3 shrink-0 opacity-80" />
          </a>
        </div>
      )}
    </div>
  );
}
