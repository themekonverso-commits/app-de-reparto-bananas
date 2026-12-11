import type { TimeWindow } from "./types";

export type Eta = { arrival: Date; departure: Date };

/**
 * Horas de llegada y salida de cada parada.
 * `legSeconds[i]` es el tiempo de conducción hasta la parada i desde la anterior
 * (la primera, desde el punto de salida). Si se llega antes de que abra la ventana
 * horaria, se espera hasta su inicio.
 */
export function computeEtas(
  startTime: Date,
  legSeconds: number[],
  serviceMinutes: number[],
  windows: Array<TimeWindow | undefined> = [],
): Eta[] {
  if (legSeconds.length !== serviceMinutes.length) {
    throw new Error("legSeconds y serviceMinutes deben tener la misma longitud.");
  }
  const etas: Eta[] = [];
  let t = startTime.getTime();
  for (let i = 0; i < legSeconds.length; i++) {
    t += legSeconds[i] * 1000;
    const window = windows[i];
    if (window) {
      const opens = atTime(new Date(t), window.start).getTime();
      if (t < opens) t = opens;
    }
    const arrival = new Date(t);
    t += serviceMinutes[i] * 60_000;
    etas.push({ arrival, departure: new Date(t) });
  }
  return etas;
}

export type WindowStatus = "ok" | "late";

/** "late" si se llega después del cierre de la ventana horaria. */
export function windowStatus(arrival: Date, window?: TimeWindow): WindowStatus | undefined {
  if (!window) return undefined;
  return arrival.getTime() > atTime(arrival, window.end).getTime() ? "late" : "ok";
}

/** Misma fecha que `day`, a la hora "HH:MM" indicada (hora local). */
export function atTime(day: Date, hhmm: string): Date {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!m) throw new Error(`Hora no válida: "${hhmm}" (formato HH:MM).`);
  const d = new Date(day);
  d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  return d;
}
