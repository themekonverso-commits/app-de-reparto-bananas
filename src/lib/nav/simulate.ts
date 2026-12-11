/**
 * Conducción simulada: posiciones como las de un GPS a lo largo de una ruta, a la velocidad
 * prevista para cada calle. Para probar la navegación sin moverse (y en las pruebas automáticas).
 */

import { bearing } from "../graph/router.ts";
import type { Fix } from "./engine.ts";
import type { NavRoute } from "./steps.ts";

/** Generador pseudoaleatorio con semilla (las pruebas deben dar siempre lo mismo). */
export function seededRandom(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/** Posición simulada a los `seconds` segundos de empezar la ruta. */
export function simulatedFix(
  route: NavRoute,
  seconds: number,
  opts: { noiseM?: number; random?: () => number; startTime?: number } = {},
): Fix & { done: boolean } {
  const { coords, time } = route;
  const n = coords.length;
  const t = Math.max(0, seconds);
  let k = 0;
  while (k < n - 2 && time[k + 1] <= t) k++;
  const span = time[k + 1] - time[k];
  const f = span > 0 ? Math.min(1, (t - time[k]) / span) : 1;
  const [aLat, aLng] = coords[k];
  const [bLat, bLng] = coords[Math.min(k + 1, n - 1)];
  let lat = aLat + f * (bLat - aLat);
  let lng = aLng + f * (bLng - aLng);
  const noise = opts.noiseM ?? 0;
  if (noise > 0) {
    const rnd = opts.random ?? Math.random;
    const angle = rnd() * 2 * Math.PI;
    const r = rnd() * noise;
    lat += (r * Math.cos(angle)) / 110_574;
    lng += (r * Math.sin(angle)) / (111_320 * Math.cos((lat * Math.PI) / 180));
  }
  const done = t >= route.seconds;
  const speed = done ? 0 : span > 0 ? (route.cum[k + 1] - route.cum[k]) / span : 0;
  return {
    lat,
    lng,
    accuracy: Math.max(5, noise),
    heading: speed > 0.5 ? bearing(aLat, aLng, bLat, bLng) : null,
    speed,
    time: (opts.startTime ?? 0) + t * 1000,
    done,
  };
}

/** Segundos de ruta hasta `along` metros (para seguir una simulación desde donde iba). */
export function timeAtDistance(route: NavRoute, along: number): number {
  const { cum, time } = route;
  if (along <= 0) return 0;
  for (let k = 0; k + 1 < cum.length; k++) {
    if (cum[k + 1] >= along) {
      const span = cum[k + 1] - cum[k];
      return time[k] + (span > 0 ? ((along - cum[k]) / span) * (time[k + 1] - time[k]) : 0);
    }
  }
  return route.seconds;
}
