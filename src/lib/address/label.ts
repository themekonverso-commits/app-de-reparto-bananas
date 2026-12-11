/**
 * Saca la dirección de entrega del texto leído en la etiqueta de un paquete.
 *
 * Solo se usa la dirección: nombres, teléfonos, referencias y el resto del texto se descartan.
 * El texto de una foto trae errores, así que lo leído se busca en el índice del Catastro
 * (search.ts), que es el que da la dirección exacta y su posición.
 *
 * Pistas que se usan:
 * - "Destinatario / Entregar a / Ship to" frente a "Remitente / From / Devolución";
 * - una línea que empieza por tipo de vía (C/, Avda., Plaza…) o que lleva palabra + número;
 * - el código postal (41xxx en la provincia de Sevilla) y el pueblo que lo acompaña,
 *   que además confirman cuál de las calles con el mismo nombre es.
 */

import type { LatLng } from "../types";
import { normalize, TYPE_WORDS, type AddressIndex, type AddressResult } from "./search.ts";

export interface LabelCandidate {
  /** Calle y número limpios, p. ej. "C/ Feria 45". */
  street: string;
  postcode: number | null;
  town: string | null;
  score: number;
}

export interface LabelMatch {
  result: AddressResult | null;
  /** Se puede añadir sin preguntar: portal exacto y confirmado por código postal o pueblo. */
  confident: boolean;
  /** Lo que conviene poner en el buscador si hay que elegir a mano. */
  query: string | null;
}

const SENDER = /\b(remitente|remite|from|sender|origen|expedidor|devoluci[oó]n|return|shipper)\b\.?:?/i;
const RECIPIENT = /\b(destinatari[oa]|destino|entregar\s+a|ship\s+to|deliver\s+to|consignee|recipient|dest)\b\.?:?/i;
const NOISE =
  /\b(tel|tlf|telf|tfno|tel[eé]fono|m[oó]vil|phone|e-?mail|kg|peso|weight|ref|referencia|pedido|order|bultos?|fecha|date|albar[aá]n|tracking|nif|dni|cif|horario)\b|@|\d{6,}/i;
/** Piso, puerta, escalera…: lo que va detrás del número de portal y no sirve para encontrarlo. */
const FLOOR =
  /(\b\d{1,2}\s*[º°ª*"'])|\b(piso|planta|pl|bajo|bj|esc|escalera|puerta|pta|izq|izqda|izda|izquierda|dcha|drcha|derecha|bloque|blq|local|apto|apartamento)\b/i;
const POSTCODE = /(?:^|\D)(\d{5})(?!\d)/;

/** Pueblo que va tras el código postal: "41003 SEVILLA (SEVILLA)" → "SEVILLA". */
function townAfter(text: string): string | null {
  const t = text
    .replace(/\(.*?\)/g, " ")
    // Letras que la lectura confunde con números: "D0S HERMANAS".
    .replace(/(?<=[A-Za-z])0|0(?=[A-Za-z])/g, "O")
    .replace(/(?<=[A-Za-z])1|1(?=[A-Za-z])/g, "I")
    .replace(/[^A-Za-zÀ-ÿ' -]+/g, " ")
    .trim();
  return t.length >= 3 ? t : null;
}

/** "C/ Feria, 45 2º B" → "C/ Feria 45". */
export function cleanStreet(text: string): string {
  const parts = text.split(",");
  let s = parts[0];
  // "C/ Feria, 45": el número va tras la coma.
  if (parts.length > 1 && !/\d\s*[a-z]?\s*$/i.test(s) && /^\s*(n[º°o]\.?\s*)?\d{1,4}/i.test(parts[1])) s += " " + parts[1];
  s = s.replace(/\b(n[º°o]|num|n[uú]mero)\.?\s*(?=\d)/gi, " ");
  const floor = FLOOR.exec(s);
  if (floor && floor.index > 0) s = s.slice(0, floor.index);
  // "Feria 45 2 B" (sin el º): el portal es el primero de los números del final.
  s = s.replace(/(\d{1,4}\s*[a-z]?)[\s-]+\d{1,2}\s*[a-z]?\s*$/i, "$1");
  return s.replace(/[;:|]+/g, " ").replace(/\s+/g, " ").trim();
}

function looksLikeStreet(text: string): { type: boolean; number: boolean } | null {
  if (NOISE.test(text)) return null;
  const tokens = normalize(text).split(" ").filter(Boolean);
  if (tokens.length < 2 || tokens.length > 10) return null;
  const type = TYPE_WORDS[tokens[0]] !== undefined;
  const number = tokens.some((t, i) => i > 0 && /^\d{1,4}[a-z]?$/.test(t) && tokens.slice(0, i).some((w) => /[a-z]{3,}/.test(w)));
  if (!type && !number) return null;
  return { type, number };
}

type Section = "recipient" | "sender" | null;

/** Posibles direcciones de entrega, de más a menos probable. */
export function labelCandidates(text: string): LabelCandidate[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  let section: Section = null;
  const rows: { street: string | null; postcode: number | null; town: string | null; section: Section; kind: ReturnType<typeof looksLikeStreet> }[] = [];

  for (let line of lines) {
    const rec = RECIPIENT.exec(line);
    const snd = SENDER.exec(line);
    if (rec || snd) {
      const m = rec && (!snd || rec.index <= snd.index) ? rec : snd!;
      section = m === rec ? "recipient" : "sender";
      line = line.slice(m.index + m[0].length).trim();
      if (!line) continue;
    }
    const pc = POSTCODE.exec(line);
    let postcode: number | null = null;
    let town: string | null = null;
    let streetPart = line;
    if (pc && !/\d{6,}/.test(line)) {
      const code = Number(pc[1]);
      if (code >= 1000 && code <= 52999) {
        postcode = code;
        const at = pc.index + pc[0].indexOf(pc[1]);
        town = townAfter(line.slice(at + 5));
        streetPart = line.slice(0, at);
      }
    }
    const kind = looksLikeStreet(streetPart);
    rows.push({ street: kind ? cleanStreet(streetPart) : null, postcode, town, section, kind });
  }

  const out: LabelCandidate[] = [];
  rows.forEach((r, i) => {
    if (!r.street || !r.kind) return;
    // El código postal va en la misma línea o en una de las dos siguientes.
    const pcRow = [r, rows[i + 1], rows[i + 2]].find((x) => x && x.postcode !== null && (x === r || !x.kind || x.street === null));
    const postcode = pcRow?.postcode ?? null;
    if (postcode !== null && Math.floor(postcode / 1000) !== 41) return; // fuera de la provincia de Sevilla
    let score = (r.kind.type ? 3 : 0) + (r.kind.number ? 2 : 0);
    if (r.section === "recipient") score += 4;
    if (r.section === "sender") score -= 6;
    if (postcode !== null) score += 3;
    out.push({ street: r.street, postcode, town: pcRow?.town ?? null, score });
  });
  return out.sort((a, b) => b.score - a.score);
}

/**
 * Cortes tras cada número que puede ser el portal, del más largo al más corto:
 * "C/ Feria 45 2*B" → "C/ Feria 45 2*B"… "C/ Feria 45" (el piso mal leído no estorba)
 * y "Avenida 28 de Febrero 5" sigue entera (el corte en "28" no da ninguna calle).
 */
function numberCuts(street: string): string[] {
  // "45?" o "45º": signos que la lectura pega al número.
  const t = street.split(" ").map((w) => (/^\d{1,4}[A-Za-z]?[,.?*º°ª"']+$/.test(w) ? w.replace(/[,.?*º°ª"']+$/, "") : w));
  const out: string[] = [];
  for (let i = t.length - 1; i > 0; i--) {
    if (!/^\d{1,4}[A-Za-z]?$/.test(t[i])) continue;
    if (!t.slice(0, i).some((w) => /[A-Za-zÀ-ÿ]{3,}/.test(w))) continue;
    if (/^[A-Za-z]$/.test(t[i + 1] ?? "")) out.push(t.slice(0, i + 2).join(" "));
    out.push(t.slice(0, i + 1).join(" "));
  }
  if (!out.length || out[0] !== street) out.unshift(street);
  return [...new Set(out)];
}

/** Queda algún nombre de calle (no solo el tipo de vía y números). */
function hasName(q: string): boolean {
  return normalize(q)
    .split(" ")
    .some((w, i) => !(i === 0 && TYPE_WORDS[w] !== undefined) && /[a-z]{3,}/.test(w));
}

/** Variantes de búsqueda: con pueblo, sin él, y arreglando una palabra mal leída (se deja su principio o se quita). */
function variants(c: LabelCandidate): { q: string; fuzzy: boolean }[] {
  const exact: { q: string; fuzzy: boolean }[] = [];
  const fuzzy: { q: string; fuzzy: boolean }[] = [];
  const add = (list: typeof exact, q: string, isFuzzy: boolean) => {
    if (!hasName(q)) return;
    if (c.town) list.push({ q: `${q} ${c.town}`, fuzzy: isFuzzy });
    list.push({ q, fuzzy: isFuzzy });
  };
  for (const cut of numberCuts(c.street)) {
    add(exact, cut, false);
    const words = cut.split(" ");
    // "Constitucibn" → "Consti" (el buscador acepta palabras empezadas).
    words.forEach((w, i) => {
      if (i === 0 || !/^[A-Za-zÀ-ÿ]{5,}$/.test(w)) return;
      add(fuzzy, words.map((x, j) => (j === i ? w.slice(0, Math.max(3, Math.floor(w.length / 2))) : x)).join(" "), true);
    });
    words.forEach((w, i) => {
      if (i === 0 || !/[A-Za-zÀ-ÿ]{3,}/.test(w)) return;
      add(fuzzy, words.filter((_, j) => j !== i).join(" "), true);
    });
  }
  return [...exact, ...fuzzy];
}

/** Busca en el Catastro la dirección de entrega de la etiqueta. */
export function findLabelAddress(index: AddressIndex, text: string, near?: LatLng): LabelMatch {
  const candidates = labelCandidates(text);
  // Se sigue probando hasta dar con un portal exacto y confirmado; si no hay, la primera propuesta.
  let fallback: LabelMatch | null = null;
  let searches = 0;
  for (const c of candidates.slice(0, 4)) {
    for (const v of variants(c)) {
      if (++searches > 60) break;
      const results = index.search(v.q, { limit: 8, near });
      const found = results.filter((r) => r.kind === "address" || r.kind === "street");
      if (!found.length) continue;
      const cp = c.postcode !== null ? String(c.postcode) : null;
      const pick = (cp && found.find((r) => r.detail.startsWith(cp))) || found[0];
      const cpOk = cp !== null && pick.detail.startsWith(cp);
      const townOk = c.town !== null && normalize(pick.municipality) === normalize(c.town);
      const confident = pick.kind === "address" && !pick.approximate && (cpOk || (!v.fuzzy && townOk));
      if (confident) return { result: pick, confident, query: v.q };
      fallback ??= { result: pick, confident: false, query: v.q };
    }
  }
  return fallback ?? { result: null, confident: false, query: candidates[0]?.street ?? null };
}
