import { describe, expect, it } from "vitest";
import { decodeGraph, NO_ACCESS } from "./format";
import { makeGraph, type Seg } from "./test-graph";
import { metersBetween, RoadRouter } from "./router";

const X = NO_ACCESS;

// Una calle recta A–B–C (de oeste a este) y un rodeo C–D–A por el norte.
//   D ─────────── C
//   │             ↑ (B→C solo hacia el este)
//   A ─── B ──────┘
const A: [number, number] = [37.4, -6.0];
const B: [number, number] = [37.4, -5.999];
const C: [number, number] = [37.4, -5.998];
const D: [number, number] = [37.401, -6.0];
const line = () =>
  new RoadRouter(
    makeGraph(
      [A, B, C, D],
      [
        [0, 1, 100, 100], // A–B doble sentido, 10 s
        [1, 2, 100, X], // B→C solo hacia C, 10 s
        [2, 3, 300, 300, [[37.401, -5.998]]], // C–D, 30 s, con una esquina
        [3, 0, 100, 100], // D–A, 10 s
      ],
    ),
  );
const pt = ([lat, lng]: [number, number], dLat = 0, dLng = 0) => ({ lat: lat + dLat, lng: lng + dLng });

describe("formato del grafo", () => {
  it("codifica y decodifica sin perder nada", () => {
    const g = makeGraph(
      [A, B, C, D],
      [
        [0, 1, 100, 100],
        [2, 1, 5, X, [[37.4001, -5.9985]]],
        [3, 0, 65534, 7, [[37.4004, -6.0001], [37.4008, -6.0002]]],
      ],
    );
    expect(Array.from(g.segFrom)).toEqual([0, 2, 3]);
    expect(Array.from(g.segTo)).toEqual([1, 1, 0]);
    expect(Array.from(g.segFwd)).toEqual([100, 5, 65534]);
    expect(Array.from(g.segBwd)).toEqual([100, X, 7]);
    expect(Array.from(g.geomStart)).toEqual([0, 0, 1, 3]);
    expect(Array.from(g.geomCoords)).toEqual([37400100, -5998500, 37400400, -6000100, 37400800, -6000200]);
    expect(g.bbox).toEqual([-6.1, 37.3, -5.9, 37.5]);
  });

  it("rechaza archivos que no son un grafo", () => {
    expect(() => decodeGraph(new Uint8Array(64))).toThrow(/no es un grafo/);
  });
});

describe("motor de rutas", () => {
  it("lleva un punto a la calle más cercana", () => {
    const r = line();
    // 20 m al sur del punto medio de A–B
    const snap = r.snap(pt(A, -0.00018, 0.0005))!;
    expect(snap.seg).toBe(0);
    expect(snap.frac).toBeCloseTo(0.5, 2);
    expect(snap.distance).toBeGreaterThan(18);
    expect(snap.distance).toBeLessThan(22);
  });

  it("no encuentra calle si el punto está muy lejos", () => {
    expect(line().snap({ lat: 37.6, lng: -5.5 })).toBeNull();
  });

  it("respeta las direcciones prohibidas", () => {
    const r = line();
    const [a, b, c] = [A, B, C].map((p) => r.snap(pt(p))!);
    const m = r.matrix([a, b, c]);
    expect(m[1][2]).toBeCloseTo(10); // B→C directo
    // C→B: B→C es dirección prohibida al revés; hay que rodear C→D→A→B = 30 + 10 + 10
    expect(m[2][1]).toBeCloseTo(50);
    expect(m[2][0]).toBeCloseTo(40);
  });

  it("calcula el tiempo proporcional dentro de un mismo tramo", () => {
    const r = line();
    const p = r.snap(pt(A, 0, 0.0002))!;
    const q = r.snap(pt(A, 0, 0.0007))!;
    const m = r.matrix([p, q]);
    expect(m[0][1]).toBeCloseTo(5, 1);
    expect(m[1][0]).toBeCloseTo(5, 1);
  });

  it("en un tramo de sentido único, ir hacia atrás obliga a dar la vuelta", () => {
    const r = line();
    const p = r.snap(pt(B, 0, 0.0007))!; // en B→C, cerca de C
    const q = r.snap(pt(B, 0, 0.0002))!; // en B→C, cerca de B
    expect(p.seg).toBe(1);
    const m = r.matrix([p, q]);
    expect(m[1][0]).toBeCloseTo(5, 1); // hacia delante, directo
    // hacia atrás: hasta C (3 s) + rodeo hasta B (50 s) + de B al punto (2 s)
    expect(m[0][1]).toBeCloseTo(55, 0);
  });

  it("dibuja el recorrido por las calles", () => {
    const r = line();
    const from = r.snap(pt(C))!;
    const to = r.snap(pt(A, 0, 0.0005))!;
    const path = r.path(from, to)!;
    expect(path.seconds).toBeCloseTo(45, 0); // C→D (30) + D→A (10) + medio A–B (5)
    const [first, last] = [path.coords[0], path.coords[path.coords.length - 1]];
    expect(metersBetween(first[0], first[1], C[0], C[1])).toBeLessThan(1);
    expect(metersBetween(last[0], last[1], A[0], A[1] + 0.0005)).toBeLessThan(1);
    // Pasa por la esquina del rodeo.
    expect(path.coords.some(([lat, lng]) => Math.abs(lat - 37.401) < 1e-6 && Math.abs(lng + 5.998) < 1e-6)).toBe(true);
    let len = 0;
    for (let i = 1; i < path.coords.length; i++) len += metersBetween(...path.coords[i - 1], ...path.coords[i]);
    expect(path.meters).toBeCloseTo(len, 0);
  });

  it("coincide con Floyd-Warshall en cuadrículas aleatorias con calles de un sentido", () => {
    let seed = 42;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let trial = 0; trial < 20; trial++) {
      const n = 5;
      const vertices: [number, number][] = [];
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) vertices.push([37.4 + y * 0.001, -6.0 + x * 0.001]);
      const segs: Seg[] = [];
      const add = (u: number, v: number) => {
        const t = 20 + Math.floor(rnd() * 200);
        const kind = rnd();
        segs.push(kind < 0.2 ? [u, v, t, X] : kind < 0.4 ? [u, v, X, t] : [u, v, t, t + Math.floor(rnd() * 50)]);
      };
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          if (x + 1 < n) add(y * n + x, y * n + x + 1);
          if (y + 1 < n) add(y * n + x, (y + 1) * n + x);
        }

      const V = vertices.length;
      const dist = Array.from({ length: V }, (_, i) => Array.from({ length: V }, (__, j) => (i === j ? 0 : Infinity)));
      for (const [u, v, f, b] of segs) {
        if (f !== X) dist[u][v] = Math.min(dist[u][v], f);
        if (b !== X) dist[v][u] = Math.min(dist[v][u], b);
      }
      for (let k = 0; k < V; k++) for (let i = 0; i < V; i++) for (let j = 0; j < V; j++) dist[i][j] = Math.min(dist[i][j], dist[i][k] + dist[k][j]);

      const r = new RoadRouter(makeGraph(vertices, segs));
      const snaps = vertices.map(([lat, lng]) => r.snap({ lat, lng })!);
      const m = r.matrix(snaps);
      for (let i = 0; i < V; i++)
        for (let j = 0; j < V; j++) {
          const expected = Number.isFinite(dist[i][j]) ? dist[i][j] / 10 : null;
          if (expected === null) expect(m[i][j]).toBeNull();
          else expect(m[i][j]).toBeCloseTo(expected, 6);
        }
    }
  });
});
