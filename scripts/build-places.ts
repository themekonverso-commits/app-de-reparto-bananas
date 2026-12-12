/**
 * Construye el índice de negocios y lugares con nombre de RutaVoz (ópticas, bares, colegios,
 * edificios, barrios…) a partir de un extracto .osm.pbf de OpenStreetMap.
 *
 *   node --max-old-space-size=6144 scripts/build-places.ts <entrada.osm.pbf> <direcciones.bin.gz> <salida.json.gz> [minLng,minLat,maxLng,maxLat]
 *
 * Pasos:
 *  0. Lee los recintos grandes hechos de varias piezas (relaciones: hospitales, campus, parques).
 *  1. Lee los edificios y recintos (vías) que tienen nombre y son un negocio o un lugar.
 *  2. Lee los puntos con nombre y las coordenadas de los nodos de esas vías (se usa su centro).
 *  3. A cada lugar le pone el municipio y la dirección del portal del Catastro más cercano
 *     (por eso solo quedan los de la provincia de Sevilla) y quita los repetidos.
 *
 * Fuente: © colaboradores de OpenStreetMap (ODbL). Hay que citarla donde se muestren.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { decodeAddresses } from "../src/lib/address/format.ts";
import { categoryOf } from "../src/lib/address/placeCategories.ts";
import type { PlaceData } from "../src/lib/address/places.ts";
import { forEachGroupItem, osmDataBlocks, readBlock, tagsOf } from "./lib/osm-pbf.ts";

const [input, addressFile, output, bboxArg = "-6.6,36.8,-4.6,38.25"] = process.argv.slice(2);
if (!input || !addressFile || !output) {
  console.error("Uso: node scripts/build-places.ts <entrada.osm.pbf> <direcciones.bin.gz> <salida.json.gz> [minLng,minLat,maxLng,maxLat]");
  process.exit(1);
}
const [minLng, minLat, maxLng, maxLat] = bboxArg.split(",").map(Number);
/** Un lugar a más de esto del portal más cercano no es de la provincia (o está en mitad del campo). */
const MAX_FROM_ADDRESS_M = 3000;
/** Hasta aquí se da el portal más cercano como dirección; algo más lejos, solo la calle. */
const SAME_DOOR_M = 35;
const SAME_STREET_M = 120;
/** Dos lugares con el mismo nombre más cerca que esto son el mismo (el punto y su edificio). */
const DUPLICATE_M = 60;
/** Zonas enteras: su centro no tiene un portal que sirva de dirección. */
const AREAS = new Set(["Barrio", "Aldea", "Finca", "Urbanización", "Polígono industrial", "Zona comercial"]);

const t0 = performance.now();
const log = (msg: string) => console.log(`[${((performance.now() - t0) / 1000).toFixed(1)} s] ${msg}`);

interface Raw {
  name: string;
  category: string;
  /** Lo específico que es la categoría (un «Edificio» pierde frente a una «Óptica» en el mismo sitio). */
  weight: number;
  street: string;
  lat: number;
  lng: number;
}

function placeOf(tags: Map<string, string>): Omit<Raw, "lat" | "lng"> | null {
  const name = tags.get("name")?.trim();
  if (!name || name.length < 2 || name.length > 70 || /^\d+$/.test(name)) return null;
  const cat = categoryOf(tags);
  if (!cat) return null;
  const street = tags.get("addr:street")?.trim();
  const number = tags.get("addr:housenumber")?.trim();
  return { name, category: cat.label, weight: cat.weight, street: street ? (number ? `${street} ${number}` : street) : "" };
}

const file = readFileSync(input);
log(`Leyendo ${input} (${(file.length / 1e6).toFixed(0)} MB)`);

// ---------------------------------------------------------------- paso 0: recintos de varias piezas
const ways: { place: Omit<Raw, "lat" | "lng">; refs: number[] }[] = [];
/** Vía → recintos (posiciones en `ways`) de los que forma parte del borde. */
const outerOf = new Map<number, number[]>();
for (const data of osmDataBlocks(file)) {
  const block = readBlock(data);
  const { pbf, strings } = block;
  forEachGroupItem(block, 4, (end) => {
    const keys: number[] = [];
    const vals: number[] = [];
    const roles: number[] = [];
    const members: number[] = [];
    const types: number[] = [];
    while (pbf.pos < end) {
      const key = pbf.readVarint();
      const tag = key >> 3;
      if (tag === 2) pbf.readPackedVarint(keys);
      else if (tag === 3) pbf.readPackedVarint(vals);
      else if (tag === 8) pbf.readPackedVarint(roles);
      else if (tag === 9) pbf.readPackedSVarint(members);
      else if (tag === 10) pbf.readPackedVarint(types);
      else pbf.skip(key & 7);
    }
    if (!keys.length) return;
    const tags = tagsOf(strings, keys, vals);
    if (tags.get("type") !== "multipolygon" && tags.get("type") !== "site") return;
    const place = placeOf(tags);
    if (!place) return;
    const at = ways.length;
    let id = 0;
    let used = 0;
    for (let i = 0; i < members.length; i++) {
      id += members[i];
      if (types[i] !== 1 || strings[roles[i]] === "inner") continue;
      const list = outerOf.get(id);
      if (list) list.push(at);
      else outerOf.set(id, [at]);
      used++;
    }
    if (used) ways.push({ place, refs: [] });
  });
}
const relations = ways.length;

// ---------------------------------------------------------------- paso 1: vías con nombre
for (const data of osmDataBlocks(file)) {
  const block = readBlock(data);
  const { pbf, strings } = block;
  forEachGroupItem(block, 3, (end) => {
    const keys: number[] = [];
    const vals: number[] = [];
    let wayId = 0;
    while (pbf.pos < end) {
      const key = pbf.readVarint();
      const tag = key >> 3;
      if (tag === 1) wayId = pbf.readVarint();
      else if (tag === 2) pbf.readPackedVarint(keys);
      else if (tag === 3) pbf.readPackedVarint(vals);
      else if (tag === 8) {
        const place = keys.length ? placeOf(tagsOf(strings, keys, vals)) : null;
        const partOf = outerOf.get(wayId);
        if (!place && !partOf) {
          pbf.skip(key & 7);
          continue;
        }
        const deltas: number[] = [];
        pbf.readPackedSVarint(deltas);
        const refs: number[] = [];
        let id = 0;
        for (const d of deltas) refs.push((id += d));
        if (place && refs.length) ways.push({ place, refs });
        // El borde de un recinto grande: bastan unos cuantos puntos de cada pieza para situar su centro.
        if (partOf) for (const at of partOf) for (let k = 0; k < refs.length; k += Math.max(1, Math.floor(refs.length / 12))) ways[at].refs.push(refs[k]);
      } else pbf.skip(key & 7);
    }
  });
}
const wanted = Float64Array.from(ways.flatMap((w) => w.refs)).sort();
const nodeLat = new Float64Array(wanted.length).fill(NaN);
const nodeLng = new Float64Array(wanted.length).fill(NaN);
log(`${ways.length.toLocaleString("es")} edificios y recintos con nombre (${relations.toLocaleString("es")} de varias piezas)`);

function lowerBound(arr: Float64Array, x: number): number {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (arr[mid] < x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

// ---------------------------------------------------------------- paso 2: puntos con nombre y coordenadas
const raw: Raw[] = [];
for (const data of osmDataBlocks(file)) {
  const block = readBlock(data);
  const { pbf, strings, granularity, latOffset, lonOffset } = block;
  forEachGroupItem(block, 2, (end) => {
    const ids: number[] = [];
    const lats: number[] = [];
    const lons: number[] = [];
    const keysVals: number[] = [];
    while (pbf.pos < end) {
      const key = pbf.readVarint();
      const tag = key >> 3;
      if (tag === 1) pbf.readPackedSVarint(ids);
      else if (tag === 8) pbf.readPackedSVarint(lats);
      else if (tag === 9) pbf.readPackedSVarint(lons);
      else if (tag === 10) pbf.readPackedVarint(keysVals);
      else pbf.skip(key & 7);
    }
    let id = 0;
    let lat = 0;
    let lon = 0;
    let kv = 0; // posición en keysVals: pares clave-valor de cada nodo, separados por un 0
    for (let i = 0; i < ids.length; i++) {
      id += ids[i];
      lat += lats[i];
      lon += lons[i];
      const degLat = (latOffset + granularity * lat) / 1e9;
      const degLng = (lonOffset + granularity * lon) / 1e9;
      const at = lowerBound(wanted, id);
      for (let k = at; k < wanted.length && wanted[k] === id; k++) {
        nodeLat[k] = degLat;
        nodeLng[k] = degLng;
      }
      if (kv < keysVals.length) {
        if (keysVals[kv] === 0) kv++;
        else {
          const tags = new Map<string, string>();
          while (kv < keysVals.length && keysVals[kv] !== 0) {
            tags.set(strings[keysVals[kv]], strings[keysVals[kv + 1]]);
            kv += 2;
          }
          kv++;
          const place = tags.has("name") ? placeOf(tags) : null;
          if (place) raw.push({ ...place, lat: degLat, lng: degLng });
        }
      }
    }
  });
}
const points = raw.length;
for (const w of ways) {
  let lat = 0;
  let lng = 0;
  let n = 0;
  // Un recinto cerrado repite el primer nodo al final: no se cuenta dos veces.
  const refs = w.refs.length > 1 && w.refs[0] === w.refs[w.refs.length - 1] ? w.refs.slice(1) : w.refs;
  for (const ref of refs) {
    const k = lowerBound(wanted, ref);
    if (wanted[k] !== ref || Number.isNaN(nodeLat[k])) continue;
    lat += nodeLat[k];
    lng += nodeLng[k];
    n++;
  }
  if (n) raw.push({ ...w.place, lat: lat / n, lng: lng / n });
}
log(`${points.toLocaleString("es")} puntos con nombre; ${raw.length.toLocaleString("es")} lugares en total (toda la descarga)`);

// ---------------------------------------------------------------- paso 3: municipio y dirección del Catastro
const addr = decodeAddresses(gunzipSync(readFileSync(addressFile)));
const streetOf = new Uint32Array(addr.lat.length);
for (let s = 0; s < addr.streetNames.length; s++) for (let i = addr.addrStart[s]; i < addr.addrStart[s + 1]; i++) streetOf[i] = s;
const CELL = 0.004;
const cellOf = (lat: number, lng: number) => Math.floor((lat - minLat) / CELL) * 100_000 + Math.floor((lng - minLng) / CELL);
const grid = new Map<number, number[]>();
for (let i = 0; i < addr.lat.length; i++) {
  const key = cellOf(addr.lat[i] / 1e6, addr.lng[i] / 1e6);
  let list = grid.get(key);
  if (!list) grid.set(key, (list = []));
  list.push(i);
}
const metersTo = (lat: number, lng: number, i: number) =>
  Math.hypot((addr.lat[i] / 1e6 - lat) * 110_574, (addr.lng[i] / 1e6 - lng) * 111_320 * Math.cos((lat * Math.PI) / 180));

function nearestAddress(lat: number, lng: number): { i: number; meters: number } | null {
  const rings = Math.ceil(MAX_FROM_ADDRESS_M / (CELL * 88_000)) + 1;
  const cy = Math.floor((lat - minLat) / CELL);
  const cx = Math.floor((lng - minLng) / CELL);
  let bestI = -1;
  let bestM = Infinity;
  for (let r = 0; r <= rings; r++) {
    for (let y = cy - r; y <= cy + r; y++) {
      for (let x = cx - r; x <= cx + r; x++) {
        if (r > 0 && y !== cy - r && y !== cy + r && x !== cx - r && x !== cx + r) continue;
        for (const i of grid.get(y * 100_000 + x) ?? []) {
          const meters = metersTo(lat, lng, i);
          if (meters < bestM) {
            bestM = meters;
            bestI = i;
          }
        }
      }
    }
    if (bestM <= r * CELL * 88_000) break; // nada más cerca en los anillos de fuera
  }
  return bestI >= 0 && bestM <= MAX_FROM_ADDRESS_M ? { i: bestI, meters: bestM } : null;
}

const strip = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

interface Final extends Raw {
  muni: number;
  detail: string;
}
const kept: Final[] = [];
/** Por nombre normalizado: los ya guardados, para quitar repetidos cercanos. */
const byName = new Map<string, Final[]>();
let outside = 0;
let duplicates = 0;
// Primero los de categoría más concreta: son los que se quedan cuando hay repetidos.
raw.sort((a, b) => b.weight - a.weight);
for (const p of raw) {
  if (p.lat < minLat || p.lat > maxLat || p.lng < minLng || p.lng > maxLng) {
    outside++;
    continue;
  }
  const near = nearestAddress(p.lat, p.lng);
  if (!near) {
    outside++;
    continue;
  }
  const key = strip(p.name);
  if (!key) continue;
  const same = byName.get(key) ?? [];
  if (same.some((q) => Math.hypot((q.lat - p.lat) * 110_574, (q.lng - p.lng) * 88_000) < DUPLICATE_M)) {
    duplicates++;
    continue;
  }
  const s = streetOf[near.i];
  const number = addr.number[near.i] ? `${addr.number[near.i]}${addr.suffix[near.i] ? String.fromCharCode(addr.suffix[near.i]) : ""}` : "";
  const detail = AREAS.has(p.category) ? "" : p.street || (near.meters <= SAME_DOOR_M && number ? `${addr.streetNames[s]} ${number}` : near.meters <= SAME_STREET_M ? addr.streetNames[s] : "");
  const final: Final = { ...p, muni: addr.streetMunicipality[s], detail };
  kept.push(final);
  same.push(final);
  byName.set(key, same);
}
log(`${kept.length.toLocaleString("es")} lugares en la provincia (${outside.toLocaleString("es")} fuera, ${duplicates.toLocaleString("es")} repetidos)`);

// Ordenados por zona: los vecinos quedan juntos y el archivo comprime mejor.
kept.sort((a, b) => Math.round(a.lat * 200) - Math.round(b.lat * 200) || a.lng - b.lng);
const cats: string[] = [];
const catId = new Map<string, number>();
const data: PlaceData = { version: 1, cats, munis: addr.municipalities, name: [], cat: [], muni: [], detail: [], lat: [], lng: [] };
for (const p of kept) {
  let c = catId.get(p.category);
  if (c === undefined) {
    catId.set(p.category, (c = cats.length));
    cats.push(p.category);
  }
  data.name.push(p.name);
  data.cat.push(c);
  data.muni.push(p.muni);
  data.detail.push(p.detail);
  data.lat.push(Math.round(p.lat * 1e6));
  data.lng.push(Math.round(p.lng * 1e6));
}
const json = Buffer.from(JSON.stringify(data));
const gz = gzipSync(json, { level: 9 });
writeFileSync(output, gz);
const top = [...catId.keys()].map((c) => [c, data.cat.filter((x) => x === catId.get(c)).length] as const).sort((a, b) => b[1] - a[1]);
log(`Categorías más frecuentes: ${top.slice(0, 14).map(([c, n]) => `${c} ${n}`).join(", ")}`);
log(`Archivo: ${(json.length / 1e6).toFixed(1)} MB → ${(gz.length / 1e6).toFixed(2)} MB comprimido en ${output}`);
