/**
 * Límites de velocidad y radares (datos de OpenStreetMap de la provincia de Sevilla, en
 * public/maps/sevilla-speed.json.gz, generado por scripts/build-speed.ts). Se guarda en el
 * dispositivo la primera vez, así funciona sin conexión.
 *
 * Al calcular una ruta se le asigna a cada tramo el límite de la calle por la que va y se
 * apuntan los radares que hay en ella en nuestro sentido; durante la navegación solo hay que
 * mirar a cuántos metros estamos.
 */

import { loadOfflineAsset, type OfflineAsset } from "../offlineAsset";
import type { NavRoute } from "./steps";

export const SPEED_ASSET: OfflineAsset = {
  url: "/maps/sevilla-speed.json.gz",
  // Fecha de los datos de OpenStreetMap.
  version: "20261205",
  cacheName: "reparto-speed",
  description: "los límites de velocidad y radares",
};

/** Formato del archivo: coordenadas en enteros de 1e-5 grados (≈1 m), las de las vías en diferencias. */
export type SpeedFile = {
  /** [lat, lng, sentido (grados, o -1 si da igual), límite (0 si no se sabe)] */
  radars: [number, number, number, number][];
  /** [límite, lat0, lng0, dlat1, dlng1, dlat2, dlng2, …] */
  ways: number[][];
};

export type Radar = { lat: number; lng: number; dir: number | null; max: number | null };
type Seg = { ax: number; ay: number; bx: number; by: number; max: number };

export type SpeedData = { radars: Radar[]; grid: Map<string, Seg[]> };

/** Radar en la ruta: a cuántos metros del inicio está y su límite. */
export type RouteRadar = { along: number; max: number | null; lat: number; lng: number };

export type RouteSpeed = {
  /** Límite de cada tramo de la ruta (entre el punto i y el i+1), o 0 si no se sabe. */
  limits: number[];
  radars: RouteRadar[];
};

const M_LAT = 110_540;
const M_LNG = 111_320 * Math.cos((37.4 * Math.PI) / 180); // Sevilla: basta una latitud fija
const CELL = 250; // metros

const x = (lng: number) => lng * M_LNG;
const y = (lat: number) => lat * M_LAT;
const key = (cx: number, cy: number) => `${cx},${cy}`;

export function decodeSpeedFile(file: SpeedFile): SpeedData {
  const radars = file.radars.map(([lat, lng, dir, max]) => ({ lat: lat / 1e5, lng: lng / 1e5, dir: dir < 0 ? null : dir, max: max || null }));
  const grid = new Map<string, Seg[]>();
  for (const w of file.ways) {
    const max = w[0];
    let lat = w[1];
    let lng = w[2];
    let px = x(lng / 1e5);
    let py = y(lat / 1e5);
    for (let i = 3; i + 1 < w.length; i += 2) {
      lat += w[i];
      lng += w[i + 1];
      const nx = x(lng / 1e5);
      const ny = y(lat / 1e5);
      const seg = { ax: px, ay: py, bx: nx, by: ny, max };
      // Se apunta en todas las celdas que toca su caja (los tramos son cortos).
      for (let cx = Math.floor(Math.min(px, nx) / CELL); cx <= Math.floor(Math.max(px, nx) / CELL); cx++)
        for (let cy = Math.floor(Math.min(py, ny) / CELL); cy <= Math.floor(Math.max(py, ny) / CELL); cy++) {
          const k = key(cx, cy);
          const list = grid.get(k);
          if (list) list.push(seg);
          else grid.set(k, [seg]);
        }
      px = nx;
      py = ny;
    }
  }
  return { radars, grid };
}

/** Distancia (m) del punto al segmento. */
function distToSeg(qx: number, qy: number, s: { ax: number; ay: number; bx: number; by: number }): number {
  const dx = s.bx - s.ax;
  const dy = s.by - s.ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((qx - s.ax) * dx + (qy - s.ay) * dy) / len2));
  return Math.hypot(qx - (s.ax + t * dx), qy - (s.ay + t * dy));
}

/** Rumbo en grados (0 = norte) de un vector en metros. */
const bearingOf = (dx: number, dy: number) => ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
const angleDiff = (a: number, b: number) => Math.abs((((a - b) % 360) + 540) % 360 - 180);

/** Límite de la vía más cercana que va en la misma dirección que el tramo (a menos de 15 m). */
function limitNear(data: SpeedData, qx: number, qy: number, bearing: number): number {
  const cx = Math.floor(qx / CELL);
  const cy = Math.floor(qy / CELL);
  let best = 0;
  let bestD = 15;
  for (let ix = cx - 1; ix <= cx + 1; ix++)
    for (let iy = cy - 1; iy <= cy + 1; iy++)
      for (const s of data.grid.get(key(ix, iy)) ?? []) {
        const d = distToSeg(qx, qy, s);
        if (d >= bestD) continue;
        const b = bearingOf(s.bx - s.ax, s.by - s.ay);
        // La vía puede estar dibujada en cualquier sentido: vale la dirección o la contraria.
        if (Math.min(angleDiff(b, bearing), angleDiff(b, bearing + 180)) > 35) continue;
        bestD = d;
        best = s.max;
      }
  return best;
}

export function annotateRoute(route: Pick<NavRoute, "coords" | "cum">, data: SpeedData): RouteSpeed {
  const { coords, cum } = route;
  const limits: number[] = [];
  for (let i = 0; i + 1 < coords.length; i++) {
    const [ax, ay] = [x(coords[i][1]), y(coords[i][0])];
    const [bx, by] = [x(coords[i + 1][1]), y(coords[i + 1][0])];
    limits.push(limitNear(data, (ax + bx) / 2, (ay + by) / 2, bearingOf(bx - ax, by - ay)));
  }
  // Huecos cortos (cruces, tramos de pocos metros) entre dos tramos con el mismo límite: se rellenan.
  for (let i = 1; i + 1 < limits.length; i++) {
    if (limits[i]) continue;
    let j = i;
    while (j < limits.length && !limits[j]) j++;
    if (j < limits.length && limits[i - 1] === limits[j] && cum[j] - cum[i] < 60) for (let k = i; k < j; k++) limits[k] = limits[j];
    i = j;
  }

  const radars: RouteRadar[] = [];
  for (const r of data.radars) {
    const qx = x(r.lng);
    const qy = y(r.lat);
    let best: { d: number; along: number; bearing: number } | null = null;
    for (let i = 0; i + 1 < coords.length; i++) {
      const s = { ax: x(coords[i][1]), ay: y(coords[i][0]), bx: x(coords[i + 1][1]), by: y(coords[i + 1][0]) };
      // Descarte rápido: lejos de la caja del tramo.
      if (qx < Math.min(s.ax, s.bx) - 40 || qx > Math.max(s.ax, s.bx) + 40 || qy < Math.min(s.ay, s.by) - 40 || qy > Math.max(s.ay, s.by) + 40) continue;
      const d = distToSeg(qx, qy, s);
      if (d > 30 || (best && d >= best.d)) continue;
      const dx = s.bx - s.ax;
      const dy = s.by - s.ay;
      const t = Math.max(0, Math.min(1, ((qx - s.ax) * dx + (qy - s.ay) * dy) / (dx * dx + dy * dy || 1)));
      best = { d, along: cum[i] + t * (cum[i + 1] - cum[i]), bearing: bearingOf(dx, dy) };
    }
    // Solo los que controlan nuestro sentido (si se sabe).
    if (best && (r.dir === null || angleDiff(r.dir, best.bearing) <= 60)) radars.push({ along: best.along, max: r.max, lat: r.lat, lng: r.lng });
  }
  radars.sort((a, b) => a.along - b.along);
  return { limits, radars };
}

/** Límite en el punto a `along` metros del inicio (null si no se sabe). */
export function limitAt(route: Pick<NavRoute, "cum">, speed: RouteSpeed, along: number): number | null {
  const { cum } = route;
  let lo = 0;
  let hi = cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= along) lo = mid;
    else hi = mid;
  }
  return speed.limits[lo] || null;
}

/** Próximo radar por delante (hasta `range` metros). */
export function nextRadar(speed: RouteSpeed, along: number, range = 800): (RouteRadar & { distance: number }) | null {
  const r = speed.radars.find((rr) => rr.along > along - 5);
  if (!r || r.along - along > range) return null;
  return { ...r, distance: Math.max(0, r.along - along) };
}

let loading: Promise<SpeedData | null> | null = null;
/** Carga los datos una vez; null si no están (sin conexión y sin copia guardada). */
export function loadSpeedData(): Promise<SpeedData | null> {
  loading ??= loadOfflineAsset(SPEED_ASSET)
    .then((bytes) => decodeSpeedFile(JSON.parse(new TextDecoder().decode(bytes)) as SpeedFile))
    .catch(() => {
      loading = null;
      return null;
    });
  return loading;
}

/**
 * Avisos de radar: uno lejos (a 500 m o menos) y otro ya encima (a 200 m o menos). Devuelve qué aviso
 * toca dar a esa distancia, o null si aún queda lejos.
 */
export function radarWarning(distance: number): 500 | 200 | null {
  if (distance <= 200) return 200;
  if (distance <= 500) return 500;
  return null;
}
