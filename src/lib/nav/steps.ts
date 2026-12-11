/**
 * Indicaciones giro a giro a partir de una ruta del motor propio.
 *
 * En cada cruce se compara el rumbo con el que se llega, el de la calle por la que se sigue y
 * el de las demás salidas. Solo se avisa cuando hace falta: un giro, una bifurcación, una
 * rotonda, una salida o incorporación a autovía, o un cambio de nombre de la calle.
 */

import { CLASS_MASK, FLAG_ROUNDABOUT, ROAD_CLASSES } from "../graph/format.ts";
import { angleDiff, bearing, metersBetween, type RoutePath, type RoutePiece } from "../graph/router.ts";
import type { LatLng } from "../types";

export type Modifier =
  | "straight"
  | "slight-right"
  | "right"
  | "sharp-right"
  | "slight-left"
  | "left"
  | "sharp-left"
  | "uturn"
  | "keep-left"
  | "keep-right";

export type StepType = "depart" | "turn" | "continue" | "roundabout" | "exit" | "merge" | "arrive";

export interface NavStep {
  type: StepType;
  modifier: Modifier;
  /** Calle por la que se sigue después de la maniobra ("" si no tiene nombre). */
  name: string;
  /** Salida de la rotonda (1 = primera). */
  exit?: number;
  /** Metros desde el inicio de la ruta hasta la maniobra. */
  at: number;
  /** Índice del punto de la ruta donde ocurre. */
  index: number;
  /** Lado del destino, en la llegada. */
  side?: "left" | "right";
  /** El nombre es un destino de cartel (ramal de salida): se dice "hacia", no "por". */
  toward?: boolean;
}

/** Calle por la que se va a partir de `at` metros (para mostrar dónde se está). */
export interface StreetSpan {
  at: number;
  name: string;
}

export interface NavRoute {
  coords: [number, number][];
  /** Metros acumulados hasta cada punto. */
  cum: number[];
  /** Segundos acumulados hasta cada punto (según la velocidad de cada calle). */
  time: number[];
  meters: number;
  seconds: number;
  steps: NavStep[];
  /** Nombre de la calle en cada tramo de la ruta, en orden. */
  streets: StreetSpan[];
}

/** Distancia a la que se mide el rumbo antes y después de un cruce. */
const PROBE_M = 20;

const classOf = (p: RoutePiece) => ROAD_CLASSES[p.flags & CLASS_MASK] ?? "road";
const isRoundabout = (p: RoutePiece) => (p.flags & FLAG_ROUNDABOUT) !== 0;
const isMajor = (p: RoutePiece) => ["motorway", "trunk"].includes(classOf(p));
const isLink = (p: RoutePiece) => classOf(p).endsWith("_link");

/** Modificador según el ángulo de giro (positivo = derecha). */
export function modifierFor(delta: number): Modifier {
  const a = Math.abs(delta);
  if (a < 20) return "straight";
  if (a >= 165) return "uturn";
  const side = delta > 0 ? "right" : "left";
  if (a < 50) return `slight-${side}`;
  if (a < 135) return side;
  return `sharp-${side}`;
}

export function buildRoute(path: RoutePath, destination?: LatLng): NavRoute {
  const { coords, pieces } = path;
  const n = coords.length;
  const cum = new Array<number>(n).fill(0);
  for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + metersBetween(coords[i - 1][0], coords[i - 1][1], coords[i][0], coords[i][1]);
  const total = cum[n - 1] ?? 0;

  // Tiempo acumulado: cada trozo reparte sus segundos a lo largo de sus puntos.
  const time = new Array<number>(n).fill(0);
  let t0 = 0;
  for (const p of pieces) {
    const span = cum[p.end] - cum[p.start] || 1;
    for (let i = p.start + 1; i <= p.end; i++) time[i] = t0 + (p.seconds * (cum[i] - cum[p.start])) / span;
    t0 += p.seconds;
  }
  for (let i = 1; i < n; i++) time[i] = Math.max(time[i], time[i - 1]);

  /** Punto de la ruta a `d` metros del inicio. */
  const pointAt = (d: number): [number, number] => {
    if (d <= 0) return coords[0];
    if (d >= total) return coords[n - 1];
    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= d) lo = mid;
      else hi = mid;
    }
    const t = (d - cum[lo]) / (cum[hi] - cum[lo] || 1);
    return [coords[lo][0] + t * (coords[hi][0] - coords[lo][0]), coords[lo][1] + t * (coords[hi][1] - coords[lo][1])];
  };
  const bearingBetween = (a: [number, number], b: [number, number]) => bearing(a[0], a[1], b[0], b[1]);
  const inBearing = (i: number) => bearingBetween(pointAt(cum[i] - PROBE_M), coords[i]);
  const outBearing = (i: number) => bearingBetween(coords[i], pointAt(cum[i] + PROBE_M));

  const steps: NavStep[] = [];
  const firstNamed = pieces.find((p) => p.name)?.name ?? "";
  steps.push({ type: "depart", modifier: "straight", name: pieces[0]?.name || firstNamed, at: 0, index: 0 });

  let i = 0;
  while (i < pieces.length - 1) {
    const cur = pieces[i];
    const next = pieces[i + 1];
    const idx = cur.end;
    const inB = inBearing(idx);
    const delta = angleDiff(inB, outBearing(idx));
    const at = cum[idx];

    // Rotonda: una sola indicación al entrar, con el número de salida.
    if (!isRoundabout(cur) && isRoundabout(next)) {
      let exit = 0;
      let k = i + 1;
      while (k < pieces.length && isRoundabout(pieces[k])) {
        if (k + 1 < pieces.length && !isRoundabout(pieces[k + 1])) {
          exit++;
          break;
        }
        // Las entradas a garajes y aparcamientos (service) no se ven como salidas al conducir.
        exit += pieces[k].others.filter((o) => !(o.flags & FLAG_ROUNDABOUT) && ROAD_CLASSES[o.flags & CLASS_MASK] !== "service").length;
        k++;
      }
      const out = k + 1 < pieces.length ? pieces[k + 1] : null;
      steps.push({ type: "roundabout", modifier: "straight", name: out?.name ?? "", exit: out ? Math.max(1, exit) : undefined, at, index: idx });
      i = out ? k + 1 : pieces.length;
      continue;
    }
    if (isRoundabout(cur)) {
      // La ruta empieza dentro de una rotonda: avisar solo de la salida.
      if (!isRoundabout(next)) steps.push({ type: "turn", modifier: delta >= 0 ? "slight-right" : "slight-left", name: next.name, at, index: idx });
      i++;
      continue;
    }

    const others = cur.others;
    const nameChange = !!next.name && next.name !== cur.name;
    const angles = others.map((o) => angleDiff(inB, o.bearing));
    const straightest = angles.every((a) => Math.abs(a) > Math.abs(delta));
    // Otra salida casi en la misma dirección: es una bifurcación y hay que decir hacia qué lado.
    const rivalIdx = angles.map((a, k) => (Math.abs(a - delta) < 40 ? k : -1)).filter((k) => k >= 0);
    const rivals = rivalIdx.map((k) => angles[k]);
    // Seguir por la misma calle cuando la otra salida parecida es otra calle no necesita aviso,
    // salvo que esa otra vaya más recta (ahí sí se podría uno confundir).
    const sameStreetAhead =
      !nameChange &&
      !!cur.name &&
      Math.abs(delta) < 50 &&
      (Math.abs(delta) < 20 || rivals.every((a) => Math.abs(a) > Math.abs(delta))) &&
      rivalIdx.every((k) => others[k].name !== cur.name);
    const fork = Math.abs(delta) < 50 && rivals.length > 0 && !sameStreetAhead;
    const keep: Modifier = rivals.every((a) => a > delta) ? "keep-left" : rivals.every((a) => a < delta) ? "keep-right" : "straight";

    let step: NavStep | null = null;
    if (others.length === 0) {
      // Sin otra opción: es una curva o solo cambia el nombre de la calle; no hay nada que decir.
    } else if (isLink(cur) && isMajor(next) && Math.abs(delta) < 60) {
      step = { type: "merge", modifier: delta >= 0 ? "slight-right" : "slight-left", name: next.name, at, index: idx };
    } else if (isMajor(cur) && isLink(next)) {
      // Una salida de autovía siempre es "mantenerse" hacia un lado, aunque el ramal se abra mucho.
      const side: Modifier = fork && keep !== "straight" ? keep : delta >= 0 ? "keep-right" : "keep-left";
      step = { type: "exit", modifier: side, name: next.name, at, index: idx };
    } else if (fork) {
      step = { type: "turn", modifier: keep, name: next.name, at, index: idx };
    } else if (Math.abs(delta) < 50 && (straightest || sameStreetAhead)) {
      // Se sigue la calle de forma natural (en Sevilla el nombre cambia casi en cada manzana:
      // avisarlo cansaría; el nombre se ve en pantalla).
    } else {
      step = { type: "turn", modifier: modifierFor(delta), name: next.name, at, index: idx };
    }
    if (step) {
      if (isLink(next) && step.name) step.toward = true;
      steps.push(step);
    }
    i++;
  }

  const last = n - 1;
  const arrive: NavStep = { type: "arrive", modifier: "straight", name: "", at: total, index: Math.max(0, last) };
  if (destination && n >= 2 && metersBetween(coords[last][0], coords[last][1], destination.lat, destination.lng) > 3) {
    const d = angleDiff(inBearing(last), bearing(coords[last][0], coords[last][1], destination.lat, destination.lng));
    if (Math.abs(d) > 20 && Math.abs(d) < 160) arrive.side = d > 0 ? "right" : "left";
  }
  steps.push(arrive);

  const streets: StreetSpan[] = [];
  for (const p of pieces) {
    if (streets.at(-1)?.name !== p.name) streets.push({ at: cum[p.start], name: p.name });
  }

  return { coords, cum, time, meters: total, seconds: path.seconds, steps, streets };
}

/** Calle en la que se está a `d` metros del inicio de la ruta. */
export function streetAt(route: NavRoute, d: number): string {
  let name = "";
  for (const s of route.streets) {
    if (s.at > d + 1) break;
    name = s.name;
  }
  return name;
}

// ---------------------------------------------------------------- textos

const ORDINAL = ["primera", "segunda", "tercera", "cuarta", "quinta", "sexta", "séptima", "octava", "novena", "décima"];

const TURN_TEXT: Record<Modifier, string> = {
  straight: "Continúa recto",
  "slight-right": "Gira ligeramente a la derecha",
  right: "Gira a la derecha",
  "sharp-right": "Gira bruscamente a la derecha",
  "slight-left": "Gira ligeramente a la izquierda",
  left: "Gira a la izquierda",
  "sharp-left": "Gira bruscamente a la izquierda",
  uturn: "Cambia de sentido",
  "keep-left": "Mantente a la izquierda",
  "keep-right": "Mantente a la derecha",
};

/** Indicación completa, p. ej. "Gira a la derecha por Calle Feria". */
export function stepText(s: NavStep, spoken = false): string {
  const toward = s.name ? ` hacia ${s.name}` : "";
  const by = s.toward ? toward : s.name ? ` por ${s.name}` : "";
  switch (s.type) {
    case "depart":
      return s.name ? `Dirígete por ${s.name}` : "Sigue la ruta marcada";
    case "continue":
      return s.name ? `Continúa por ${s.name}` : "Continúa recto";
    case "roundabout":
      if (!s.exit) return "Entra en la rotonda";
      return `En la rotonda, toma la ${spoken ? (ORDINAL[s.exit - 1] ?? `salida ${s.exit}`) : `${s.exit}.ª`} salida${toward}`;
    case "exit":
      return `Toma la salida${s.modifier.endsWith("left") ? " por la izquierda" : ""}${toward}`;
    case "merge":
      return s.name ? `Incorpórate a ${s.name}` : "Incorpórate a la vía";
    case "arrive":
      return s.side ? `Has llegado. El destino está a tu ${s.side === "right" ? "derecha" : "izquierda"}` : "Has llegado a tu destino";
    default:
      return TURN_TEXT[s.modifier] + (s.modifier.startsWith("keep") ? toward : by);
  }
}

/** "300 m", "1,5 km". */
export function formatDistance(m: number): string {
  if (m < 1000) return `${m < 100 ? Math.max(10, Math.round(m / 10) * 10) : Math.round(m / 50) * 50} m`;
  return `${(m / 1000).toLocaleString("es-ES", { maximumFractionDigits: m < 10000 ? 1 : 0 })} km`;
}

/** "300 metros", "1,5 kilómetros". */
export function spokenDistance(m: number): string {
  if (m < 1000) return `${m < 100 ? Math.max(10, Math.round(m / 10) * 10) : Math.round(m / 50) * 50} metros`;
  const km = Math.round(m / 100) / 10;
  return km === 1 ? "1 kilómetro" : `${km.toLocaleString("es-ES")} kilómetros`;
}

/** Lo que dice la voz: "En 300 metros, gira a la derecha por Calle Feria". */
export function spokenStep(s: NavStep, meters: number | null): string {
  const text = stepText(s, true);
  if (meters === null) return text;
  return `En ${spokenDistance(meters)}, ${text.charAt(0).toLowerCase()}${text.slice(1)}`;
}
