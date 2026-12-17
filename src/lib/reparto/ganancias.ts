import type { Entrega } from "./tipos";

/** Lo que devuelve Konpify en `/reparto/ganancias`: entregas hechas, sin datos del cliente. */
export type EntregaPagada = { id: string; order: string; area: Entrega["area"]; delivered_at: string; fee_cents: number };
export type Ganancias = { fee_cents: number; currency: string; deliveries: EntregaPagada[] };

export type Periodo = "hoy" | "7" | "15" | "30";
export const PERIODOS: { id: Periodo; corto: string; largo: string }[] = [
  { id: "hoy", corto: "Hoy", largo: "hoy" },
  { id: "7", corto: "7 días", largo: "en los últimos 7 días" },
  { id: "15", corto: "15 días", largo: "en los últimos 15 días" },
  { id: "30", corto: "30 días", largo: "en los últimos 30 días" },
];

export type Barra = { clave: string; etiqueta: string; detalle: string; cents: number; entregas: number };
export type Resumen = { total: number; entregas: number; media: number; barras: Barra[]; lista: EntregaPagada[] };

/** Día de calendario («2026-12-17») de un instante en la zona de la tienda. */
export function diaEn(fecha: Date, zona: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit" }).format(fecha);
}
const horaEn = (fecha: Date, zona: string) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: zona, hour: "2-digit", hourCycle: "h23" }).format(fecha));

/** Los N días de calendario que acaban hoy (en la zona de la tienda), del más antiguo al de hoy. */
export function ultimosDias(n: number, ahora: Date, zona: string): string[] {
  const hoy = diaEn(ahora, zona);
  const [a, m, d] = hoy.split("-").map(Number);
  // Mediodía UTC para que ningún cambio de hora mueva el día.
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(a, m - 1, d - (n - 1 - i), 12)).toISOString().slice(0, 10));
}

const fmtDia = (dia: string, opciones: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", ...opciones }).format(new Date(`${dia}T12:00:00Z`));

/**
 * Lo ganado en el periodo: total, número de entregas, media por entrega, barras (por hora hoy; por día en los
 * demás) y la lista de entregas, de la más reciente a la más antigua. «Hoy» y «N días» son días de calendario
 * de la tienda: «7 días» = hoy y los 6 anteriores.
 */
export function resumir(entregas: EntregaPagada[], periodo: Periodo, ahora: Date, zona: string): Resumen {
  const dias = ultimosDias(periodo === "hoy" ? 1 : Number(periodo), ahora, zona);
  const dentro = new Set(dias);
  const lista = entregas
    .filter((e) => dentro.has(diaEn(new Date(e.delivered_at), zona)))
    .sort((a, b) => b.delivered_at.localeCompare(a.delivered_at));
  const total = lista.reduce((s, e) => s + e.fee_cents, 0);

  let barras: Barra[];
  if (periodo === "hoy") {
    // De la primera entrega a la hora actual (mínimo 4 horas), para que no salga un día vacío de 24 barras.
    const horas = lista.map((e) => horaEn(new Date(e.delivered_at), zona));
    const fin = horaEn(ahora, zona);
    const inicio = Math.max(0, Math.min(fin - 3, ...horas));
    barras = Array.from({ length: fin - inicio + 1 }, (_, i) => {
      const h = inicio + i;
      const de = lista.filter((_, j) => horas[j] === h);
      return { clave: String(h), etiqueta: `${h}h`, detalle: `de ${h}:00 a ${h}:59`, cents: de.reduce((s, e) => s + e.fee_cents, 0), entregas: de.length };
    });
  } else {
    barras = dias.map((dia) => {
      const de = lista.filter((e) => diaEn(new Date(e.delivered_at), zona) === dia);
      return {
        clave: dia,
        etiqueta: periodo === "7" ? fmtDia(dia, { weekday: "narrow" }) : fmtDia(dia, { day: "numeric" }),
        detalle: fmtDia(dia, { weekday: "long", day: "numeric", month: "long" }),
        cents: de.reduce((s, e) => s + e.fee_cents, 0),
        entregas: de.length,
      };
    });
  }
  return { total, entregas: lista.length, media: lista.length ? Math.round(total / lista.length) : 0, barras, lista };
}

/** Cabecera de cada grupo de la lista: «Hoy», «Ayer» o «martes, 15 de diciembre». */
export function nombreDia(dia: string, ahora: Date, zona: string): string {
  const [hoy, ayer] = [ultimosDias(1, ahora, zona)[0], ultimosDias(2, ahora, zona)[0]];
  if (dia === hoy) return "Hoy";
  if (dia === ayer) return "Ayer";
  return fmtDia(dia, { weekday: "long", day: "numeric", month: "long" });
}
