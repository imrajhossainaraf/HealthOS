"use client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, MapPin, Navigation, Siren } from "lucide-react";
import { MAP_FALLBACK_CENTER, normalizeLatLng } from "@/lib/geo";
import { googleMapsDirectionsUrl, googleMapsPinUrl } from "@/lib/maps";

const MARKER_COLORS = {
  hospital: "#e11d48",
  clinic: "#2563eb",
  pharmacy: "#7c3aed",
  doctor: "#059669",
  volunteer: "#0d9488",
  responder: "#059669",
  emergency: "#dc2626",
  default: "#2563eb",
};

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildMarkerIcon(colorKey) {
  if (colorKey === "you") {
    return L.divIcon({
      className: "",
      iconSize: [22, 22],
      iconAnchor: [11, 11],
      html: `<span style="display:grid;place-items:center;width:22px;height:22px;border-radius:9999px;background:rgba(37,99,235,0.22);"><span style="width:12px;height:12px;border-radius:9999px;background:#2563eb;border:2.5px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,0.35);"></span></span>`,
    });
  }
  if (colorKey === "emergency") {
    return L.divIcon({
      className: "",
      iconSize: [28, 28],
      iconAnchor: [14, 14],
      html: `<span style="display:grid;place-items:center;width:28px;height:28px;border-radius:9999px;background:rgba(220,38,38,0.25);"><span style="width:16px;height:16px;border-radius:9999px;background:#dc2626;border:2.5px solid #fff;box-shadow:0 2px 8px rgba(220,38,38,0.6);"></span></span>`,
    });
  }
  if (colorKey === "responder") {
    return L.divIcon({
      className: "",
      iconSize: [26, 26],
      iconAnchor: [13, 13],
      html: `<span style="display:grid;place-items:center;width:26px;height:26px;border-radius:9999px;background:rgba(5,150,105,0.26);box-shadow:0 0 0 2px rgba(16,185,129,0.22);"><span style="width:14px;height:14px;border-radius:9999px;background:#059669;border:2.5px solid #fff;box-shadow:0 2px 8px rgba(5,150,105,0.65);"></span></span>`,
    });
  }
  const hex = MARKER_COLORS[colorKey] || MARKER_COLORS.default;
  return L.divIcon({
    className: "",
    iconSize: [18, 18],
    iconAnchor: [9, 9],
    html: `<span style="display:block;width:16px;height:16px;border-radius:9999px;background:${hex};border:2.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></span>`,
  });
}

function getTileConfig(isDark) {
  return isDark
    ? {
        url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
        attribution: "&copy; OpenStreetMap &copy; CARTO",
      }
    : {
        url: "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
        attribution: "&copy; OpenStreetMap &copy; CARTO",
      };
}

const OSM_FALLBACK_TILE = {
  url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution: "&copy; OpenStreetMap contributors",
};

function attachResilientTileLayer(map, tileRef, isDark) {
  if (tileRef.current) {
    map.removeLayer(tileRef.current);
    tileRef.current = null;
  }
  const tc = getTileConfig(isDark);
  let errorCount = 0;
  let switchedToFallback = false;

  const layer = L.tileLayer(tc.url, {
    attribution: tc.attribution,
    maxZoom: 19,
  });

  layer.on("tileerror", () => {
    errorCount += 1;
    if (!switchedToFallback && errorCount >= 3 && tileRef.current === layer) {
      switchedToFallback = true;
      map.removeLayer(layer);
      tileRef.current = L.tileLayer(OSM_FALLBACK_TILE.url, {
        attribution: OSM_FALLBACK_TILE.attribution,
        maxZoom: 19,
      }).addTo(map);
    }
  });

  tileRef.current = layer.addTo(map);
}

export default function LeafletMapView({
  center = [23.8103, 90.4125],
  zoom = 13,
  you = null,
  focus = null,
  markers = [],
  polylines = [],
  height = 360,
  onSelectMarker,
  onMarkerClick,
}) {
  const handleSelectMarker = onSelectMarker || onMarkerClick;
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const tileRef = useRef(null);
  const layerGroupRef = useRef(null);

  const [isDark, setIsDark] = useState(() =>
    typeof document !== "undefined" ? document.documentElement.classList.contains("dark") : false
  );

  // Sync map tiles with HealthORE dark/light class toggles
  useEffect(() => {
    if (typeof document === "undefined") return;
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains("dark"));
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  const validMarkers = useMemo(
    () =>
      Array.isArray(markers)
        ? markers.filter((m) => typeof m?.lat === "number" && typeof m?.lng === "number")
        : [],
    [markers]
  );
  const emergencyMarker = validMarkers.find((m) => m.color === "emergency") || null;

  const focusTuple = normalizeLatLng(focus);
  const youTuple = normalizeLatLng(you);
  const centerTuple = normalizeLatLng(center);
  const target =
    focusTuple ||
    (emergencyMarker ? [emergencyMarker.lat, emergencyMarker.lng] : null) ||
    youTuple ||
    centerTuple ||
    MAP_FALLBACK_CENTER;

  const [lat, lng] = target;
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lng);
  const hasFocus = focusTuple !== null;

  // Initialize Leaflet map once + keep viewport size synced
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [lat, lng],
      zoom,
      zoomControl: true,
    });

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const rafId = requestAnimationFrame(() => map.invalidateSize());
    const timerId = window.setTimeout(() => map.invalidateSize(), 150);

    let ro = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => map.invalidateSize());
      ro.observe(el);
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      if (ro) ro.disconnect();
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      layerGroupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load/update tile layer on mount and dark mode change (with automatic OSM fallback)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    attachResilientTileLayer(map, tileRef, isDark);
  }, [isDark]);

  // Smooth pan/zoom when focus/center changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !hasCoords) return;
    map.setView([lat, lng], hasFocus ? Math.max(zoom, 15) : zoom, { animate: true });
  }, [lat, lng, zoom, hasFocus, hasCoords]);

  // Render markers
  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    if (you && typeof you.lat === "number" && typeof you.lng === "number") {
      const youMarker = L.marker([you.lat, you.lng], {
        icon: buildMarkerIcon("you"),
        zIndexOffset: 500,
      }).bindPopup("<strong>Your Location</strong>");
      group.addLayer(youMarker);
    }

    if (Array.isArray(polylines)) {
      for (const line of polylines) {
        if (!Array.isArray(line?.points) || line.points.length < 2) continue;
        const pts = line.points.filter(
          (p) =>
            Array.isArray(p) &&
            typeof p[0] === "number" &&
            typeof p[1] === "number" &&
            Number.isFinite(p[0]) &&
            Number.isFinite(p[1])
        );
        if (pts.length < 2) continue;
        L.polyline(pts, {
          color: line.color || "#059669",
          weight: line.weight || 3,
          opacity: line.opacity ?? 0.85,
          dashArray: line.dashed ? "6 8" : undefined,
        }).addTo(group);
      }
    }

    for (const m of validMarkers) {
      const iconKey = m.color || "default";
      const dirs = googleMapsDirectionsUrl(m.lat, m.lng);
      const popupHtml = `<div style="min-width:160px;font-family:system-ui,sans-serif;font-size:12.5px;line-height:1.4;">
        <p style="margin:0;font-weight:600;">${escapeHtml(m.popup || "Location")}</p>
        ${
          dirs
            ? `<a href="${escapeHtml(dirs)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:6px;color:#2563eb;font-weight:600;text-decoration:none;">Directions &rarr;</a>`
            : ""
        }
      </div>`;
      const marker = L.marker([m.lat, m.lng], {
        icon: buildMarkerIcon(iconKey),
        zIndexOffset: iconKey === "emergency" ? 900 : iconKey === "responder" ? 800 : 100,
      }).bindPopup(popupHtml);

      if (handleSelectMarker) {
        marker.on("click", () => handleSelectMarker(m));
      }
      group.addLayer(marker);
    }
  }, [you, validMarkers, polylines, handleSelectMarker]);

  const openUrl = hasCoords ? googleMapsPinUrl(lat, lng) : null;
  const dirsUrl = hasCoords ? googleMapsDirectionsUrl(lat, lng) : null;

  return (
    <div
      className="relative isolate z-0 flex w-full flex-col overflow-hidden rounded-2xl bg-slate-100 dark:bg-[#0e1320]"
      style={{ height }}
    >
      {emergencyMarker?.popup && (
        <div className="pointer-events-none absolute top-3 left-14 right-3 z-[401] flex items-center">
          <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-600/95 px-3 py-1 text-[11.5px] font-semibold text-white shadow-md backdrop-blur-sm">
            <Siren className="h-3.5 w-3.5 shrink-0 animate-pulse" />
            <span className="truncate">{emergencyMarker.popup}</span>
          </span>
        </div>
      )}

      <div ref={containerRef} className="h-full w-full flex-1 z-0" />

      {openUrl && (
        <div className="pointer-events-none absolute right-3 bottom-3 z-[401] flex flex-wrap items-center justify-end gap-1.5">
          {dirsUrl && (
            <a
              href={dirsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="app-btn-secondary pointer-events-auto bg-white/95 px-2.5 py-1.5 text-[11px] shadow-md dark:bg-zinc-900/95"
            >
              <Navigation className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
              <span>Directions</span>
            </a>
          )}
          <a
            href={openUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="app-btn-primary pointer-events-auto px-2.5 py-1.5 text-[11px] shadow-md"
          >
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span>Open Maps</span>
            <ExternalLink className="h-3 w-3 shrink-0 opacity-80" />
          </a>
        </div>
      )}
    </div>
  );
}
