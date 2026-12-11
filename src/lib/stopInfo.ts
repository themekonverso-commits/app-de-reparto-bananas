/**
 * Datos opcionales de una parada: color del paquete, empresa, entrega o recogida y notas.
 * Se ven en la lista, en la barra de la siguiente parada y en la navegación.
 */

import type { Stop, StopColor } from "./types.ts";

export const STOP_COLORS: { id: StopColor; name: string; hex: string }[] = [
  { id: "red", name: "Rojo", hex: "#ef4444" },
  { id: "orange", name: "Naranja", hex: "#f97316" },
  { id: "yellow", name: "Amarillo", hex: "#eab308" },
  { id: "green", name: "Verde", hex: "#22c55e" },
  { id: "blue", name: "Azul", hex: "#3b82f6" },
  { id: "purple", name: "Morado", hex: "#a855f7" },
  { id: "pink", name: "Rosa", hex: "#ec4899" },
  { id: "brown", name: "Marrón", hex: "#92400e" },
];

/** Empresas habituales en Sevilla, para elegir con un toque. */
export const COMPANIES = ["Amazon", "Seur", "MRW", "Correos Express", "GLS", "DHL", "UPS", "Nacex", "CTT"];

export const colorOf = (id?: StopColor) => STOP_COLORS.find((c) => c.id === id);

/** "Azul · Seur · Recogida · 2º izquierda": todo lo que se apuntó de la parada, en una línea. */
export function stopDetails(stop: Pick<Stop, "color" | "company" | "kind" | "notes">): string {
  return [
    colorOf(stop.color)?.name,
    stop.company?.trim(),
    stop.kind === "pickup" ? "Recogida" : undefined,
    stop.notes?.trim(),
  ]
    .filter(Boolean)
    .join(" · ");
}

const strip = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** Palabras dichas → color ("caja azul", "bolsa roja"). */
const COLOR_WORDS: [RegExp, StopColor][] = [
  [/\broj[oa]s?\b/, "red"],
  [/\bnaranjas?\b/, "orange"],
  [/\bamarill[oa]s?\b/, "yellow"],
  [/\bverdes?\b/, "green"],
  [/\bazul(es)?\b/, "blue"],
  [/\b(morad[oa]s?|lila|violeta)\b/, "purple"],
  [/\brosas?\b/, "pink"],
  [/\b(marron(es)?|carton)\b/, "brown"],
];

/**
 * Lo que se reconoce en una nota dictada: "caja azul de Seur" → color azul y empresa Seur.
 * Solo propone; la nota se guarda tal cual.
 */
export function detectDetails(text: string): { color?: StopColor; company?: string } {
  const t = strip(text);
  const color = COLOR_WORDS.find(([re]) => re.test(t))?.[1];
  const company = COMPANIES.find((c) => new RegExp(`\\b${strip(c)}\\b`).test(t));
  return { ...(color ? { color } : {}), ...(company ? { company } : {}) };
}
