/**
 * Lugares con nombre (hospitales, colegios, polígonos, comercios…) del geocodificador
 * CartoCiudad del IGN. Solo con conexión: completa al índice del Catastro, que tiene
 * calles y portales pero no nombres de sitios.
 */

import { titleCase } from "./names.ts";
import type { AddressResult } from "./search.ts";

const ENDPOINT = "https://www.cartociudad.es/geocoder/api/geocoder/candidates";

/** Lo que no son lugares (calles, portales, pueblos…) ya lo resuelve el índice local. */
const SKIP_TYPES = "callejero,carretera,portal,codpost,refcatastral,municipio,poblacion,expendedor";

export const PLACES_ATTRIBUTION = "Lugares: CartoCiudad (IGN), CC BY 4.0";

type Candidate = {
  id?: unknown;
  type?: unknown;
  provinceCode?: unknown;
  muni?: unknown;
  address?: unknown;
  tip_via?: unknown;
  lat?: unknown;
  lng?: unknown;
};

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** "CEIP San José, Sevilla" → "CEIP San José"; "IKEA IBERICA, SA (Castilleja)" → "IKEA IBERICA, SA". */
function stripMunicipality(address: string, muni: string): string {
  if (!muni) return address;
  for (const tail of [`, ${muni}`, ` (${muni})`]) {
    if (address.toLowerCase().endsWith(tail.toLowerCase())) return address.slice(0, -tail.length).trim();
  }
  return address;
}

/** Convierte la respuesta de CartoCiudad en resultados; descarta lo que no sirve para la ruta. */
export function parsePlaces(json: unknown, limit = 4): AddressResult[] {
  if (!Array.isArray(json)) return [];
  const out: AddressResult[] = [];
  const seen = new Set<string>();
  for (const c of json as Candidate[]) {
    if (out.length >= limit) break;
    if (!c || typeof c !== "object" || c.type !== "toponimo" || text(c.provinceCode) !== "41") continue;
    const lat = Number(c.lat);
    const lng = Number(c.lng);
    // Las candidatas sin geometría llegan con 0,0.
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 36 || lat > 39 || lng < -8 || lng > -3) continue;
    const muni = text(c.muni);
    const raw = stripMunicipality(text(c.address), muni);
    // Algunos nombres llegan en mayúsculas ("HOSPITAL UNIVERSITARIO…"); otros ya bien escritos.
    const label = raw && raw === raw.toUpperCase() ? titleCase(raw) : raw;
    const key = `${label}|${lat.toFixed(4)},${lng.toFixed(4)}`;
    if (!label || seen.has(key)) continue;
    seen.add(key);
    const kindOf = text(c.tip_via);
    out.push({
      id: `cc:${text(c.id) || key}`,
      label,
      detail: kindOf ? `${kindOf} · ${muni}` : muni,
      municipality: muni,
      location: { lat, lng },
      kind: "place",
    });
  }
  return out;
}

/** Busca lugares de la provincia de Sevilla. Lanza si no hay conexión o el servicio falla. */
export async function searchPlaces(query: string, signal?: AbortSignal): Promise<AddressResult[]> {
  const params = new URLSearchParams({
    q: query,
    limit: "8",
    provincia_filter: "Sevilla",
    no_process: SKIP_TYPES,
  });
  const res = await fetch(`${ENDPOINT}?${params}`, { signal });
  if (!res.ok) throw new Error(`CartoCiudad respondió ${res.status}`);
  return parsePlaces(await res.json());
}

/**
 * Junta los resultados locales y los lugares. Si la consulta lleva número de portal
 * manda el Catastro; si no, el mejor resultado local va primero y luego los lugares
 * (como mucho 4 si también hay calles, para que no las echen de la lista).
 */
export function mergeResults(local: AddressResult[], places: AddressResult[], hasNumber: boolean, limit = 7): AddressResult[] {
  const shown = local.length > 1 ? places.slice(0, 4) : places;
  const merged = hasNumber ? [...local, ...shown] : [...local.slice(0, 1), ...shown, ...local.slice(1)];
  return merged.slice(0, limit);
}
