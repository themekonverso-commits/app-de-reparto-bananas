/** Estilo del mapa (Protomaps sobre OpenStreetMap) y protocolo pmtiles://, compartidos por los mapas de la app. */

import { layers, namedFlavor } from "@protomaps/basemaps";
import { addProtocol, setWorkerUrl, type StyleSpecification } from "maplibre-gl";
import maplibrePkg from "maplibre-gl/package.json";
import { FileSource, PMTiles, Protocol } from "pmtiles";
import { MAP_URL } from "./offlineMap";

export const BRAND = "#0F6B4E";

// El protocolo pmtiles:// y el worker se configuran una sola vez por página.
let protocol: Protocol | null = null;
export function getProtocol(): Protocol {
  if (!protocol) {
    // Copiado a public/ por scripts/copy-map-worker.mjs.
    setWorkerUrl(`${window.location.origin}/maplibre/maplibre-gl-worker-${maplibrePkg.version}.mjs`);
    protocol = new Protocol();
    addProtocol("pmtiles", protocol.tile);
  }
  return protocol;
}

/** Gris claro, calles blancas y etiquetas discretas, como el mapa de las apps de reparto. */
export type MapFlavor = "light" | "grayscale";

export function buildStyle(archive: PMTiles, flavor: MapFlavor = "grayscale"): StyleSpecification {
  const origin = window.location.origin;
  return {
    version: 8,
    glyphs: `${origin}/basemaps-assets/fonts/{fontstack}/{range}.pbf`,
    sprite: `${origin}/basemaps-assets/sprites/v4/light`,
    sources: {
      protomaps: {
        type: "vector",
        url: `pmtiles://${archive.source.getKey()}`,
        attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> · <a href="https://protomaps.com" target="_blank">Protomaps</a>',
      },
    },
    layers: layers("protomaps", namedFlavor(flavor), { lang: "es" }),
  };
}

/** El archivo del mapa: la copia guardada en el teléfono o, si no hay, el del servidor. */
export function openArchive(offlineFile: File | null): PMTiles {
  const archive = new PMTiles(offlineFile ? new FileSource(offlineFile) : `${window.location.origin}${MAP_URL}`);
  getProtocol().add(archive);
  return archive;
}
