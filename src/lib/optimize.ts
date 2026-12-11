import type { Matrix } from "./types";

/**
 * Optimizador de orden de paradas (problema del viajante con grupos ordenados).
 *
 * Los nodos son índices de la matriz. `start` es el punto de salida. Las paradas
 * se reparten en grupos que se visitan en orden (p. ej. [primeras, libres, últimas]);
 * dentro de cada grupo el orden se optimiza.
 *
 * - Si ningún grupo pasa de EXACT_GROUP_LIMIT paradas, se calcula el óptimo exacto
 *   con programación dinámica (Held-Karp), encadenando los grupos.
 * - Si no, búsqueda local iterada: vecino más cercano, mejoras 2-opt y Or-opt dentro
 *   de cada grupo, y "sacudidas" (double-bridge) para salir de óptimos locales.
 *
 * La matriz puede ser asimétrica (ir de A a B no cuesta lo mismo que de B a A),
 * por eso cada movimiento se evalúa recalculando el coste completo.
 */
export type OptimizeInput = {
  matrix: Matrix;
  start: number;
  /** Nodo al que hay que volver al final, o undefined para terminar en la última parada. */
  tail?: number;
  groups: number[][];
};

export type OptimizeOptions = {
  /** Tamaño máximo de grupo para el cálculo exacto. 0 fuerza el heurístico (para tests). */
  exactLimit?: number;
  /** Sacudidas de la búsqueda local iterada. */
  iterations?: number;
  seed?: number;
};

export const EXACT_GROUP_LIMIT = 12;
const DEFAULT_ITERATIONS = 60;
const EPSILON = 1e-6;
const MAX_PASSES = 200;

export function routeCost(matrix: Matrix, start: number, order: number[], tail?: number): number {
  let cost = 0;
  let prev = start;
  for (const node of order) {
    cost += matrix[prev][node];
    prev = node;
  }
  if (tail !== undefined && order.length > 0) cost += matrix[prev][tail];
  return cost;
}

export function optimizeOrder(input: OptimizeInput, options: OptimizeOptions = {}): number[] {
  validate(input);
  const exactLimit = options.exactLimit ?? EXACT_GROUP_LIMIT;
  if (input.groups.every((g) => g.length <= exactLimit)) return exactOrder(input);
  return heuristicOrder(input, options);
}

// ---------------------------------------------------------------- exacto

type State = { cost: number; path: number[] };

function exactOrder({ matrix, start, tail, groups }: OptimizeInput): number[] {
  // Para cada posible última parada visitada: mejor coste y ruta hasta ella.
  let states = new Map<number, State>([[start, { cost: 0, path: [] }]]);

  for (const g of groups) {
    const m = g.length;
    if (m === 0) continue;
    const full = (1 << m) - 1;
    const dp = new Float64Array((full + 1) * m).fill(Infinity);
    const parent = new Int32Array((full + 1) * m).fill(-1);
    const entryFrom: number[] = []; // estado anterior desde el que se entra al grupo por g[j]

    for (let j = 0; j < m; j++) {
      let best = Infinity;
      let from = -1;
      for (const [last, s] of states) {
        const c = s.cost + matrix[last][g[j]];
        if (c < best) {
          best = c;
          from = last;
        }
      }
      dp[(1 << j) * m + j] = best;
      entryFrom[j] = from;
    }

    for (let mask = 1; mask <= full; mask++) {
      for (let j = 0; j < m; j++) {
        if (!(mask & (1 << j))) continue;
        const cur = dp[mask * m + j];
        if (cur === Infinity) continue;
        for (let k = 0; k < m; k++) {
          if (mask & (1 << k)) continue;
          const next = mask | (1 << k);
          const c = cur + matrix[g[j]][g[k]];
          if (c < dp[next * m + k]) {
            dp[next * m + k] = c;
            parent[next * m + k] = j;
          }
        }
      }
    }

    const nextStates = new Map<number, State>();
    for (let j = 0; j < m; j++) {
      const seq: number[] = [];
      let mask = full;
      let cur = j;
      let first = j;
      while (cur !== -1) {
        seq.push(g[cur]);
        first = cur;
        const p = parent[mask * m + cur];
        mask &= ~(1 << cur);
        cur = p;
      }
      seq.reverse();
      const prev = states.get(entryFrom[first]);
      if (!prev) throw new Error("Error interno del optimizador exacto.");
      nextStates.set(g[j], { cost: dp[full * m + j], path: [...prev.path, ...seq] });
    }
    states = nextStates;
  }

  let best: State | undefined;
  let bestCost = Infinity;
  for (const [last, s] of states) {
    const c = s.cost + (tail !== undefined && s.path.length > 0 ? matrix[last][tail] : 0);
    if (c < bestCost) {
      bestCost = c;
      best = s;
    }
  }
  return best?.path ?? [];
}

// ---------------------------------------------------------------- heurístico

export function nearestNeighbor(input: OptimizeInput): number[] {
  const { matrix, start, groups } = input;
  const order: number[] = [];
  let current = start;
  for (const group of groups) {
    const remaining = [...group];
    while (remaining.length > 0) {
      let bestIdx = 0;
      for (let i = 1; i < remaining.length; i++) {
        const cand = matrix[current][remaining[i]];
        const best = matrix[current][remaining[bestIdx]];
        // Desempate por índice para que el resultado sea siempre el mismo.
        if (cand < best || (cand === best && remaining[i] < remaining[bestIdx])) bestIdx = i;
      }
      current = remaining[bestIdx];
      order.push(current);
      remaining.splice(bestIdx, 1);
    }
  }
  return order;
}

function heuristicOrder(input: OptimizeInput, options: OptimizeOptions): number[] {
  const { matrix, start, tail, groups } = input;
  const cost = (o: number[]) => routeCost(matrix, start, o, tail);

  // Límites [desde, hasta) de cada grupo dentro del orden.
  const segments: Array<[number, number]> = [];
  let offset = 0;
  for (const g of groups) {
    segments.push([offset, offset + g.length]);
    offset += g.length;
  }

  const localSearch = (initial: number[]): number[] => {
    let order = initial;
    let current = cost(order);
    const accept = (candidate: number[]) => {
      const c = cost(candidate);
      if (c < current - EPSILON) {
        order = candidate;
        current = c;
        return true;
      }
      return false;
    };
    for (let pass = 0; pass < MAX_PASSES; pass++) {
      let improved = false;
      for (const [a, b] of segments) {
        if (b - a < 2) continue;
        // 2-opt: invertir un tramo del grupo.
        for (let i = a; i < b - 1; i++) {
          for (let k = i + 1; k < b; k++) {
            if (accept([...order.slice(0, i), ...order.slice(i, k + 1).reverse(), ...order.slice(k + 1)])) improved = true;
          }
        }
        // Or-opt: mover un bloque de 1 a 3 paradas a otro sitio del mismo grupo.
        for (let len = 1; len <= 3; len++) {
          for (let i = a; i + len <= b; i++) {
            const block = order.slice(i, i + len);
            const rest = [...order.slice(0, i), ...order.slice(i + len)];
            for (let j = a; j <= b - len; j++) {
              if (j !== i && accept([...rest.slice(0, j), ...block, ...rest.slice(j)])) improved = true;
            }
          }
        }
      }
      if (!improved) break;
    }
    return order;
  };

  const rand = seededRandom(options.seed ?? 1);
  const iterations = options.iterations ?? DEFAULT_ITERATIONS;

  let current = localSearch(nearestNeighbor(input));
  let currentCost = cost(current);
  let best = current;
  let bestCost = currentCost;

  for (let it = 0; it < iterations; it++) {
    const kicked = perturb(current, segments, rand);
    if (!kicked) break;
    const candidate = localSearch(kicked);
    const c = cost(candidate);
    if (c <= currentCost + EPSILON) {
      current = candidate;
      currentCost = c;
    }
    if (c < bestCost - EPSILON) {
      best = candidate;
      bestCost = c;
    }
  }
  return best;
}

/** Sacudida "double-bridge" dentro de un grupo: A B C D -> A C B D. */
function perturb(order: number[], segments: Array<[number, number]>, rand: () => number): number[] | null {
  const usable = segments.filter(([a, b]) => b - a >= 4);
  if (usable.length === 0) return null;
  const [a, b] = usable[Math.floor(rand() * usable.length)];
  const len = b - a;
  const cuts = new Set<number>();
  while (cuts.size < 3) cuts.add(1 + Math.floor(rand() * (len - 1)));
  const [p1, p2, p3] = [...cuts].sort((x, y) => x - y).map((c) => a + c);
  return [
    ...order.slice(0, a),
    ...order.slice(a, p1),
    ...order.slice(p2, p3),
    ...order.slice(p1, p2),
    ...order.slice(p3, b),
    ...order.slice(b),
  ];
}

function seededRandom(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function validate({ matrix, start, tail, groups }: OptimizeInput): void {
  const n = matrix.length;
  if (matrix.some((row) => row.length !== n)) throw new Error("La matriz debe ser cuadrada.");
  const inRange = (i: number) => Number.isInteger(i) && i >= 0 && i < n;
  if (!inRange(start)) throw new Error("Índice de salida fuera de la matriz.");
  if (tail !== undefined && !inRange(tail)) throw new Error("Índice final fuera de la matriz.");
  const seen = new Set<number>();
  for (const g of groups) {
    for (const node of g) {
      if (!inRange(node)) throw new Error(`Parada ${node} fuera de la matriz.`);
      if (node === start) throw new Error("El punto de salida no puede ser una parada.");
      if (seen.has(node)) throw new Error(`Parada ${node} repetida.`);
      seen.add(node);
    }
  }
}
