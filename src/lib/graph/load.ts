/** Grafo de calles (~2 MB) guardado en el dispositivo para calcular rutas sin conexión. Se usa desde el Web Worker. */

import { loadOfflineAsset, type OfflineAsset } from "../offlineAsset.ts";

export const GRAPH_ASSET: OfflineAsset = {
  url: "/maps/sevilla-graph.bin.gz",
  // Fecha de los datos de OpenStreetMap con los que se construyó.
  version: "20261203-v2",
  cacheName: "rutavoz-graph",
  description: "el mapa de calles",
};

export const loadGraphBytes = () => loadOfflineAsset(GRAPH_ASSET);
