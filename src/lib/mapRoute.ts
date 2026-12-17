/** Capas del recorrido y las paradas numeradas, compartidas por los mapas que no son de navegación. */

import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";

/** Colores de banana's: la línea en su verde y los puntos en su amarillo; el destino, una banana. */
const VERDE_BANANAS = "#023626";
const AMARILLO_BANANAS = "#FFC20E";
const ICONOS = {
  "destino-banana": "/marca/destino-banana.svg",
  "inicio-casa": "/marca/inicio-casa.svg",
} as const;

type Punto = {
  location: { lat: number; lng: number };
  label: string;
  kind: "start" | "stop";
};

export function addRouteLayers(map: MapLibreMap, color = VERDE_BANANAS): void {
  // La banana (destino) y la casa (salida) son dibujos aparte; aparecen en cuanto cargan.
  for (const [id, url] of Object.entries(ICONOS)) {
    const img = new Image(64, 64);
    img.onload = () => {
      if (!map.hasImage(id)) map.addImage(id, img, { pixelRatio: 2 });
    };
    img.src = url;
  }
  map.addSource("route", { type: "geojson", data: emptyCollection() });
  map.addSource("stops", { type: "geojson", data: emptyCollection() });
  map.addLayer({
    id: "route-line",
    type: "line",
    source: "route",
    filter: ["==", ["get", "kind"], "straight"],
    paint: {
      "line-color": color,
      "line-width": 3,
      "line-opacity": 0.6,
      "line-dasharray": [2, 1.5],
    },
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
    filter: ["==", ["get", "icono"], ""],
    paint: {
      "circle-radius": 13,
      "circle-color": AMARILLO_BANANAS,
      "circle-stroke-color": VERDE_BANANAS,
      "circle-stroke-width": 2.5,
    },
  });
  map.addLayer({
    id: "stops-label",
    type: "symbol",
    source: "stops",
    filter: ["==", ["get", "icono"], ""],
    layout: {
      "text-field": ["get", "label"],
      "text-font": ["Noto Sans Medium"],
      "text-size": 12,
      "text-allow-overlap": true,
    },
    paint: { "text-color": VERDE_BANANAS },
  });
  map.addLayer({
    id: "stops-banana",
    type: "symbol",
    source: "stops",
    filter: ["!=", ["get", "icono"], ""],
    layout: {
      "icon-image": ["get", "icono"],
      "icon-allow-overlap": true,
      "icon-anchor": "center",
    },
  });
}

export function paintRoute(
  map: MapLibreMap,
  points: Punto[],
  line: [number, number][],
  onRoads: boolean,
): void {
  const ultimaParada = points.map((p) => p.kind).lastIndexOf("stop");
  (map.getSource("stops") as GeoJSONSource | undefined)?.setData({
    type: "FeatureCollection",
    features: points.map((p, i) => ({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [p.location.lng, p.location.lat],
      },
      // La salida es una casa y la última parada (el destino) una banana; las demás, puntos amarillos numerados.
      properties: {
        label: p.label,
        kind: p.kind,
        icono:
          p.kind === "start"
            ? "inicio-casa"
            : i === ultimaParada
              ? "destino-banana"
              : "",
      },
    })),
  });
  (map.getSource("route") as GeoJSONSource | undefined)?.setData({
    type: "FeatureCollection",
    features:
      line.length >= 2
        ? [
            {
              type: "Feature",
              geometry: {
                type: "LineString",
                coordinates: line.map(([lat, lng]) => [lng, lat]),
              },
              properties: { kind: onRoads ? "road" : "straight" },
            },
          ]
        : [],
  });
}

export function emptyCollection(): GeoJSON.FeatureCollection {
  return { type: "FeatureCollection", features: [] };
}
