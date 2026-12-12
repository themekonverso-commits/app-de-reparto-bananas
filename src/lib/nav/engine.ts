/**
 * Seguimiento de la navegación: dónde está el vehículo sobre la ruta, cuál es la próxima
 * maniobra, qué hay que decir por voz, si se ha llegado y si hay que recalcular.
 *
 * No toca la pantalla ni el GPS: recibe posiciones (reales o simuladas) y devuelve el estado.
 */

import { angleDiff, bearing, metersBetween } from "../graph/router.ts";
import { spokenDistance, spokenStep, stepText, streetAt, type NavRoute, type NavStep } from "./steps.ts";

/** Una posición del GPS. */
export interface Fix {
  lat: number;
  lng: number;
  /** Precisión en metros (radio). */
  accuracy: number;
  /** Rumbo en grados, si el GPS lo da (solo en movimiento). */
  heading: number | null;
  /** Velocidad en m/s, si el GPS la da. */
  speed: number | null;
  /** Milisegundos. */
  time: number;
}

export interface NavProgress {
  /** Punto de la ruta más cercano a la posición: [lat, lng]. */
  point: [number, number];
  /** Rumbo de la ruta en ese punto (grados). */
  bearing: number;
  /** Metros recorridos desde el inicio de la ruta. */
  along: number;
  distanceFromRoute: number;
  remainingMeters: number;
  remainingSeconds: number;
  /** Próxima maniobra (la llegada, si no quedan más). */
  step: NavStep;
  stepIndex: number;
  distanceToStep: number;
  /** La maniobra de después, si viene muy seguida ("y después…"). */
  then: NavStep | null;
  /** Calle por la que se va. */
  street: string;
  arrived: boolean;
  /** Se ha salido de la ruta: hay que pedir una nueva. */
  offRoute: boolean;
  /** Frase que hay que decir ahora, o null. */
  speak: string | null;
}

/** A partir de esta distancia a la ruta se considera que uno se ha desviado (se ajusta con la precisión del GPS). */
const OFF_ROUTE_MIN_M = 35;
const OFF_ROUTE_MAX_M = 70;
/** Posiciones con peor precisión no sirven para decidir que uno se ha desviado. */
const USELESS_ACCURACY_M = 100;
/** Distancia al destino a la que se da por llegado. */
const ARRIVE_M = 25;
/** Si dos maniobras están a menos de esto, se anuncian juntas. */
const THEN_M = 120;

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** La maniobra de después, dicha tras otra ("…, y después, gira a la derecha"); la llegada, como destino. */
function thenText(step: NavStep): string {
  if (step.type !== "arrive") return stepText(step, true);
  return step.side ? `tu destino, a la ${step.side === "right" ? "derecha" : "izquierda"}` : "tu destino";
}

export class NavTracker {
  readonly route: NavRoute;
  /** Tramo de la ruta (entre los puntos k y k+1) donde se encontró la última posición. */
  private seg = 0;
  private along = 0;
  private started = false;
  private offSince: number | null = null;
  private offCount = 0;
  private arrived = false;
  private saidArrival = false;
  private said = new Map<number, { far: boolean; near: boolean }>();
  /** Ruta a pie (menos de 8 km/h de media): los giros se avisan mucho más cerca. */
  private readonly walking: boolean;

  constructor(route: NavRoute) {
    this.route = route;
    this.walking = route.seconds > 0 && route.meters / route.seconds < 2.2;
  }

  update(fix: Fix): NavProgress {
    const r = this.route;
    const n = r.coords.length;
    const speed = fix.speed !== null && fix.speed >= 0 ? fix.speed : null;
    const v = this.walking ? Math.max(speed ?? 1.3, 1) : Math.max(speed ?? 8, 3);

    // 1. Encajar la posición en la ruta, mirando solo un poco hacia atrás y hacia delante.
    const kx = 111_320 * Math.cos((fix.lat * Math.PI) / 180);
    const ky = 110_574;
    const ahead = this.along + 150 + v * 15;
    let best = { k: this.seg, t: 0, d: Infinity, score: Infinity };
    const scan = (from: number, to: (k: number) => boolean) => {
      for (let k = from; k < n - 1 && to(k); k++) consider(k);
    };
    const consider = (k: number) => {
      const [aLat, aLng] = r.coords[k];
      const [bLat, bLng] = r.coords[k + 1];
      const ax = (aLng - fix.lng) * kx;
      const ay = (aLat - fix.lat) * ky;
      const dx = (bLng - aLng) * kx;
      const dy = (bLat - aLat) * ky;
      const len2 = dx * dx + dy * dy;
      const t = len2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
      const d = Math.hypot(ax + t * dx, ay + t * dy);
      let score = d;
      if (k < this.seg) score += 5; // volver atrás solo si encaja claramente mejor
      // En movimiento, el rumbo del GPS ayuda a distinguir calles paralelas o de ida y vuelta.
      if (fix.heading !== null && speed !== null && speed > 2 && len2 > 1) {
        score += Math.abs(angleDiff(bearing(aLat, aLng, bLat, bLng), fix.heading)) * 0.15;
      }
      if (score < best.score) best = { k, t, d, score };
    };
    const first = Math.max(0, this.seg - 3);
    scan(first, (k) => r.cum[k] <= ahead);
    // Lejos de la ruta en la ventana: puede que el GPS haya estado sin señal un rato y aparezca
    // mucho más adelante (túnel, teléfono bloqueado). Antes de recalcular, se mira el resto.
    if (best.d > OFF_ROUTE_MIN_M) {
      const near = best;
      scan(first, (k) => k >= 0);
      if (best.d > near.d - 10) best = near; // solo si encaja de verdad mejor
    }
    const k = best.k;
    const segLen = r.cum[k + 1] - r.cum[k] || 0;
    let along = r.cum[k] + best.t * segLen;
    // Pequeños saltos atrás del GPS no deben "deshacer" lo recorrido.
    if (along < this.along && this.along - along < 30) along = this.along;
    this.seg = k;
    this.along = along;
    const [aLat, aLng] = r.coords[k];
    const [bLat, bLng] = r.coords[Math.min(k + 1, n - 1)];
    const point: [number, number] = [aLat + best.t * (bLat - aLat), aLng + best.t * (bLng - aLng)];
    const routeBearing = bearing(aLat, aLng, bLat, bLng);

    // 2. ¿Fuera de la ruta?
    const limit = Math.min(OFF_ROUTE_MAX_M, Math.max(OFF_ROUTE_MIN_M, fix.accuracy * 1.5));
    let offRoute = false;
    if (best.d > limit && fix.accuracy < USELESS_ACCURACY_M && !this.arrived) {
      this.offSince ??= fix.time;
      this.offCount++;
      offRoute = this.offCount >= 2 && fix.time - this.offSince >= 2000;
    } else if (best.d <= limit) {
      this.offSince = null;
      this.offCount = 0;
    }

    // 3. Llegada.
    const remaining = Math.max(0, r.meters - along);
    const [eLat, eLng] = r.coords[n - 1];
    if (!this.arrived && (remaining <= ARRIVE_M || (remaining < 120 && metersBetween(fix.lat, fix.lng, eLat, eLng) <= ARRIVE_M))) {
      this.arrived = true;
    }

    // 4. Próxima maniobra.
    let stepIndex = r.steps.findIndex((s, i) => i > 0 && s.at > along + 3);
    if (stepIndex < 0) stepIndex = r.steps.length - 1;
    const step = r.steps[stepIndex];
    const distanceToStep = Math.max(0, step.at - along);
    const following = r.steps[stepIndex + 1];
    const then = following && following.at - step.at < THEN_M ? following : null;

    // 5. Qué decir.
    let speak: string | null = null;
    const nearM = Math.min(120, Math.max(30, v * 5));
    const farM = this.walking ? 100 : v > 22 ? 1500 : v > 14 ? 800 : 300;
    const said = this.said.get(stepIndex) ?? { far: false, near: false };
    this.said.set(stepIndex, said);
    if (this.arrived) {
      if (!this.saidArrival) {
        this.saidArrival = true;
        speak = stepText(r.steps[r.steps.length - 1], true);
      }
    } else if (!this.started) {
      // Primera indicación: por dónde salir y, si está cerca, la primera maniobra.
      this.started = true;
      speak = stepText(r.steps[0], true);
      if (distanceToStep <= farM) {
        speak += `. Después, ${lowerFirst(this.phrase(step, distanceToStep <= nearM ? null : distanceToStep))}`;
        said.far = true;
        if (distanceToStep <= nearM) said.near = true;
      }
    } else if (!said.near && distanceToStep <= nearM && step.type !== "arrive") {
      // (la llegada se anuncia al llegar de verdad, no unos metros antes)
      said.near = said.far = true;
      speak = this.phrase(step, null) + (then ? `, y después, ${lowerFirst(thenText(then))}` : "");
    } else if (!said.far && distanceToStep <= farM && distanceToStep > nearM + 50) {
      said.far = true;
      speak = this.phrase(step, distanceToStep);
    }

    // Tiempo restante según la velocidad de cada calle de la ruta.
    const tHere = r.time[k] + best.t * ((r.time[k + 1] ?? r.time[k]) - r.time[k]);
    const remainingSeconds = Math.max(0, r.seconds - tHere);

    return {
      point,
      bearing: routeBearing,
      along,
      distanceFromRoute: best.d,
      remainingMeters: remaining,
      remainingSeconds,
      step,
      stepIndex,
      distanceToStep,
      then,
      street: streetAt(r, along),
      arrived: this.arrived,
      offRoute,
      speak,
    };
  }

  /** Frase de una maniobra; con distancia, "En 300 metros, …". La llegada se dice de otra forma. */
  private phrase(step: NavStep, meters: number | null): string {
    if (step.type !== "arrive") return spokenStep(step, meters);
    const side = step.side ? `, a tu ${step.side === "right" ? "derecha" : "izquierda"}` : "";
    return meters === null ? stepText(step, true) : `Tu destino está a ${spokenDistance(meters)}${side}`;
  }
}
