/** Capas del recorrido y las paradas numeradas, compartidas por los mapas que no son de navegación. */

import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import { BRAND } from "./mapStyle";

type Punto = { location: { lat: number; lng: number }; label: string; kind: "start" | "stop" };

export function addRouteLayers(map: MapLibreMap, color = BRAND): void {
  map.addSource("route", { type: "geojson", data: emptyCollection() });
  map.addSource("stops", { type: "geojson", data: emptyCollection() });
  map.addLayer({
    id: "route-line",
    type: "line",
    source: "route",
    filter: ["==", ["get", "kind"], "straight"],
    paint: { "line-color": color, "line-width": 3, "line-opacity": 0.6, "line-dasharray": [2, 1.5] },
  });
  map.addLayer({
    id: "route-road",
    type: "line",
    source: "route",
    filter: ["==", ["get", "kind"], "road"],
    layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": color, "line-width": 5, "line-opacity": 0.85 },
  });
  map.addLayer({
    id: "stops-circle",
    type: "circle",
    source: "stops",
    paint: {
      "circle-radius": 13,
      "circle-color": ["case", ["==", ["get", "kind"], "start"], "#14201d", color],
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": 2,
    },
  });
  map.addLayer({
    id: "stops-label",
    type: "symbol",
    source: "stops",
    layout: { "text-field": ["get", "label"], "text-font": ["Noto Sans Medium"], "text-size": 12, "text-allow-overlap": true },
    paint: { "text-color": "#ffffff" },
  });
}

export function paintRoute(map: MapLibreMap, points: Punto[], line: [number, number][], onRoads: boolean): void {
  (map.getSource("stops") as GeoJSONSource | undefined)?.setData({
    type: "FeatureCollection",
    features: points.map((p) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [p.location.lng, p.location.lat] },
      properties: { label: p.label, kind: p.kind },
    })),
  });
  (map.getSource("route") as GeoJSONSource | undefined)?.setData({
    type: "FeatureCollection",
    features:
      line.length >= 2
        ? [{ type: "Feature", geometry: { type: "LineString", coordinates: line.map(([lat, lng]) => [lng, lat]) }, properties: { kind: onRoads ? "road" : "straight" } }]
        : [],
  });
}

export function emptyCollection(): GeoJSON.FeatureCollection {
  return { type: "FeatureCollection", features: [] };
}
