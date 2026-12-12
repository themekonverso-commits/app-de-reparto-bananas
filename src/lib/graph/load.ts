/**
 * Mapas de calles guardados en el dispositivo para calcular rutas sin conexión. Se usan desde el
 * Web Worker. Hay uno por forma de ir: el de coche (~2,4 MB) se usa siempre; los de bici (~3,2 MB)
 * y a pie (~3,4 MB) se descargan la primera vez que se elige ese modo (o con «Descargar mapa»).
 */

import { loadOfflineAsset, type OfflineAsset } from "../offlineAsset.ts";
import type { TravelMode } from "../types";

export const GRAPH_ASSET: OfflineAsset = {
  url: "/maps/sevilla-graph.bin.gz",
  // Fecha de los datos de OpenStreetMap con los que se construyó.
  version: "20261203-v2",
  cacheName: "rutavoz-graph",
  description: "el mapa de calles",
};

export const GRAPH_ASSETS: Record<TravelMode, OfflineAsset> = {
  car: GRAPH_ASSET,
  bike: { url: "/maps/sevilla-bike.bin.gz", version: "20261211-v1", cacheName: "rutavoz-graph-bike", description: "el mapa de carriles bici" },
  foot: { url: "/maps/sevilla-foot.bin.gz", version: "20261211-v1", cacheName: "rutavoz-graph-foot", description: "el mapa para ir a pie" },
};

export const loadGraphBytes = (mode: TravelMode = "car") => loadOfflineAsset(GRAPH_ASSETS[mode]);
