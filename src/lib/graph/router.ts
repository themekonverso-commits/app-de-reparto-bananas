/**
 * Motor de rutas propio sobre el grafo de calles (ver format.ts). Funciona sin conexión.
 *
 * - snap(): lleva un punto a la calle más cercana (tramo + fracción recorrida).
 * - matrix(): tiempos de conducción entre todos los puntos (Dijkstra desde cada uno).
 * - path(): recorrido por las calles entre dos puntos, para dibujarlo en el mapa.
 *
 * Los tiempos del grafo están en décimas de segundo; hacia fuera se devuelven en segundos.
 */

import type { LatLng } from "../types";
import { NO_ACCESS, type RoadGraph } from "./format.ts";

export interface Snap {
  seg: number;
  /** Fracción de la longitud del tramo, medida desde su vértice `from` (0…1). */
  frac: number;
  /** Metros entre el punto pedido y la calle. */
  distance: number;
  point: LatLng;
  /** Si se conoce el sentido de la marcha: 1 = hacia `to`, -1 = hacia `from`. Solo se sale en ese sentido. */
  dir?: 1 | -1;
}

/** Otra salida posible en un cruce (para decidir si hace falta indicar el giro). */
export interface JunctionExit {
  /** Rumbo inicial de la salida, en grados (0 = norte, 90 = este). */
  bearing: number;
  name: string;
  flags: number;
}

/** Trozo del recorrido sobre un mismo tramo de calle. */
export interface RoutePiece {
  /** Índices en `coords` donde empieza y acaba. */
  start: number;
  end: number;
  name: string;
  /** Tipo de vía y marcas (ver segFlags en format.ts). */
  flags: number;
  meters: number;
  seconds: number;
  /** Salidas que no se toman en el cruce del final de este trozo (vacío en el último). */
  others: JunctionExit[];
}

export interface RoutePath {
  seconds: number;
  meters: number;
  /** Puntos [lat, lng] del recorrido. */
  coords: [number, number][];
  /** Trozos recorridos, en orden; sirven para las indicaciones giro a giro. */
  pieces: RoutePiece[];
}

/** Distancia a la que se mide el rumbo de una salida, para que una curva justo en el cruce no engañe. */
const BEARING_PROBE_M = 20;

/** Tamaño de celda del índice espacial, en grados (~440 m de alto, ~350 m de ancho en Sevilla). */
const CELL = 0.004;
/** Radio máximo de búsqueda de la calle más cercana, en celdas (~4 km). */
const MAX_RINGS = 12;
const M_PER_DEG_LAT = 110574;
const M_PER_DEG_LNG_EQ = 111320;

class MinHeap {
  keys = new Float64Array(1024);
  vals = new Int32Array(1024);
  size = 0;
  clear() {
    this.size = 0;
  }
  push(key: number, val: number) {
    if (this.size === this.keys.length) {
      const k = new Float64Array(this.size * 2);
      k.set(this.keys);
      this.keys = k;
      const v = new Int32Array(this.size * 2);
      v.set(this.vals);
      this.vals = v;
    }
    let i = this.size++;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.keys[parent] <= key) break;
      this.keys[i] = this.keys[parent];
      this.vals[i] = this.vals[parent];
      i = parent;
    }
    this.keys[i] = key;
    this.vals[i] = val;
  }
  /** Saca el mínimo; su clave queda en `lastKey`. */
  lastKey = 0;
  pop(): number {
    const top = this.vals[0];
    this.lastKey = this.keys[0];
    const key = this.keys[--this.size];
    const val = this.vals[this.size];
    let i = 0;
    const half = this.size >> 1;
    while (i < half) {
      let child = 2 * i + 1;
      if (child + 1 < this.size && this.keys[child + 1] < this.keys[child]) child++;
      if (this.keys[child] >= key) break;
      this.keys[i] = this.keys[child];
      this.vals[i] = this.vals[child];
      i = child;
    }
    this.keys[i] = key;
    this.vals[i] = val;
    return top;
  }
}

export class RoadRouter {
  readonly graph: RoadGraph;
  /** Longitud de cada tramo en metros. */
  readonly segLength: Float32Array;

  // Aristas dirigidas en formato CSR: las que salen del vértice v son first[v]…first[v+1].
  private first: Uint32Array;
  private edgeTo: Uint32Array;
  private edgeTime: Uint16Array;
  /** tramo·2 + (1 si se recorre de `to` a `from`). */
  private edgeSeg: Uint32Array;

  // Índice espacial: celdas ordenadas y los tramos que tocan cada una.
  private cellKeys: Float64Array;
  private cellStart: Uint32Array;
  private cellSegs: Uint32Array;
  private segSeen: Uint32Array;
  private query = 0;

  // Estado de Dijkstra reutilizable (se "limpia" cambiando el número de búsqueda).
  private dist: Float64Array;
  private reached: Uint32Array;
  private done: Uint32Array;
  private isTarget: Uint32Array;
  private predEdge: Int32Array;
  private run = 0;
  private heap = new MinHeap();

  constructor(graph: RoadGraph) {
    this.graph = graph;
    const { vertexCount: V, segmentCount: S, segFrom, segTo, segFwd, segBwd } = graph;

    this.segLength = new Float32Array(S);
    for (let s = 0; s < S; s++) {
      const pts = this.polyline(s);
      let len = 0;
      for (let i = 2; i < pts.length; i += 2) len += metersBetween(pts[i - 2], pts[i - 1], pts[i], pts[i + 1]);
      this.segLength[s] = len;
    }

    this.first = new Uint32Array(V + 1);
    for (let s = 0; s < S; s++) {
      if (segFwd[s] !== NO_ACCESS) this.first[segFrom[s] + 1]++;
      if (segBwd[s] !== NO_ACCESS) this.first[segTo[s] + 1]++;
    }
    for (let v = 0; v < V; v++) this.first[v + 1] += this.first[v];
    const E = this.first[V];
    this.edgeTo = new Uint32Array(E);
    this.edgeTime = new Uint16Array(E);
    this.edgeSeg = new Uint32Array(E);
    const fill = this.first.slice(0, V);
    for (let s = 0; s < S; s++) {
      if (segFwd[s] !== NO_ACCESS) {
        const e = fill[segFrom[s]]++;
        this.edgeTo[e] = segTo[s];
        this.edgeTime[e] = segFwd[s];
        this.edgeSeg[e] = s * 2;
      }
      if (segBwd[s] !== NO_ACCESS) {
        const e = fill[segTo[s]]++;
        this.edgeTo[e] = segFrom[s];
        this.edgeTime[e] = segBwd[s];
        this.edgeSeg[e] = s * 2 + 1;
      }
    }

    const { keys, start, segs } = this.buildGrid();
    this.cellKeys = keys;
    this.cellStart = start;
    this.cellSegs = segs;
    this.segSeen = new Uint32Array(S);

    this.dist = new Float64Array(V);
    this.reached = new Uint32Array(V);
    this.done = new Uint32Array(V);
    this.isTarget = new Uint32Array(V);
    this.predEdge = new Int32Array(V);
  }

  /** Puntos del tramo de `from` a `to` como [lat, lng, lat, lng, …] en grados. */
  polyline(s: number): number[] {
    const g = this.graph;
    const out: number[] = [g.vertexCoords[2 * g.segFrom[s]] / 1e6, g.vertexCoords[2 * g.segFrom[s] + 1] / 1e6];
    for (let k = g.geomStart[s]; k < g.geomStart[s + 1]; k++) out.push(g.geomCoords[2 * k] / 1e6, g.geomCoords[2 * k + 1] / 1e6);
    out.push(g.vertexCoords[2 * g.segTo[s]] / 1e6, g.vertexCoords[2 * g.segTo[s] + 1] / 1e6);
    return out;
  }

  private cellOf(lat: number, lng: number): [number, number] {
    const [minLng, minLat] = this.graph.bbox;
    return [Math.floor((lng - minLng) / CELL), Math.floor((lat - minLat) / CELL)];
  }

  private buildGrid() {
    const pairs: number[] = [];
    const S = this.graph.segmentCount;
    for (let s = 0; s < S; s++) {
      const pts = this.polyline(s);
      const cells = new Set<number>();
      for (let i = 2; i < pts.length; i += 2) {
        const [x0, y0] = this.cellOf(Math.min(pts[i - 2], pts[i]), Math.min(pts[i - 1], pts[i + 1]));
        const [x1, y1] = this.cellOf(Math.max(pts[i - 2], pts[i]), Math.max(pts[i - 1], pts[i + 1]));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) cells.add(cellKey(x, y));
      }
      for (const c of cells) pairs.push(c, s);
    }
    const order = new Uint32Array(pairs.length / 2);
    for (let i = 0; i < order.length; i++) order[i] = i;
    order.sort((a, b) => pairs[2 * a] - pairs[2 * b]);
    const keys: number[] = [];
    const start: number[] = [];
    const segs = new Uint32Array(order.length);
    order.forEach((p, i) => {
      if (!keys.length || keys[keys.length - 1] !== pairs[2 * p]) {
        keys.push(pairs[2 * p]);
        start.push(i);
      }
      segs[i] = pairs[2 * p + 1];
    });
    start.push(order.length);
    return { keys: Float64Array.from(keys), start: Uint32Array.from(start), segs };
  }

  private cellSegments(x: number, y: number): Uint32Array | null {
    const key = cellKey(x, y);
    let lo = 0;
    let hi = this.cellKeys.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      const k = this.cellKeys[mid];
      if (k === key) return this.cellSegs.subarray(this.cellStart[mid], this.cellStart[mid + 1]);
      if (k < key) lo = mid + 1;
      else hi = mid - 1;
    }
    return null;
  }

  /**
   * Como snap(), pero sabiendo hacia dónde se mueve el vehículo (rumbo GPS en grados):
   * prefiere calles que vayan en esa dirección y marca el sentido de salida.
   */
  snapMoving(p: LatLng, heading: number): Snap | null {
    const near = this.snapCandidates(p, 40);
    let best: Snap | null = null;
    let bestScore = Infinity;
    for (const c of near) {
      const b = this.bearingAt(c.seg, c.frac);
      const { segFwd, segBwd } = this.graph;
      for (const [dir, along] of [
        [1, b],
        [-1, (b + 180) % 360],
      ] as const) {
        if ((dir === 1 ? segFwd : segBwd)[c.seg] === NO_ACCESS) continue;
        const diff = Math.abs(angleDiff(along, heading));
        // Cada grado de desvío "cuesta" como 0,4 m de distancia a la calle.
        const score = c.distance + diff * 0.4;
        if (score < bestScore) {
          bestScore = score;
          best = { ...c, dir };
        }
      }
    }
    return best ?? this.snap(p);
  }

  /** Tramos a menos de `radius` metros, con su punto más cercano (para snapMoving). */
  private snapCandidates(p: LatLng, radius: number): Snap[] {
    const kx = M_PER_DEG_LNG_EQ * Math.cos((p.lat * Math.PI) / 180);
    const ky = M_PER_DEG_LAT;
    const [cx, cy] = this.cellOf(p.lat, p.lng);
    const q = ++this.query;
    const out: Snap[] = [];
    for (let y = cy - 1; y <= cy + 1; y++) {
      for (let x = cx - 1; x <= cx + 1; x++) {
        const segs = this.cellSegments(x, y);
        if (!segs) continue;
        for (const s of segs) {
          if (this.segSeen[s] === q) continue;
          this.segSeen[s] = q;
          const c = this.projectOnSegment(s, p, kx, ky);
          if (c.distance <= radius) out.push(c);
        }
      }
    }
    return out;
  }

  /** Punto del tramo `s` más cercano a `p` (proyección local en metros). */
  private projectOnSegment(s: number, p: LatLng, kx: number, ky: number): Snap {
    const pts = this.polyline(s);
    let along = 0;
    let segD = Infinity;
    let segAt = 0;
    let segPoint: LatLng = p;
    for (let i = 2; i < pts.length; i += 2) {
      const ax = (pts[i - 1] - p.lng) * kx;
      const ay = (pts[i - 2] - p.lat) * ky;
      const bx = (pts[i + 1] - p.lng) * kx;
      const by = (pts[i] - p.lat) * ky;
      const dx = bx - ax;
      const dy = by - ay;
      const len2 = dx * dx + dy * dy;
      const t = len2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
      const d = Math.hypot(ax + t * dx, ay + t * dy);
      const pieceLen = Math.sqrt(len2);
      if (d < segD) {
        segD = d;
        segAt = along + t * pieceLen;
        segPoint = { lat: pts[i - 2] + t * (pts[i] - pts[i - 2]), lng: pts[i - 1] + t * (pts[i + 1] - pts[i - 1]) };
      }
      along += pieceLen;
    }
    // A menos de medio metro de un extremo, el punto está en ese cruce (evita errores de redondeo).
    const frac = along <= 0 || segAt < 0.5 ? 0 : along - segAt < 0.5 ? 1 : segAt / along;
    return { seg: s, frac, distance: segD, point: segPoint };
  }

  /** Rumbo del tramo (sentido from → to) en la fracción indicada. */
  private bearingAt(s: number, frac: number): number {
    const half = 5 / (this.segLength[s] || 1); // ±5 m alrededor del punto
    const pts = this.slice(s, Math.max(0, frac - half), Math.min(1, frac + half));
    const a = pts[0];
    const b = pts[pts.length - 1];
    return bearing(a[0], a[1], b[0], b[1]);
  }

  /** Rumbo al salir del vértice `v` por la arista CSR `e`, medido a BEARING_PROBE_M. */
  private exitBearing(e: number): number {
    const s = this.edgeSeg[e] >> 1;
    const reversed = (this.edgeSeg[e] & 1) === 1;
    const f = Math.min(1, BEARING_PROBE_M / (this.segLength[s] || 1));
    const pts = this.slice(s, reversed ? 1 : 0, reversed ? 1 - f : f);
    const a = pts[0];
    const b = pts[pts.length - 1];
    return bearing(a[0], a[1], b[0], b[1]);
  }

  /** Salidas del vértice `v` sin contar los tramos `skip` (por donde se llega y por donde se sigue). */
  private otherExits(v: number, skip: number[]): JunctionExit[] {
    const { names, segName, segFlags } = this.graph;
    const out: JunctionExit[] = [];
    for (let e = this.first[v]; e < this.first[v + 1]; e++) {
      const s = this.edgeSeg[e] >> 1;
      if (skip.includes(s)) continue;
      out.push({ bearing: this.exitBearing(e), name: names[segName[s]], flags: segFlags[s] });
    }
    return out;
  }

  /** Calle más cercana a un punto, con su rumbo allí y su nombre (para saber a qué lado queda un portal). */
  nearestStreet(p: LatLng): { point: LatLng; bearing: number; name: string; distance: number } | null {
    const s = this.snap(p);
    if (!s) return null;
    return { point: s.point, bearing: this.bearingAt(s.seg, s.frac), name: this.graph.names[this.graph.segName[s.seg]], distance: s.distance };
  }

  /** Lleva un punto a la calle más cercana por la que se pueda circular. Devuelve null si no hay ninguna a ~4 km. */
  snap(p: LatLng): Snap | null {
    const q = ++this.query;
    const kx = M_PER_DEG_LNG_EQ * Math.cos((p.lat * Math.PI) / 180);
    const ky = M_PER_DEG_LAT;
    const cellM = Math.min(CELL * kx, CELL * ky);
    const [cx, cy] = this.cellOf(p.lat, p.lng);
    let best: Snap | null = null;

    const check = (s: number) => {
      if (this.segSeen[s] === q) return;
      this.segSeen[s] = q;
      // Posición y longitud medidas con la misma proyección local, para que la fracción sea exacta.
      const c = this.projectOnSegment(s, p, kx, ky);
      if (!best || c.distance < best.distance) best = c;
    };

    for (let r = 0; r <= MAX_RINGS; r++) {
      for (let y = cy - r; y <= cy + r; y++) {
        for (let x = cx - r; x <= cx + r; x++) {
          if (r > 0 && y !== cy - r && y !== cy + r && x !== cx - r && x !== cx + r) continue; // solo el borde del anillo
          const segs = this.cellSegments(x, y);
          if (segs) for (const s of segs) check(s);
        }
      }
      // Todo lo que quede fuera de este anillo está como mínimo a r celdas de distancia.
      const found = best as Snap | null;
      if (found && found.distance <= r * cellM) return found;
    }
    return best;
  }

  /** Vértices a los que se puede ir desde un punto, con su coste en décimas de segundo. */
  private exits(p: Snap): [number, number][] {
    const { segFrom, segTo, segFwd, segBwd } = this.graph;
    const s = p.seg;
    const out: [number, number][] = [];
    // Un punto justo en un extremo del tramo ya está en ese cruce, sea cual sea el sentido.
    if (p.frac >= 1) out.push([segTo[s], 0]);
    else if (segFwd[s] !== NO_ACCESS && p.dir !== -1) out.push([segTo[s], (1 - p.frac) * segFwd[s]]);
    if (p.frac <= 0) out.push([segFrom[s], 0]);
    else if (segBwd[s] !== NO_ACCESS && p.dir !== 1) out.push([segFrom[s], p.frac * segBwd[s]]);
    return out;
  }

  /** Vértices desde los que se llega a un punto, con el coste del último trozo. */
  private entries(p: Snap): { vertex: number; cost: number; via: "from" | "to" }[] {
    const { segFrom, segTo, segFwd, segBwd } = this.graph;
    const s = p.seg;
    const out: { vertex: number; cost: number; via: "from" | "to" }[] = [];
    if (p.frac <= 0) out.push({ vertex: segFrom[s], cost: 0, via: "from" });
    else if (segFwd[s] !== NO_ACCESS) out.push({ vertex: segFrom[s], cost: p.frac * segFwd[s], via: "from" });
    if (p.frac >= 1) out.push({ vertex: segTo[s], cost: 0, via: "to" });
    else if (segBwd[s] !== NO_ACCESS) out.push({ vertex: segTo[s], cost: (1 - p.frac) * segBwd[s], via: "to" });
    return out;
  }

  /** Dijkstra desde `src` hasta haber cerrado todos los vértices de `targets`. */
  private search(src: Snap, targets: Snap[]) {
    const run = ++this.run;
    const heap = this.heap;
    heap.clear();

    let remaining = 0;
    for (const t of targets) {
      for (const { vertex } of this.entries(t)) {
        if (this.isTarget[vertex] !== run) {
          this.isTarget[vertex] = run;
          remaining++;
        }
      }
    }

    const relax = (v: number, d: number, pred: number) => {
      if (this.reached[v] !== run || d < this.dist[v]) {
        this.reached[v] = run;
        this.dist[v] = d;
        this.predEdge[v] = pred;
        heap.push(d, v);
      }
    };
    for (const [v, cost] of this.exits(src)) relax(v, cost, -1);

    while (heap.size > 0 && remaining > 0) {
      const u = heap.pop();
      if (this.done[u] === run || heap.lastKey > this.dist[u]) continue;
      this.done[u] = run;
      if (this.isTarget[u] === run) remaining--;
      const du = this.dist[u];
      for (let e = this.first[u]; e < this.first[u + 1]; e++) relax(this.edgeTo[e], du + this.edgeTime[e], e);
    }
  }

  /** Coste (décimas de segundo) de llegar a `t` tras search(src); y por dónde se entra. */
  private arrival(src: Snap, t: Snap): { cost: number; via: "from" | "to" | "direct" } {
    const run = this.run;
    const { segFwd, segBwd } = this.graph;
    const s = t.seg;
    let cost = Infinity;
    let via: "from" | "to" | "direct" = "direct";
    for (const e of this.entries(t)) {
      if (this.done[e.vertex] === run && this.dist[e.vertex] + e.cost < cost) {
        cost = this.dist[e.vertex] + e.cost;
        via = e.via;
      }
    }
    if (src.seg === s) {
      if (segFwd[s] !== NO_ACCESS && src.dir !== -1 && t.frac >= src.frac && (t.frac - src.frac) * segFwd[s] <= cost) {
        cost = (t.frac - src.frac) * segFwd[s];
        via = "direct";
      }
      if (segBwd[s] !== NO_ACCESS && src.dir !== 1 && t.frac <= src.frac && (src.frac - t.frac) * segBwd[s] <= cost) {
        cost = (src.frac - t.frac) * segBwd[s];
        via = "direct";
      }
    }
    return { cost, via };
  }

  /** Matriz de tiempos en segundos (null = no se puede llegar). */
  matrix(snaps: Snap[]): (number | null)[][] {
    return snaps.map((src, i) => {
      this.search(src, snaps);
      return snaps.map((t, j) => {
        if (i === j) return 0;
        const { cost } = this.arrival(src, t);
        return Number.isFinite(cost) ? cost / 10 : null;
      });
    });
  }

  /** Recorrido por las calles de `a` a `b`, o null si no se puede llegar. */
  path(a: Snap, b: Snap): RoutePath | null {
    this.search(a, [b]);
    const { cost, via } = this.arrival(a, b);
    if (!Number.isFinite(cost)) return null;
    const { segFrom, segTo, segFwd, segBwd, names, segName, segFlags } = this.graph;
    const coords: [number, number][] = [];
    const pieces: RoutePiece[] = [];
    /** Tramo de cada trozo y vértice donde acaba (-1 = acaba en el destino, a mitad de tramo). */
    const pieceSeg: number[] = [];
    const pieceEnd: number[] = [];
    let meters = 0;
    const add = (s: number, f0: number, f1: number, endVertex: number) => {
      const piece = this.slice(s, f0, f1);
      const start = Math.max(0, coords.length - 1);
      for (const pt of coords.length ? piece.slice(1) : piece) coords.push(pt);
      const m = Math.abs(f1 - f0) * this.segLength[s];
      meters += m;
      if (m < 0.5) return; // trozo vacío (el punto está justo en el cruce)
      const ds = (f1 >= f0 ? segFwd : segBwd)[s];
      pieces.push({
        start,
        end: coords.length - 1,
        name: names[segName[s]],
        flags: segFlags[s],
        meters: m,
        seconds: (Math.abs(f1 - f0) * ds) / 10,
        others: [],
      });
      pieceSeg.push(s);
      pieceEnd.push(endVertex);
    };
    const finish = (): RoutePath => {
      for (let i = 0; i + 1 < pieces.length; i++) {
        if (pieceEnd[i] >= 0) pieces[i].others = this.otherExits(pieceEnd[i], [pieceSeg[i], pieceSeg[i + 1]]);
      }
      return { seconds: cost / 10, meters, coords, pieces };
    };

    if (via === "direct") {
      add(a.seg, a.frac, b.frac, -1);
      return finish();
    }

    // Tramos completos recorridos, de atrás hacia delante.
    const chain: number[] = [];
    let v = via === "from" ? segFrom[b.seg] : segTo[b.seg];
    while (this.predEdge[v] !== -1) {
      const e = this.predEdge[v];
      chain.push(this.edgeSeg[e]);
      const s = this.edgeSeg[e] >> 1;
      v = this.edgeSeg[e] & 1 ? segTo[s] : segFrom[s];
    }
    chain.reverse();

    // Salida desde el punto de origen hasta el primer vértice (el grafo no tiene bucles: from ≠ to).
    add(a.seg, a.frac, v === segTo[a.seg] ? 1 : 0, v);
    for (const es of chain) {
      const s = es >> 1;
      add(s, es & 1 ? 1 : 0, es & 1 ? 0 : 1, es & 1 ? segFrom[s] : segTo[s]);
    }
    add(b.seg, via === "from" ? 0 : 1, b.frac, -1);
    return finish();
  }

  /** Puntos [lat, lng] del tramo entre dos fracciones de su longitud (f0 > f1 = sentido contrario). */
  slice(s: number, f0: number, f1: number): [number, number][] {
    const pts = this.polyline(s);
    const n = pts.length / 2;
    const cum = new Float64Array(n);
    for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + metersBetween(pts[2 * i - 2], pts[2 * i - 1], pts[2 * i], pts[2 * i + 1]);
    const total = cum[n - 1] || 1;
    const at = (f: number): [number, number] => {
      const d = f * total;
      let i = 1;
      while (i < n - 1 && cum[i] < d) i++;
      const span = cum[i] - cum[i - 1];
      const t = span > 0 ? Math.max(0, Math.min(1, (d - cum[i - 1]) / span)) : 0;
      return [pts[2 * i - 2] + t * (pts[2 * i] - pts[2 * i - 2]), pts[2 * i - 1] + t * (pts[2 * i + 1] - pts[2 * i - 1])];
    };
    const lo = Math.min(f0, f1);
    const hi = Math.max(f0, f1);
    const out: [number, number][] = [at(lo)];
    for (let i = 1; i < n - 1; i++) if (cum[i] / total > lo && cum[i] / total < hi) out.push([pts[2 * i], pts[2 * i + 1]]);
    out.push(at(hi));
    return f0 <= f1 ? out : out.reverse();
  }
}

function cellKey(x: number, y: number): number {
  return y * 1_000_000 + x;
}

/** Rumbo de a hacia b en grados (0 = norte, 90 = este). */
export function bearing(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = Math.PI / 180;
  const y = Math.sin((lng2 - lng1) * toRad) * Math.cos(lat2 * toRad);
  const x = Math.cos(lat1 * toRad) * Math.sin(lat2 * toRad) - Math.sin(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.cos((lng2 - lng1) * toRad);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Diferencia b − a entre rumbos, en (−180, 180]: positivo = a la derecha. */
export function angleDiff(a: number, b: number): number {
  let d = (b - a) % 360;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
}

/** Distancia en metros entre dos puntos en grados. */
export function metersBetween(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLng = (lng2 - lng1) * toRad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(a)));
}
