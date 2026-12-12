/**
 * Buscador sin conexión de negocios y lugares con nombre (ópticas, bares, colegios, edificios,
 * barrios…). Los datos salen de OpenStreetMap y los prepara `scripts/build-places.ts`.
 *
 * Encuentra por el nombre ("monzon moreno"), por el tipo ("optica", "farmacia") o por las dos
 * cosas ("optica monzon"), sin tildes ni mayúsculas y con palabras empezadas. A igualdad, primero
 * lo que queda cerca del punto de referencia (la salida de la ruta).
 */

import type { LatLng } from "../types";
import { normalize, type AddressResult } from "./search.ts";

export const OSM_ATTRIBUTION = "Negocios y lugares: © colaboradores de OpenStreetMap";

/** Contenido del archivo de lugares (JSON comprimido): columnas paralelas, una entrada por lugar. */
export interface PlaceData {
  version: 1;
  /** Tipos de lugar ("Óptica", "Bar"…). */
  cats: string[];
  munis: string[];
  name: string[];
  cat: number[];
  muni: number[];
  /** Calle (y número si se conoce); "" si no se sabe. */
  detail: string[];
  /** Coordenadas en microgrados. */
  lat: number[];
  lng: number[];
}

const STOP_WORDS = new Set(["de", "del", "la", "las", "los", "el", "y", "en", "a", "al", "e", "s", "l"]);

const wordsOf = (text: string) =>
  normalize(text)
    .split(" ")
    .filter((w) => w && !STOP_WORDS.has(w));

export class PlaceIndex {
  readonly data: PlaceData;
  private nameWords: string[][];
  private catWords: string[][];
  private muniWords: string[][];

  constructor(data: PlaceData) {
    this.data = data;
    this.nameWords = data.name.map(wordsOf);
    this.catWords = data.cats.map(wordsOf);
    this.muniWords = data.munis.map(wordsOf);
  }

  get size(): number {
    return this.data.name.length;
  }

  search(query: string, options: { limit?: number; near?: LatLng } = {}): AddressResult[] {
    const limit = options.limit ?? 5;
    const words = wordsOf(query);
    if (!words.length || words.every((w) => w.length < 2)) return [];
    const d = this.data;
    const near = options.near;
    const kx = near ? 111.32 * Math.cos((near.lat * Math.PI) / 180) : 0;

    const top: { i: number; score: number }[] = [];
    for (let i = 0; i < this.nameWords.length; i++) {
      const name = this.nameWords[i];
      const cat = this.catWords[d.cat[i]];
      const muni = this.muniWords[d.muni[i]];
      let nameHits = 0;
      let exact = 0;
      let catHits = 0;
      let muniHits = 0;
      let ok = true;
      for (const q of words) {
        let hit = 0; // 1 = empieza igual, 2 = palabra entera
        for (const w of name) {
          if (w === q) {
            hit = 2;
            break;
          }
          if (hit === 0 && w.startsWith(q)) hit = 1;
        }
        if (hit) {
          nameHits++;
          if (hit === 2) exact++;
        } else if (cat.some((w) => w.startsWith(q))) catHits++;
        else if (muni.some((w) => w.startsWith(q))) muniHits++;
        else {
          ok = false;
          break;
        }
      }
      // Hace falta acertar algo del nombre o del tipo: el pueblo solo no basta.
      if (!ok || nameHits + catHits === 0) continue;
      let score = nameHits * 10 + exact * 3 + catHits * 6 + muniHits * 5 - Math.max(0, name.length - nameHits) * 1.2;
      // El primer nombre coincide desde el principio ("mercadona" antes que "parking mercadona").
      if (nameHits && name[0]?.startsWith(words[0])) score += 2;
      if (near) {
        const km = Math.hypot((d.lat[i] / 1e6 - near.lat) * 110.57, (d.lng[i] / 1e6 - near.lng) * kx);
        // Con solo el tipo ("farmacia") manda la cercanía; con nombre, desempata.
        score -= Math.min(nameHits ? 9 : 30, km * (nameHits ? 0.5 : 1.5));
      }
      if (top.length < limit || score > top[top.length - 1].score) {
        let at = top.length;
        while (at > 0 && top[at - 1].score < score) at--;
        top.splice(at, 0, { i, score });
        if (top.length > limit) top.pop();
      }
    }
    return top.map(({ i }) => this.result(i));
  }

  private result(i: number): AddressResult {
    const d = this.data;
    const municipality = d.munis[d.muni[i]];
    const where = d.detail[i] ? `${d.detail[i]}, ${municipality}` : municipality;
    return {
      id: `osm:${d.lat[i]}:${d.lng[i]}`,
      label: d.name[i],
      detail: `${d.cats[d.cat[i]]} · ${where}`,
      municipality,
      location: { lat: d.lat[i] / 1e6, lng: d.lng[i] / 1e6 },
      kind: "place",
    };
  }
}

/**
 * Junta los lugares guardados en el teléfono con los que llegan de internet (CartoCiudad), sin
 * repetir el mismo sitio dos veces (mismo nombre a menos de 250 m).
 */
export function mergePlaces(offline: AddressResult[], online: AddressResult[], limit = 5): AddressResult[] {
  const out = [...offline];
  for (const p of online) {
    const key = normalize(p.label);
    const repeated = out.some((q) => {
      const other = normalize(q.label);
      const sameName = other === key || other.includes(key) || key.includes(other);
      return sameName && Math.hypot((q.location.lat - p.location.lat) * 110_574, (q.location.lng - p.location.lng) * 88_000) < 250;
    });
    if (!repeated) out.push(p);
  }
  return out.slice(0, limit);
}
