import { describe, expect, it } from "vitest";
import { nearestNeighbor, optimizeOrder, routeCost } from "./optimize";
import type { Matrix } from "./types";

// Generador pseudoaleatorio con semilla, para que los tests den siempre lo mismo.
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Matriz asimétrica a partir de puntos: distancia euclídea con un recargo según el sentido. */
function randomMatrix(n: number, rand: () => number, asymmetric = true): Matrix {
  const pts = Array.from({ length: n }, () => [rand() * 1000, rand() * 1000]);
  return pts.map(([x1, y1], i) =>
    pts.map(([x2, y2], j) => {
      if (i === j) return 0;
      const d = Math.hypot(x1 - x2, y1 - y2);
      return asymmetric ? d * (1 + 0.3 * rand()) : d;
    }),
  );
}

function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((x, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((p) => [x, ...p]));
}

function bruteForce(matrix: Matrix, start: number, groups: number[][], tail?: number): number {
  // Óptimo exacto respetando el orden de los grupos.
  const perGroup = groups.map((g) => permutations(g));
  let best = Infinity;
  const rec = (gi: number, acc: number[]) => {
    if (gi === perGroup.length) {
      best = Math.min(best, routeCost(matrix, start, acc, tail));
      return;
    }
    for (const p of perGroup[gi]) rec(gi + 1, [...acc, ...p]);
  };
  rec(0, []);
  return best;
}

const range = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => a + i);

describe("optimizeOrder", () => {
  it("ordena puntos en línea recta de cerca a lejos", () => {
    const xs = [0, 5, 1, 4, 2, 3];
    const matrix = xs.map((a) => xs.map((b) => Math.abs(a - b)));
    const order = optimizeOrder({ matrix, start: 0, groups: [[1, 2, 3, 4, 5]] });
    expect(order.map((i) => xs[i])).toEqual([1, 2, 3, 4, 5]);
  });

  it.each([
    ["exacto", {}],
    ["heurístico", { exactLimit: 0 }],
  ])("respeta las paradas forzadas al principio y al final (%s)", (_name, options) => {
    const rand = rng(7);
    const matrix = randomMatrix(21, rand);
    const groups = [[3, 8], [1, 2, 5, 6, 9, 10, 11, 12, 13, 14, 15, 16], [4, 7, 17, 18, 19, 20]];
    const order = optimizeOrder({ matrix, start: 0, groups }, options);
    expect(new Set(order.slice(0, 2))).toEqual(new Set(groups[0]));
    expect(new Set(order.slice(2, 14))).toEqual(new Set(groups[1]));
    expect(new Set(order.slice(14))).toEqual(new Set(groups[2]));
  });

  it("visita cada parada exactamente una vez", () => {
    const rand = rng(11);
    const matrix = randomMatrix(51, rand);
    const order = optimizeOrder({ matrix, start: 0, groups: [range(1, 51)] });
    expect([...order].sort((a, b) => a - b)).toEqual(range(1, 51));
  });

  it("nunca empeora la solución inicial del vecino más cercano", () => {
    const rand = rng(42);
    for (let t = 0; t < 30; t++) {
      const matrix = randomMatrix(30, rand);
      const input = { matrix, start: 0, groups: [range(1, 30)] };
      const base = routeCost(matrix, 0, nearestNeighbor(input));
      expect(routeCost(matrix, 0, optimizeOrder(input, { exactLimit: 0 }))).toBeLessThanOrEqual(base + 1e-6);
    }
  }, 30_000); // 30 rutas de 30 paradas: ~5 s, más si el equipo está ocupado

  it("el cálculo exacto coincide siempre con la fuerza bruta (con y sin grupos)", () => {
    const rand = rng(2026);
    const trials = 300;
    for (let t = 0; t < trials; t++) {
      const stops = 3 + (t % 5); // de 3 a 7 paradas
      const matrix = randomMatrix(stops + 1, rand);
      const all = range(1, stops + 1);
      // Un tercio con paradas forzadas: la primera al principio y la última al final.
      const groups = t % 3 === 0 ? [[all[0]], all.slice(1, -1), [all[all.length - 1]]] : [all];
      const tail = t % 2 === 0 ? 0 : undefined; // mitad con vuelta al inicio
      const got = routeCost(matrix, 0, optimizeOrder({ matrix, start: 0, groups, tail }), tail);
      expect(got).toBeCloseTo(bruteForce(matrix, 0, groups, tail), 6);
    }
  });

  it("el heurístico (rutas grandes) queda muy cerca del óptimo exacto", () => {
    const rand = rng(99);
    const trials = 120;
    let exact = 0;
    let sumGap = 0;
    let worstGap = 0;
    for (let t = 0; t < trials; t++) {
      const stops = 8 + (t % 5); // de 8 a 12 paradas
      const matrix = randomMatrix(stops + 1, rand);
      const groups = [range(1, stops + 1)];
      const tail = t % 2 === 0 ? 0 : undefined;
      const heuristic = routeCost(matrix, 0, optimizeOrder({ matrix, start: 0, groups, tail }, { exactLimit: 0 }), tail);
      const optimum = routeCost(matrix, 0, optimizeOrder({ matrix, start: 0, groups, tail }), tail);
      const gap = heuristic / optimum - 1;
      expect(gap).toBeGreaterThanOrEqual(-1e-9); // el exacto nunca puede ser peor
      if (gap < 1e-9) exact++;
      sumGap += gap;
      worstGap = Math.max(worstGap, gap);
    }
    console.info(
      `Heurístico: óptimo en ${exact}/${trials}; desviación media ${((sumGap / trials) * 100).toFixed(3)}%, peor ${(worstGap * 100).toFixed(2)}%`,
    );
    expect(sumGap / trials).toBeLessThan(0.01);
    expect(worstGap).toBeLessThan(0.05);
  });

  it("acepta rutas vacías y de una sola parada", () => {
    const matrix = [[0, 5], [5, 0]];
    expect(optimizeOrder({ matrix, start: 0, groups: [[]] })).toEqual([]);
    expect(optimizeOrder({ matrix, start: 0, groups: [[1]] })).toEqual([1]);
  });

  it("rechaza datos incoherentes", () => {
    const matrix = [[0, 1, 1], [1, 0, 1], [1, 1, 0]];
    expect(() => optimizeOrder({ matrix, start: 0, groups: [[1, 1]] })).toThrow(/repetida/);
    expect(() => optimizeOrder({ matrix, start: 0, groups: [[0, 1]] })).toThrow(/salida/);
    expect(() => optimizeOrder({ matrix, start: 0, groups: [[5]] })).toThrow(/fuera/);
    expect(() => optimizeOrder({ matrix: [[0, 1]], start: 0, groups: [] })).toThrow(/cuadrada/);
  });

  it("es rápido con 50 paradas", () => {
    const matrix = randomMatrix(51, rng(5));
    const t0 = performance.now();
    optimizeOrder({ matrix, start: 0, groups: [range(1, 51)], tail: 0 });
    const ms = performance.now() - t0;
    console.info(`50 paradas optimizadas en ${ms.toFixed(0)} ms`);
    expect(ms).toBeLessThan(2000);
  });
});
