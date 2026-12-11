/** Grafos pequeños para las pruebas (no es una prueba en sí). */

import { decodeGraph, encodeGraph, type RoadGraph } from "./format";

export type Seg = [from: number, to: number, fwd: number, bwd: number, geometry?: [number, number][], name?: string, flags?: number];

/** Tipo de vía por defecto en las pruebas: residential. */
const RESIDENTIAL = 11;

/** Grafo de prueba; pasa siempre por codificar y decodificar, como el archivo real. */
export function makeGraph(vertices: [number, number][], segs: Seg[]): RoadGraph {
  const geom = segs.flatMap((s) => s[4] ?? []);
  const geomStart = new Uint32Array(segs.length + 1);
  segs.forEach((s, i) => (geomStart[i + 1] = geomStart[i] + (s[4]?.length ?? 0)));
  const names = ["", ...new Set(segs.map((s) => s[5] ?? "").filter(Boolean))];
  const g: RoadGraph = {
    names,
    segName: Uint32Array.from(segs.map((s) => names.indexOf(s[5] ?? ""))),
    segFlags: Uint8Array.from(segs.map((s) => s[6] ?? RESIDENTIAL)),
    vertexCount: vertices.length,
    segmentCount: segs.length,
    vertexCoords: Int32Array.from(vertices.flatMap(([lat, lng]) => [Math.round(lat * 1e6), Math.round(lng * 1e6)])),
    segFrom: Uint32Array.from(segs.map((s) => s[0])),
    segTo: Uint32Array.from(segs.map((s) => s[1])),
    segFwd: Uint16Array.from(segs.map((s) => s[2])),
    segBwd: Uint16Array.from(segs.map((s) => s[3])),
    geomStart,
    geomCoords: Int32Array.from(geom.flatMap(([lat, lng]) => [Math.round(lat * 1e6), Math.round(lng * 1e6)])),
    bbox: [-6.1, 37.3, -5.9, 37.5],
  };
  return decodeGraph(encodeGraph(g));
}

