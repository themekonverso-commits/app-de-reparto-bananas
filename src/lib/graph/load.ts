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
  cacheName: "reparto-graph",
  description: "el mapa de calles",
};

export const GRAPH_ASSETS: Record<TravelMode, OfflineAsset> = {
  car: GRAPH_ASSET,
  // El reparto va siempre en moto o coche: los otros modos usan el mismo mapa de calles.
  bike: GRAPH_ASSET,
  foot: GRAPH_ASSET,
};

export const loadGraphBytes = (mode: TravelMode = "car") => loadOfflineAsset(GRAPH_ASSETS[mode]);
