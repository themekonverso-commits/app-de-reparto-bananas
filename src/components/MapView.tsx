"use client";

import {
  LngLatBounds,
  Map as MapLibreMap,
  NavigationControl,
  type GeoJSONSource,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { FileSource, PMTiles } from "pmtiles";
import { useEffect, useRef, useState } from "react";
import { BRAND, buildStyle, getProtocol } from "@/lib/mapStyle";
import { MAP_BOUNDS, MAP_URL } from "@/lib/offlineMap";
import { useRouteShape } from "@/lib/useRouteShape";


type Props = {
  /** Copia local del mapa (sin conexión) o null para leerlo del servidor. */
  offlineFile: File | null;
};

export default function MapView({ offlineFile }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [ready, setReady] = useState(false);
  const { points, line, onRoads, pointKey } = useRouteShape();

  // Crear el mapa (y recrearlo si pasamos de servidor a copia local).
  useEffect(() => {
    if (!container.current) return;
    const archive = new PMTiles(offlineFile ? new FileSource(offlineFile) : `${window.location.origin}${MAP_URL}`);
    getProtocol().add(archive);

    const [w, s, e, n] = MAP_BOUNDS;
    const map = new MapLibreMap({
      container: container.current,
      style: buildStyle(archive),
      bounds: [
        [-6.06, 37.33],
        [-5.92, 37.43],
      ], // Sevilla capital al abrir
      maxBounds: [
        [w - 0.3, s - 0.3],
        [e + 0.3, n + 0.3],
      ],
      minZoom: 7,
      maxZoom: 18,
      attributionControl: { compact: true },
    });
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    map.on("load", () => {
      map.addSource("route", { type: "geojson", data: emptyCollection() });
      map.addSource("stops", { type: "geojson", data: emptyCollection() });
      map.addLayer({
        id: "route-line",
        type: "line",
        source: "route",
        filter: ["==", ["get", "kind"], "straight"],
        paint: { "line-color": BRAND, "line-width": 3, "line-opacity": 0.6, "line-dasharray": [2, 1.5] },
      });
      map.addLayer({
        id: "route-road",
        type: "line",
        source: "route",
        filter: ["==", ["get", "kind"], "road"],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": BRAND, "line-width": 5, "line-opacity": 0.85 },
      });
      map.addLayer({
        id: "stops-circle",
        type: "circle",
        source: "stops",
        paint: {
          "circle-radius": 13,
          "circle-color": ["case", ["==", ["get", "kind"], "start"], "#14201d", BRAND],
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 2,
        },
      });
      map.addLayer({
        id: "stops-label",
        type: "symbol",
        source: "stops",
        layout: {
          "text-field": ["get", "label"],
          "text-font": ["Noto Sans Medium"],
          "text-size": 12,
          "text-allow-overlap": true,
        },
        paint: { "text-color": "#ffffff" },
      });
      mapRef.current = map;
      setReady(true);
    });
    return () => {
      mapRef.current = null;
      setReady(false);
      map.remove();
    };
  }, [offlineFile]);

  // Pintar paradas y recorrido cada vez que cambian.
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !ready) return;
    (m.getSource("stops") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: points.map((p) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [p.location.lng, p.location.lat] },
        properties: { label: p.label, kind: p.kind },
      })),
    });
    (m.getSource("route") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features:
        line.length >= 2
          ? [{ type: "Feature", geometry: { type: "LineString", coordinates: line.map(([lat, lng]) => [lng, lat]) }, properties: { kind: onRoads ? "road" : "straight" } }]
          : [],
    });
  }, [points, line, onRoads, ready]);

  // Encuadrar todas las paradas cuando cambia el conjunto de puntos.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !pointKey) return;
    const bounds = new LngLatBounds();
    for (const p of pointKey.split("|")) {
      const [lat, lng] = p.split(",").map(Number);
      bounds.extend([lng, lat]);
    }
    map.fitBounds(bounds, { padding: 40, maxZoom: 15, duration: 600 });
  }, [pointKey, ready]);

  return <div ref={container} className="h-72 w-full overflow-hidden rounded-xl bg-[#e8ece9] shadow-sm" />;
}

function emptyCollection(): GeoJSON.FeatureCollection {
  return { type: "FeatureCollection", features: [] };
}
