import { optimizeOrder } from "./optimize";
import type { EndMode, Matrix, Stop } from "./types";

/** Identificador del punto de salida dentro de una matriz cacheada. */
export const START_ID = "__start__";

/** Matriz cacheada: ids[i] es el punto de la fila/columna i (ids[0] = salida). */
export type CachedMatrix = { ids: string[]; seconds: Matrix; source: "demo" | "local" };

export const pendingStops = (stops: Stop[]) => stops.filter((s) => !s.done);

/**
 * Reordena las paradas pendientes con el optimizador. Las hechas quedan delante,
 * en su orden, porque ya no se van a visitar.
 */
export function optimizeStops(stops: Stop[], cached: CachedMatrix, endMode: EndMode): Stop[] {
  const pending = pendingStops(stops);
  const index = new Map(cached.ids.map((id, i) => [id, i]));
  const startIdx = index.get(START_ID);
  if (startIdx === undefined) throw new Error("La matriz no incluye el punto de salida.");
  const idx = (s: Stop) => {
    const i = index.get(s.id);
    if (i === undefined) throw new Error(`La matriz no incluye la parada "${s.label}".`);
    return i;
  };
  const groups = (["first", "auto", "last"] as const).map((pos) => pending.filter((s) => s.position === pos).map(idx));
  const order = optimizeOrder({
    matrix: cached.seconds,
    start: startIdx,
    tail: endMode === "return" ? startIdx : undefined,
    groups,
  });
  const byIndex = new Map(pending.map((s) => [idx(s), s]));
  const optimized = order.map((i) => byIndex.get(i)!);
  return [...stops.filter((s) => s.done), ...optimized];
}

/**
 * Segundos de conducción hasta cada parada pendiente, en el orden actual,
 * desde la salida. null si la matriz no conoce el tramo (p. ej. parada nueva).
 */
export function pendingLegSeconds(stops: Stop[], cached: CachedMatrix | null): Array<number | null> {
  const pending = pendingStops(stops);
  if (!cached) return pending.map(() => null);
  const index = new Map(cached.ids.map((id, i) => [id, i]));
  let prev = index.get(START_ID);
  return pending.map((s) => {
    const cur = index.get(s.id);
    const leg = prev !== undefined && cur !== undefined ? cached.seconds[prev][cur] : null;
    prev = cur;
    return leg;
  });
}

/** Segundos de vuelta a la salida desde la última parada pendiente, si aplica. */
export function returnLegSeconds(stops: Stop[], cached: CachedMatrix | null, endMode: EndMode): number | null {
  const pending = pendingStops(stops);
  if (endMode !== "return" || !cached || pending.length === 0) return null;
  const index = new Map(cached.ids.map((id, i) => [id, i]));
  const last = index.get(pending[pending.length - 1].id);
  const start = index.get(START_ID);
  return last !== undefined && start !== undefined ? cached.seconds[last][start] : null;
}

/** ¿La matriz cubre la salida y todas las paradas pendientes? */
export function matrixCovers(stops: Stop[], cached: CachedMatrix | null): boolean {
  if (!cached) return false;
  const ids = new Set(cached.ids);
  return ids.has(START_ID) && pendingStops(stops).every((s) => ids.has(s.id));
}

/** Mueve la parada `id` a la posición `toIndex` de la lista. */
export function moveStop(stops: Stop[], id: string, toIndex: number): Stop[] {
  const from = stops.findIndex((s) => s.id === id);
  if (from === -1) return stops;
  const next = [...stops];
  const [item] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(toIndex, next.length)), 0, item);
  return next;
}

export function formatDuration(seconds: number): string {
  const totalMin = Math.round(seconds / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}

export function formatTime(d: Date): string {
  return d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
}
