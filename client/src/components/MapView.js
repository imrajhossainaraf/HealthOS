"use client";

import dynamic from "next/dynamic";

const loading = () => (
  <div
    className="app-inset grid place-items-center text-[12.5px] text-slate-500 dark:text-slate-400"
    style={{ height: 360 }}
  >
    <span className="app-mono animate-pulse">Loading Interactive Map…</span>
  </div>
);

const GoogleMapView = dynamic(() => import("./GoogleMapView"), { ssr: false, loading });
const LeafletMapView = dynamic(() => import("./LeafletMapView"), { ssr: false, loading });

const GOOGLE_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

/**
 * Unified interactive Map renderer across HealthORE.
 * Uses @vis.gl/react-google-maps when NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is configured,
 * and falls back to multi-marker OpenStreetMap/Carto LeafletMapView with zero API keys.
 */
export default function MapView(props) {
  if (GOOGLE_KEY) return <GoogleMapView apiKey={GOOGLE_KEY} {...props} />;
  return <LeafletMapView {...props} />;
}
