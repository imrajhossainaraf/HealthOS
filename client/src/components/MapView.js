"use client";

import dynamic from "next/dynamic";
import { ExternalLink, MapPin } from "lucide-react";
import { googleMapsEmbedUrl, googleMapsPinUrl } from "@/lib/maps";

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
 * and falls back to a native Google Maps embed + Google Maps link if unset in local dev.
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

  const firstMarker =
    Array.isArray(markers) && markers.length > 0 && typeof markers[0]?.lat === "number"
      ? [markers[0].lat, markers[0].lng]
      : null;
  const target = focus || firstMarker || (you ? [you.lat, you.lng] : center);
  const lat = Number(target?.[0]);
  const lng = Number(target?.[1]);
  const embedSrc = googleMapsEmbedUrl(lat, lng, zoom);
  const openUrl = googleMapsPinUrl(lat, lng);

  return (
    <div
      className="relative flex w-full flex-col overflow-hidden rounded-2xl bg-slate-100 dark:bg-[#0e1320]"
      style={{ height }}
    >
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
        <div className="pointer-events-none absolute right-3 bottom-3 z-10 flex items-center gap-2">
          <a
            href={openUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="app-btn-primary pointer-events-auto px-3 py-1.5 text-[11.5px] shadow-md"
          >
            <MapPin className="h-3.5 w-3.5" />
            <span>Open in Google Maps</span>
            <ExternalLink className="h-3 w-3 opacity-80" />
          </a>
        </div>
      )}
    </div>
  );
}
