"use client";

import dynamic from "next/dynamic";

const loading = () => (
  <div
    className="app-inset grid place-items-center text-[12.5px] text-slate-500 dark:text-slate-400"
    style={{ height: 360 }}
  >
    <span className="app-mono animate-pulse">Loading map…</span>
  </div>
);

// Both renderers touch `window` at import, so load them client-side only.
const LeafletMap = dynamic(() => import("./LeafletMap"), { ssr: false, loading });
const GoogleMapView = dynamic(() => import("./GoogleMapView"), { ssr: false, loading });

const GOOGLE_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

/**
 * Unified map. Uses Google Maps when an API key is configured
 * (NEXT_PUBLIC_GOOGLE_MAPS_API_KEY), otherwise falls back to OpenStreetMap/Leaflet.
 */
export default function MapView(props) {
  if (GOOGLE_KEY) return <GoogleMapView apiKey={GOOGLE_KEY} {...props} />;
  return <LeafletMap {...props} />;
}
