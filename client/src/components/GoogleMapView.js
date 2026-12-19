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
import { MAP_FALLBACK_CENTER, normalizeLatLng } from "@/lib/geo";
import { googleMapsPinUrl } from "@/lib/maps";

const COLORS = {
  emergency: "#e11d48",
  primary: "#0d9488",
  responder: "#059669",
  doctor: "#059669",
  volunteer: "#0d9488",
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

function MapPolylines({ polylines = [] }) {
  const map = useMap();
  useEffect(() => {
    if (!map || typeof window === "undefined" || !window.google?.maps) return;
    const created = [];
    for (const line of polylines) {
      if (!Array.isArray(line?.points) || line.points.length < 2) continue;
      const path = line.points
        .filter((p) => Array.isArray(p) && typeof p[0] === "number" && typeof p[1] === "number")
        .map(([lat, lng]) => ({ lat, lng }));
      if (path.length < 2) continue;
      const strokeColor = line.color || COLORS.responder;
      const poly = new window.google.maps.Polyline({
        map,
        path,
        strokeColor,
        strokeOpacity: line.dashed ? 0 : line.opacity ?? 0.85,
        strokeWeight: line.weight || 3,
        icons: line.dashed
          ? [
              {
                icon: { path: "M 0,-1 0,1", strokeOpacity: 0.9, scale: 3, strokeColor },
                offset: "0",
                repeat: "14px",
              },
            ]
          : undefined,
      });
      created.push(poly);
    }
    return () => {
      for (const poly of created) poly.setMap(null);
    };
  }, [map, polylines]);
  return null;
}

function MapMarker({ m, index, onClick }) {
  const isEmergency = m.color === "emergency";
  const isResponder = m.color === "responder";
  const [open, setOpen] = useState(Boolean(m.defaultOpen));
  const color = COLORS[m.color] || COLORS.info;
  return (
    <>
      <AdvancedMarker
        position={{ lat: m.lat, lng: m.lng }}
        zIndex={isEmergency ? 1000 : isResponder ? 800 : undefined}
        onClick={() => {
          setOpen((v) => !v);
          onClick?.(m, index);
        }}
      >
        <Pin
          background={color}
          borderColor={isEmergency || isResponder ? "#ffffff" : "#0d1117"}
          glyphColor={isEmergency || isResponder ? "#ffffff" : "#0d1117"}
          scale={m.size ? m.size / 8 : isEmergency ? 1.3 : isResponder ? 1.15 : 1}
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
  polylines = [],
  you = null,
  radiusMeters = 0,
  height = 360,
  focus = null,
  onMarkerClick,
  onSelectMarker,
}) {
  const handleMarkerClick = onMarkerClick || onSelectMarker;
  const target =
    normalizeLatLng(focus) ||
    normalizeLatLng(you) ||
    normalizeLatLng(center) ||
    MAP_FALLBACK_CENTER;
  const youCoords = normalizeLatLng(you);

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
          <Recenter lat={target[0]} lng={target[1]} />

          {youCoords && (
            <AdvancedMarker position={{ lat: youCoords[0], lng: youCoords[1] }}>
              <Pin background={COLORS.primary} borderColor="#fff" glyphColor="#fff" />
            </AdvancedMarker>
          )}
          {youCoords && radiusMeters > 0 && (
            <RadiusCircle
              center={{ lat: youCoords[0], lng: youCoords[1] }}
              radius={radiusMeters}
              color={COLORS.emergency}
            />
          )}

          {polylines.length > 0 && <MapPolylines polylines={polylines} />}

          {markers.map((m, i) => (
            <MapMarker
              key={m.id || `${m.lat}-${m.lng}-${i}`}
              m={m}
              index={i}
              onClick={handleMarkerClick}
            />
          ))}
        </Map>
      </APIProvider>
    </div>
  );
}
