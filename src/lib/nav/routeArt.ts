/**
 * Geometría para pintar la navegación como Google Maps: la ruta partida en lo ya recorrido
 * (gris) y lo que queda (azul), y la flecha blanca que marca el giro en la próxima intersección.
 */

import type { NavRoute, NavStep } from "./steps";

type Pt = [number, number];

/** Colores de la navegación (los de Google Maps). */
export const NAV_COLORS = {
  route: "#4285f4",
  routeCasing: "#1967d2",
  done: "#a6b4c8",
  doneCasing: "#8796ad",
  arrow: "#ffffff",
  arrowCasing: "#1a3e7a",
} as const;

/** Punto de la ruta a `m` metros del inicio. */
export function pointAt(route: Pick<NavRoute, "coords" | "cum">, m: number): Pt {
  const { coords, cum } = route;
  if (m <= 0) return coords[0];
  if (m >= cum[cum.length - 1]) return coords[coords.length - 1];
  let i = 1;
  while (cum[i] < m) i++;
  const t = (m - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
  const [a, b] = [coords[i - 1], coords[i]];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** Trozo de la ruta entre `from` y `to` metros (incluye los dos extremos interpolados). */
export function slice(route: Pick<NavRoute, "coords" | "cum">, from: number, to: number): Pt[] {
  const total = route.cum[route.cum.length - 1];
  const a = Math.max(0, Math.min(from, total));
  const b = Math.max(a, Math.min(to, total));
  const out: Pt[] = [pointAt(route, a)];
  for (let i = 0; i < route.coords.length; i++) if (route.cum[i] > a && route.cum[i] < b) out.push(route.coords[i]);
  out.push(pointAt(route, b));
  return out;
}

/** Ruta partida en lo recorrido y lo que queda, a `along` metros. */
export function splitRoute(route: Pick<NavRoute, "coords" | "cum">, along: number): { done: Pt[]; ahead: Pt[] } {
  const total = route.cum[route.cum.length - 1];
  return { done: along > 0 ? slice(route, 0, along) : [], ahead: slice(route, along, total) };
}

/** Maniobras que llevan flecha: los giros de verdad (no salir, seguir recto ni llegar). */
export function hasArrow(step: NavStep): boolean {
  return step.type !== "depart" && step.type !== "arrive" && step.modifier !== "straight";
}

/**
 * Flecha de la maniobra sobre el mapa: el tramo de ruta desde un poco antes del giro hasta un poco
 * después. La punta va al final (la dibuja quien pinta la línea).
 */
export function maneuverArrow(route: Pick<NavRoute, "coords" | "cum">, step: NavStep, before = 35, after = 28): Pt[] | null {
  if (!hasArrow(step)) return null;
  const at = route.cum[step.index] ?? step.at;
  const shaft = slice(route, at - before, at + (step.type === "roundabout" ? after * 2 : after));
  return shaft.length >= 2 ? shaft : null;
}
