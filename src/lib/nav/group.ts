/**
 * Entregas en la misma calle: se agrupan en una sola parada (se aparca una vez) y se dice
 * en qué lado está cada portal ("pares a tu derecha: 12, 18 y 24").
 */

import { angleDiff, metersBetween } from "../graph/router.ts";
import type { LatLng, Stop } from "../types";

/** Paradas seguidas de la misma calle a más de esto de la primera ya no se agrupan (se mueve el coche). */
export const GROUP_RADIUS_M = 300;

export type Side = "left" | "right";

export interface StopGroup {
  /** Calle común ("" si es una parada suelta sin calle reconocible). */
  street: string;
  stops: Stop[];
}

/** Calle más cercana a un punto, tal como la da el motor de rutas. */
export interface NearStreet {
  point: LatLng;
  /** Rumbo del tramo de calle en ese punto (grados). */
  bearing: number;
  name: string;
  /** Metros del punto a la calle. */
  distance: number;
}

export interface GroupItem {
  stop: Stop;
  number: number | null;
  side: Side | null;
  /** Metros hacia delante (negativo: detrás) desde donde se aparca, en el sentido de la marcha. */
  ahead: number;
}

/** "Calle Feria 45B, Sevilla" → 45. */
export function houseNumber(label: string): number | null {
  const head = label.split(",")[0];
  const m = /\s(\d{1,4})\s*[A-Za-z]?$/.exec(head.trim());
  return m ? Number(m[1]) : null;
}

/** "Calle Feria 45, Sevilla" → "Calle Feria". */
export function streetName(label: string): string {
  const head = label.split(",")[0].trim();
  return head.replace(/\s+(\d{1,4}\s*[A-Za-z]?|s\/n)$/i, "").trim();
}

/** Clave de calle: la del Catastro si la hay (cat:<calle>:<número>), o el nombre normalizado + municipio. */
export function streetKey(stop: Pick<Stop, "label" | "placeId">): string | null {
  const cat = stop.placeId && /^cat:(\d+)(?::|$)/.exec(stop.placeId);
  if (cat) return `cat:${cat[1]}`;
  if (houseNumber(stop.label) === null) return null; // un lugar sin número no comparte "calle"
  const muni = stop.label.split(",").slice(1).join(",").trim().toLowerCase();
  return `txt:${streetName(stop.label).toLowerCase()}|${muni}`;
}

/** Agrupa las paradas pendientes seguidas que están en la misma calle y cerca. */
export function groupStops(pending: Stop[]): StopGroup[] {
  const groups: StopGroup[] = [];
  let key: string | null = null;
  for (const stop of pending) {
    const k = streetKey(stop);
    const last = groups[groups.length - 1];
    if (
      last &&
      k !== null &&
      k === key &&
      metersBetween(last.stops[0].location.lat, last.stops[0].location.lng, stop.location.lat, stop.location.lng) <= GROUP_RADIUS_M
    ) {
      last.stops.push(stop);
    } else {
      groups.push({ street: k ? streetName(stop.label) : "", stops: [stop] });
    }
    key = k;
  }
  return groups;
}

/**
 * Lado de la calle en que queda un punto para quien circula con rumbo `heading`.
 * null si está prácticamente sobre la calle (no se puede saber).
 */
export function sideOf(street: NearStreet, p: LatLng, heading: number): Side | null {
  const kx = 111_320 * Math.cos((p.lat * Math.PI) / 180);
  const vx = (p.lng - street.point.lng) * kx;
  const vy = (p.lat - street.point.lat) * 110_574;
  if (Math.hypot(vx, vy) < 2) return null;
  const rad = (street.bearing * Math.PI) / 180;
  const cross = Math.sin(rad) * vy - Math.cos(rad) * vx; // > 0: a la izquierda del sentido del tramo
  let side: Side = cross > 0 ? "left" : "right";
  if (Math.abs(angleDiff(street.bearing, heading)) > 90) side = side === "left" ? "right" : "left";
  return side;
}

/**
 * Lado y posición de cada entrega del grupo. En España los pares van a un lado y los impares al
 * otro: se decide el lado de cada paridad por mayoría, así un portal mal ubicado no despista.
 */
export function placeItems(stops: Stop[], streets: (NearStreet | null)[], from: LatLng, heading: number): GroupItem[] {
  const items: GroupItem[] = stops.map((stop, i) => {
    const st = streets[i];
    const kx = 111_320 * Math.cos((from.lat * Math.PI) / 180);
    const dx = (stop.location.lng - from.lng) * kx;
    const dy = (stop.location.lat - from.lat) * 110_574;
    const rad = (heading * Math.PI) / 180;
    return {
      stop,
      number: houseNumber(stop.label),
      side: st && st.distance < 80 ? sideOf(st, stop.location, heading) : null,
      ahead: dx * Math.sin(rad) + dy * Math.cos(rad),
    };
  });
  for (const parity of [0, 1]) {
    const same = items.filter((it) => it.number !== null && it.number % 2 === parity);
    const left = same.filter((it) => it.side === "left").length;
    const right = same.filter((it) => it.side === "right").length;
    if (left === right) continue;
    const side: Side = left > right ? "left" : "right";
    for (const it of same) it.side = side;
  }
  return items.sort((a, b) => a.ahead - b.ahead);
}

const joinList = (xs: (string | number)[]) =>
  xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`;

/** Lo que se dice al llegar a una calle con varias entregas. */
export function groupSummary(street: string, items: GroupItem[]): string {
  const n = items.length;
  const where = street ? ` en ${street}` : " aquí";
  const parts = [`Tienes ${n} entregas${where}`];
  const bySide = (side: Side) => items.filter((it) => it.side === side && it.number !== null).map((it) => it.number!);
  for (const side of ["right", "left"] as const) {
    const nums = bySide(side);
    if (nums.length === 0) continue;
    const parity = nums.every((x) => x % 2 === 0) ? "Pares" : nums.every((x) => x % 2 === 1) ? "Impares" : "Números";
    parts.push(`${parity} a tu ${side === "right" ? "derecha" : "izquierda"}: ${joinList(nums)}`);
  }
  return parts.join(". ") + ".";
}

/**
 * Copia de la matriz de tiempos para el optimizador en la que ir entre entregas de la misma calle
 * cuesta lo que andar: así las pone seguidas y se aparca una sola vez.
 */
export function biasSameStreet<T extends { ids: string[]; seconds: number[][] }>(cached: T, stops: Stop[]): T {
  const byId = new Map(stops.map((s) => [s.id, s]));
  const keys = cached.ids.map((id) => {
    const s = byId.get(id);
    return s ? streetKey(s) : null;
  });
  const seconds = cached.seconds.map((row) => row.slice());
  for (let i = 0; i < keys.length; i++) {
    if (!keys[i]) continue;
    const a = byId.get(cached.ids[i])!.location;
    for (let j = 0; j < keys.length; j++) {
      if (i === j || keys[j] !== keys[i]) continue;
      const b = byId.get(cached.ids[j])!.location;
      const d = metersBetween(a.lat, a.lng, b.lat, b.lng);
      if (d <= GROUP_RADIUS_M) seconds[i][j] = Math.min(seconds[i][j], d / 1.3); // a pie, ~4,7 km/h
    }
  }
  return { ...cached, seconds };
}
