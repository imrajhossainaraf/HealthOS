"use client";

import {
  APIProvider,
  Map,
  AdvancedMarker,
  Pin,
  InfoWindow,
  useMap,
} from "@vis.gl/react-google-maps";
import { useEffect, useState } from "react";
import { googleMapsPinUrl } from "@/lib/maps";

const COLORS = {
  emergency: "#e11d48",
  primary: "#0d9488",
  info: "#2563eb",
  warning: "#b45309",
  family: "#7c3aed",
  clinic: "#2563eb",
  pharmacy: "#059669",
  hospital: "#e11d48",
  muted: "#64748b",
};

// DEMO_MAP_ID lets AdvancedMarkers render without a custom cloud Map ID.
const MAP_ID = process.env.NEXT_PUBLIC_GOOGLE_MAP_ID || "DEMO_MAP_ID";

function Recenter({ lat, lng }) {
  const map = useMap();
  useEffect(() => {
    if (map && typeof lat === "number" && typeof lng === "number") {
      map.panTo({ lat, lng });
    }
  }, [map, lat, lng]);
  return null;
}

function RadiusCircle({ center, radius, color }) {
  const map = useMap();
  useEffect(() => {
    if (!map || typeof window === "undefined" || !window.google?.maps) return;
    const circle = new window.google.maps.Circle({
      map,
      center: { lat: center.lat, lng: center.lng },
      radius,
      fillColor: color,
      fillOpacity: 0.08,
      strokeColor: color,
      strokeWeight: 1,
    });
    return () => circle.setMap(null);
  }, [map, center.lat, center.lng, radius, color]);
  return null;
}

function MapMarker({ m, index, onClick }) {
  const isEmergency = m.color === "emergency";
  const [open, setOpen] = useState(Boolean(m.defaultOpen));
  const color = COLORS[m.color] || m.color || COLORS.info;
  return (
    <>
      <AdvancedMarker
        position={{ lat: m.lat, lng: m.lng }}
        zIndex={isEmergency ? 1000 : undefined}
        onClick={() => {
          setOpen((v) => !v);
          onClick?.(m, index);
        }}
      >
        <Pin
          background={color}
          borderColor={isEmergency ? "#ffffff" : "#0d1117"}
          glyphColor={isEmergency ? "#ffffff" : "#0d1117"}
          scale={m.size ? m.size / 8 : isEmergency ? 1.3 : 1}
        />
      </AdvancedMarker>
      {open && m.popup && (
        <InfoWindow position={{ lat: m.lat, lng: m.lng }} onCloseClick={() => setOpen(false)}>
          <div style={{ minWidth: 160, color: "#0f172a" }}>
            <div style={{ fontWeight: 600, fontSize: 12.5 }}>{m.popup}</div>
            <div style={{ display: "flex", gap: 10, marginTop: 6, flexWrap: "wrap" }}>
              <a
                href={googleMapsPinUrl(m.lat, m.lng) || "#"}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  fontSize: 11.5,
                  fontWeight: 600,
                  color: "#2563eb",
                  textDecoration: "underline",
                }}
              >
                Open in Google Maps
              </a>
              {m.href && (
                <a
                  href={m.href}
                  style={{
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: "#e11d48",
                    textDecoration: "underline",
                  }}
                >
                  SOS Details
                </a>
              )}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

/**
 * Google Maps renderer used across HealthOS (emergency live tracking,
 * care finder, blood network, and incident maps).
 */
export default function GoogleMapView({
  apiKey,
  center = [23.8103, 90.4125],
  zoom = 12,
  markers = [],
  you = null,
  radiusMeters = 0,
  height = 360,
  focus = null,
  onMarkerClick,
}) {
  const target = focus || (you ? [you.lat, you.lng] : center);

  return (
    <div style={{ height, width: "100%", borderRadius: 16, overflow: "hidden" }}>
      <APIProvider apiKey={apiKey}>
        <Map
          defaultZoom={zoom}
          defaultCenter={{ lat: target[0], lng: target[1] }}
          mapId={MAP_ID}
          gestureHandling="greedy"
          disableDefaultUI={false}
          clickableIcons={false}
          style={{ width: "100%", height: "100%" }}
        >
          <Recenter lat={target?.[0]} lng={target?.[1]} />

          {you && (
            <AdvancedMarker position={{ lat: you.lat, lng: you.lng }}>
              <Pin background={COLORS.primary} borderColor="#fff" glyphColor="#fff" />
            </AdvancedMarker>
          )}
          {you && radiusMeters > 0 && (
            <RadiusCircle center={you} radius={radiusMeters} color={COLORS.emergency} />
          )}

          {markers.map((m, i) => (
            <MapMarker key={m.id || `${m.lat}-${m.lng}-${i}`} m={m} index={i} onClick={onMarkerClick} />
          ))}
        </Map>
      </APIProvider>
    </div>
  );
}
