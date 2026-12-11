/**
 * Buscador de direcciones sin conexión sobre el índice del Catastro (format.ts).
 *
 * Entiende "c/ feria 45", "avda de la constitucion 12b", "feria 45 sevilla", "plaza nueva"…
 * - sin tildes ni mayúsculas, y con palabras empezadas ("feri" encuentra "Feria");
 * - el número de portal es el último número escrito tras alguna palabra ("calle 28 de febrero 5" → portal 5);
 * - si el número no existe, propone el más cercano del mismo lado de la calle (pares/impares).
 */

import type { LatLng } from "../types";
import type { AddressData } from "./format.ts";
import { numberWord } from "../spokenNumbers.ts";

/** "cinco" y "5" cuentan igual dentro de un nombre ("Calle Calerilla Cinco", "Calle 2 de Mayo"). */
function digitWord(w: string): string {
  if (/^\d+$/.test(w)) return w;
  const n = numberWord(w);
  return n === null || n === 1 ? w : String(n); // "una"/"un" son artículos
}

export interface AddressResult {
  /** Identificador estable (sirve para no repetir paradas). */
  id: string;
  /** "Calle Feria 45" */
  label: string;
  /** "41003 Sevilla" */
  detail: string;
  municipality: string;
  location: LatLng;
  /** place = lugar con nombre (hospital, colegio, polígono…), solo con conexión. */
  kind: "address" | "street" | "town" | "place";
  /** El número pedido no existe y se muestra el más cercano. */
  approximate?: boolean;
}

/** Minúsculas, sin tildes y solo letras/números separados por espacios. */
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Palabras con las que se suele escribir el tipo de vía → forma normalizada del nombre largo. */
export const TYPE_WORDS: Record<string, string> = {
  c: "calle",
  cl: "calle",
  cll: "calle",
  calle: "calle",
  av: "avenida",
  avd: "avenida",
  avda: "avenida",
  avenida: "avenida",
  pz: "plaza",
  pza: "plaza",
  pl: "plaza",
  plz: "plaza",
  plaza: "plaza",
  ps: "paseo",
  po: "paseo",
  paseo: "paseo",
  cm: "camino",
  cno: "camino",
  camino: "camino",
  ctra: "carretera",
  cr: "carretera",
  carretera: "carretera",
  urb: "urbanizacion",
  urbanizacion: "urbanizacion",
  rda: "ronda",
  ronda: "ronda",
  glta: "glorieta",
  glorieta: "glorieta",
  trva: "travesia",
  travesia: "travesia",
  pje: "pasaje",
  pasaje: "pasaje",
  pol: "poligono",
  poligono: "poligono",
  cjon: "callejon",
  callejon: "callejon",
  bo: "barrio",
  barrio: "barrio",
};
const LONG_TYPES = new Set(Object.values(TYPE_WORDS));
const STOP_WORDS = new Set(["de", "del", "la", "las", "los", "el", "y", "en", "a", "al", "n", "no", "num", "numero"]);

interface StreetInfo {
  type: string;
  words: string[];
}

export class AddressIndex {
  readonly data: AddressData;
  private streets: StreetInfo[];
  private muniWords: string[][];
  private muniCenter: (LatLng | null)[];
  /** Peso del municipio según su número de portales (a igualdad, primero la capital y las ciudades grandes). */
  private muniWeight: Float64Array;

  constructor(data: AddressData) {
    this.data = data;
    this.streets = data.streetNames.map((name) => {
      const words = normalize(name).split(" ");
      const type = LONG_TYPES.has(words[0]) ? words.shift()! : "";
      return { type, words: words.filter((w) => !STOP_WORDS.has(w)).map(digitWord) };
    });
    this.muniWords = data.municipalities.map((m) =>
      normalize(m)
        .split(" ")
        .filter((w) => !STOP_WORDS.has(w))
        .map(digitWord),
    );
    this.muniCenter = data.municipalities.map(() => null);
    const counts = new Float64Array(data.municipalities.length);
    for (let s = 0; s < data.streetNames.length; s++) counts[data.streetMunicipality[s]] += data.addrStart[s + 1] - data.addrStart[s];
    this.muniWeight = counts.map((c) => Math.log10(c + 1) * 1.5);
  }

  search(query: string, options: { limit?: number; near?: LatLng } = {}): AddressResult[] {
    const limit = options.limit ?? 8;
    const parsed = parseQuery(query);
    if (!parsed) return [];
    const { words, number, suffix, type } = parsed;
    const d = this.data;

    const scored: { s: number; score: number }[] = [];
    let bestTown = -1;
    let bestTownScore = 0;
    const muniMatches = this.muniWords.map((mw) => words.filter((q) => mw.some((w) => w.startsWith(q))).length);

    for (let s = 0; s < this.streets.length; s++) {
      const st = this.streets[s];
      const mw = this.muniWords[d.streetMunicipality[s]];
      let nameHits = 0;
      let exact = 0;
      let muniHits = 0;
      let ok = true;
      for (const q of words) {
        let hit = false;
        for (const w of st.words) {
          if (w.startsWith(q)) {
            hit = true;
            if (w === q) exact++;
            break;
          }
        }
        if (hit) nameHits++;
        else if (mw.some((w) => w.startsWith(q))) muniHits++;
        else {
          ok = false;
          break;
        }
      }
      if (!ok || nameHits === 0) continue;
      const count = d.addrStart[s + 1] - d.addrStart[s];
      let score =
        nameHits * 10 +
        exact * 3 +
        muniHits * 6 -
        (st.words.length - nameHits) * 1.5 +
        Math.log10(count + 1) +
        this.muniWeight[d.streetMunicipality[s]] +
        (type ? (type === st.type ? 4 : -3) : 0);
      if (options.near) {
        const i = d.addrStart[s];
        const km = Math.hypot((d.lat[i] / 1e6 - options.near.lat) * 111, (d.lng[i] / 1e6 - options.near.lng) * 88);
        score -= Math.min(6, km * 0.15);
      }
      scored.push({ s, score });
    }

    // Pueblo entero ("utrera"): todas las palabras son del nombre del municipio.
    muniMatches.forEach((hits, m) => {
      if (hits === words.length && hits / this.muniWords[m].length > bestTownScore) {
        bestTownScore = hits / this.muniWords[m].length;
        bestTown = m;
      }
    });

    scored.sort((a, b) => b.score - a.score);
    const results: AddressResult[] = [];
    if (bestTown >= 0 && number === null && bestTownScore >= 1) results.push(this.town(bestTown));
    for (const { s } of scored) {
      if (results.length >= limit) break;
      results.push(number === null ? this.street(s) : this.address(s, number, suffix));
    }
    if (bestTown >= 0 && number === null && bestTownScore < 1 && results.length < limit) results.push(this.town(bestTown));
    return results;
  }

  private label(s: number, i: number): string {
    const d = this.data;
    const num = d.number[i] === 0 ? "s/n" : `${d.number[i]}${d.suffix[i] ? String.fromCharCode(d.suffix[i]) : ""}`;
    return `${d.streetNames[s]} ${num}`;
  }

  private detail(s: number, i: number | null): string {
    const d = this.data;
    const muni = d.municipalities[d.streetMunicipality[s]];
    const cp = i === null ? 0 : d.postcode[i];
    return cp && cp % 1000 !== 0 ? `${cp} ${muni}` : muni;
  }

  private point(i: number): LatLng {
    return { lat: this.data.lat[i] / 1e6, lng: this.data.lng[i] / 1e6 };
  }

  private street(s: number): AddressResult {
    const d = this.data;
    const mid = d.addrStart[s] + Math.floor((d.addrStart[s + 1] - d.addrStart[s]) / 2);
    return {
      id: `cat:${s}`,
      label: d.streetNames[s],
      detail: this.detail(s, null),
      municipality: d.municipalities[d.streetMunicipality[s]],
      location: this.point(mid),
      kind: "street",
    };
  }

  private address(s: number, number: number, suffix: number): AddressResult {
    const d = this.data;
    let best = -1;
    let bestCost = Infinity;
    for (let i = d.addrStart[s]; i < d.addrStart[s + 1]; i++) {
      if (d.number[i] === 0) continue;
      // Mismo número y letra = 0; luego, cercanía, penalizando el otro lado de la calle.
      const cost =
        Math.abs(d.number[i] - number) * 2 + (d.number[i] % 2 !== number % 2 ? 3 : 0) + (d.suffix[i] === suffix ? 0 : 1);
      if (cost < bestCost) {
        bestCost = cost;
        best = i;
      }
    }
    if (best < 0) return this.street(s);
    const exact = d.number[best] === number && (suffix === 0 || d.suffix[best] === suffix);
    const code = `${d.number[best]}${d.suffix[best] ? String.fromCharCode(d.suffix[best]) : ""}`;
    return {
      id: `cat:${s}:${code}`,
      label: this.label(s, best),
      detail: this.detail(s, best),
      municipality: d.municipalities[d.streetMunicipality[s]],
      location: this.point(best),
      kind: "address",
      ...(exact ? {} : { approximate: true }),
    };
  }

  private town(m: number): AddressResult {
    if (!this.muniCenter[m]) {
      const d = this.data;
      let lat = 0;
      let lng = 0;
      let n = 0;
      for (let s = 0; s < d.streetNames.length; s++) {
        if (d.streetMunicipality[s] !== m) continue;
        for (let i = d.addrStart[s]; i < d.addrStart[s + 1]; i++, n++) {
          lat += d.lat[i];
          lng += d.lng[i];
        }
      }
      this.muniCenter[m] = n ? { lat: lat / n / 1e6, lng: lng / n / 1e6 } : null;
    }
    const name = this.data.municipalities[m];
    return { id: `muni:${m}`, label: name, detail: "Municipio (centro)", municipality: name, location: this.muniCenter[m]!, kind: "town" };
  }
}

/** Separa palabras, tipo de vía y número de portal. */
export function parseQuery(query: string): { words: string[]; number: number | null; suffix: number; type: string } | null {
  // "2 Hermanas" (escrito o leído de una etiqueta) es el pueblo, no el portal 2.
  const tokens = normalize(query).replace(/\b2 hermanas\b/g, "dos hermanas").split(" ").filter(Boolean);
  let number: number | null = null;
  let suffix = 0;
  // El número de portal es el último token numérico que va detrás de alguna palabra.
  for (let i = tokens.length - 1; i > 0; i--) {
    const m = /^(\d{1,5})([a-z])?$/.exec(tokens[i]);
    if (m && tokens.slice(0, i).some((t) => /[a-z]/.test(t))) {
      number = Number(m[1]);
      suffix = m[2] ? m[2].toUpperCase().charCodeAt(0) : 0;
      // "45 b" → letra suelta justo detrás
      if (!m[2] && /^[a-z]$/.test(tokens[i + 1] ?? "") && !STOP_WORDS.has(tokens[i + 1])) {
        suffix = tokens[i + 1].toUpperCase().charCodeAt(0);
        tokens.splice(i + 1, 1);
      }
      tokens.splice(i, 1);
      break;
    }
  }
  let type = "";
  if (tokens.length > 1 && TYPE_WORDS[tokens[0]]) type = TYPE_WORDS[tokens.shift()!];
  // Códigos postales y "s/n" no ayudan a encontrar la calle.
  const words = tokens.filter((t) => !STOP_WORDS.has(t) && !/^4\d{4}$/.test(t) && t !== "s" && t !== "sn").map(digitWord);
  if (!words.length) return null;
  return { words, number, suffix, type };
}

/** Texto con el que se guarda la parada: "Calle Feria 45, Sevilla". */
export function resultLabel(r: AddressResult): string {
  return r.kind === "town" ? r.label : `${r.label}, ${r.municipality}`;
}
