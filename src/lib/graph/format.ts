/**
 * Formato binario del grafo de calles ("RVG", versión 2: añade nombres de calle y tipo de vía).
 *
 * Lo escribe `scripts/build-graph.ts` a partir de OpenStreetMap y lo lee la app.
 * Este archivo no importa nada para que Node pueda ejecutarlo tal cual (type stripping).
 *
 * El grafo está formado por:
 *  - vértices: cruces y finales de calle, en microgrados (lat·1e6, lng·1e6);
 *  - tramos: calle entre dos vértices, con el tiempo en cada sentido, sus puntos intermedios,
 *    su nombre y su tipo de vía.
 *
 * Los números se guardan como diferencias respecto al anterior: son pequeños y gzip los comprime mucho mejor.
 */

export const GRAPH_MAGIC = 0x31475652; // "RVG1" en little-endian
export const GRAPH_VERSION = 2;
/** Valor de tiempo que indica que el tramo no se puede recorrer en ese sentido. */
export const NO_ACCESS = 0xffff;
/** Tiempo máximo representable en un tramo, en décimas de segundo. */
export const MAX_SEGMENT_TIME = NO_ACCESS - 1;

/** Tipos de vía (highway=… de OpenStreetMap), en el orden en que se guardan en segFlags. */
export const ROAD_CLASSES = [
  "motorway",
  "motorway_link",
  "trunk",
  "trunk_link",
  "primary",
  "primary_link",
  "secondary",
  "secondary_link",
  "tertiary",
  "tertiary_link",
  "unclassified",
  "residential",
  "living_street",
  "service",
  "road",
  // Solo en las redes de a pie y de bici: aceras, sendas, carriles bici y escaleras.
  "path",
] as const;
export type RoadClass = (typeof ROAD_CLASSES)[number];
/** segFlags: los 4 bits bajos son el índice en ROAD_CLASSES. */
export const CLASS_MASK = 0x0f;
/** segFlags: el tramo es parte de una rotonda. */
export const FLAG_ROUNDABOUT = 0x40;

export interface RoadGraph {
  vertexCount: number;
  segmentCount: number;
  /** [lat0, lng0, lat1, lng1, …] en microgrados. */
  vertexCoords: Int32Array;
  segFrom: Uint32Array;
  segTo: Uint32Array;
  /** Tiempo de `from` a `to`, en décimas de segundo; NO_ACCESS si es dirección prohibida. */
  segFwd: Uint16Array;
  /** Tiempo de `to` a `from`, en décimas de segundo; NO_ACCESS si es dirección prohibida. */
  segBwd: Uint16Array;
  /** Puntos intermedios del tramo i: geomCoords[2·geomStart[i] … 2·geomStart[i+1]). */
  geomStart: Uint32Array;
  /** [lat, lng, …] en microgrados. */
  geomCoords: Int32Array;
  /** [minLng, minLat, maxLng, maxLat] en grados. */
  bbox: [number, number, number, number];
  /** Nombres de calle; el 0 es "" (sin nombre). */
  names: string[];
  /** Índice en `names` de cada tramo. */
  segName: Uint32Array;
  /** Tipo de vía y marcas de cada tramo (ver CLASS_MASK, FLAG_ROUNDABOUT). */
  segFlags: Uint8Array;
}

const HEADER_WORDS = 9;

const align4 = (n: number) => (n + 3) & ~3;

export function encodeGraph(g: RoadGraph): Uint8Array {
  const V = g.vertexCount;
  const S = g.segmentCount;
  const G = g.geomStart[S];
  if (g.vertexCoords.length !== 2 * V) throw new Error("vertexCoords no coincide con vertexCount");
  if (g.geomCoords.length !== 2 * G) throw new Error("geomCoords no coincide con geomStart");
  if (g.segName.length !== S || g.segFlags.length !== S) throw new Error("segName/segFlags no coinciden con segmentCount");
  const namesBytes = new TextEncoder().encode(JSON.stringify(g.names));

  const size =
    HEADER_WORDS * 4 +
    V * 8 + // vertexCoords
    S * 8 + // segFrom (Δ) + segTo (relativo a from)
    align4(S * 4) + // segFwd + segBwd
    align4(S * 2) + // número de puntos intermedios de cada tramo
    G * 8 + // geomCoords (Δ)
    4 +
    align4(namesBytes.length) + // tabla de nombres (JSON)
    S * 4 + // segName (Δ)
    align4(S); // segFlags
  const out = new ArrayBuffer(size);
  const view = new DataView(out);
  let p = 0;
  const i32 = (v: number) => {
    view.setInt32(p, v, true);
    p += 4;
  };
  const u16 = (v: number) => {
    view.setUint16(p, v, true);
    p += 2;
  };
  const pad = () => {
    p = align4(p);
  };

  i32(GRAPH_MAGIC);
  i32(GRAPH_VERSION);
  i32(V);
  i32(S);
  i32(G);
  for (const b of g.bbox) i32(Math.round(b * 1e6));

  let prevLat = 0;
  let prevLng = 0;
  for (let v = 0; v < V; v++) {
    const lat = g.vertexCoords[2 * v];
    const lng = g.vertexCoords[2 * v + 1];
    i32(lat - prevLat);
    i32(lng - prevLng);
    prevLat = lat;
    prevLng = lng;
  }

  let prevFrom = 0;
  for (let s = 0; s < S; s++) {
    i32(g.segFrom[s] - prevFrom);
    i32(g.segTo[s] - g.segFrom[s]);
    prevFrom = g.segFrom[s];
  }

  for (let s = 0; s < S; s++) u16(g.segFwd[s]);
  for (let s = 0; s < S; s++) u16(g.segBwd[s]);
  pad();

  for (let s = 0; s < S; s++) {
    const n = g.geomStart[s + 1] - g.geomStart[s];
    if (n > 0xffff) throw new Error(`El tramo ${s} tiene demasiados puntos (${n})`);
    u16(n);
  }
  pad();

  for (let s = 0; s < S; s++) {
    // Cada tramo empieza a contar desde su vértice de origen.
    let lat = g.vertexCoords[2 * g.segFrom[s]];
    let lng = g.vertexCoords[2 * g.segFrom[s] + 1];
    for (let k = g.geomStart[s]; k < g.geomStart[s + 1]; k++) {
      i32(g.geomCoords[2 * k] - lat);
      i32(g.geomCoords[2 * k + 1] - lng);
      lat = g.geomCoords[2 * k];
      lng = g.geomCoords[2 * k + 1];
    }
  }

  i32(namesBytes.length);
  new Uint8Array(out, p, namesBytes.length).set(namesBytes);
  p += namesBytes.length;
  pad();
  let prevName = 0;
  for (let s = 0; s < S; s++) {
    if (g.segName[s] >= g.names.length) throw new Error(`El tramo ${s} tiene un nombre fuera de rango`);
    i32(g.segName[s] - prevName);
    prevName = g.segName[s];
  }
  new Uint8Array(out, p, S).set(g.segFlags);
  p += S;
  pad();

  if (p !== size) throw new Error(`Tamaño inesperado: ${p} != ${size}`);
  return new Uint8Array(out);
}

export function decodeGraph(bytes: Uint8Array): RoadGraph {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let p = 0;
  const i32 = () => {
    const v = view.getInt32(p, true);
    p += 4;
    return v;
  };
  const u16 = () => {
    const v = view.getUint16(p, true);
    p += 2;
    return v;
  };

  if (bytes.byteLength < HEADER_WORDS * 4 || i32() !== GRAPH_MAGIC) throw new Error("El archivo no es un grafo de banana's Reparto");
  const version = i32();
  if (version !== GRAPH_VERSION) throw new Error(`Versión de grafo no soportada: ${version}`);
  const V = i32();
  const S = i32();
  const G = i32();
  const bbox: [number, number, number, number] = [i32() / 1e6, i32() / 1e6, i32() / 1e6, i32() / 1e6];

  const vertexCoords = new Int32Array(2 * V);
  let lat = 0;
  let lng = 0;
  for (let v = 0; v < V; v++) {
    lat += i32();
    lng += i32();
    vertexCoords[2 * v] = lat;
    vertexCoords[2 * v + 1] = lng;
  }

  const segFrom = new Uint32Array(S);
  const segTo = new Uint32Array(S);
  let from = 0;
  for (let s = 0; s < S; s++) {
    from += i32();
    segFrom[s] = from;
    segTo[s] = from + i32();
    if (segTo[s] >= V || from >= V) throw new Error("Grafo dañado: tramo con vértice fuera de rango");
  }

  const segFwd = new Uint16Array(S);
  const segBwd = new Uint16Array(S);
  for (let s = 0; s < S; s++) segFwd[s] = u16();
  for (let s = 0; s < S; s++) segBwd[s] = u16();
  p = align4(p);

  const geomStart = new Uint32Array(S + 1);
  for (let s = 0; s < S; s++) geomStart[s + 1] = geomStart[s] + u16();
  p = align4(p);
  if (geomStart[S] !== G) throw new Error("Grafo dañado: geometría incompleta");

  const geomCoords = new Int32Array(2 * G);
  for (let s = 0; s < S; s++) {
    lat = vertexCoords[2 * segFrom[s]];
    lng = vertexCoords[2 * segFrom[s] + 1];
    for (let k = geomStart[s]; k < geomStart[s + 1]; k++) {
      lat += i32();
      lng += i32();
      geomCoords[2 * k] = lat;
      geomCoords[2 * k + 1] = lng;
    }
  }

  const namesLen = i32();
  if (namesLen < 0 || p + namesLen > bytes.byteLength) throw new Error("Grafo dañado: tabla de nombres");
  const names: unknown = JSON.parse(new TextDecoder().decode(bytes.subarray(p, p + namesLen)));
  if (!Array.isArray(names) || names.some((n) => typeof n !== "string")) throw new Error("Grafo dañado: tabla de nombres");
  p = align4(p + namesLen);
  const segName = new Uint32Array(S);
  let name = 0;
  for (let s = 0; s < S; s++) {
    name += i32();
    if (name < 0 || name >= names.length) throw new Error("Grafo dañado: nombre fuera de rango");
    segName[s] = name;
  }
  if (p + S > bytes.byteLength) throw new Error("Grafo dañado: faltan datos");
  const segFlags = bytes.slice(p, p + S);
  p = align4(p + S);

  if (p !== bytes.byteLength) throw new Error("Grafo dañado: sobran o faltan datos");
  return {
    vertexCount: V,
    segmentCount: S,
    vertexCoords,
    segFrom,
    segTo,
    segFwd,
    segBwd,
    geomStart,
    geomCoords,
    bbox,
    names: names as string[],
    segName,
    segFlags,
  };
}
