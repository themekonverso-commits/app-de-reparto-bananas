/**
 * Construye el grafo de calles de banana's Reparto a partir de un extracto .osm.pbf de OpenStreetMap.
 *
 *   node --max-old-space-size=6144 scripts/build-graph.ts <entrada.osm.pbf> <salida.bin.gz> [minLng,minLat,maxLng,maxLat] [car|bike|foot]
 *
 * El último argumento es para quién es la red: coche o moto (por defecto), bici o patín, o a pie.
 * Cada una sale en su archivo, con el mismo formato: la de bici añade carriles bici y sigue los
 * sentidos de circulación; la de a pie añade aceras, calles peatonales y escaleras y no tiene sentidos.
 *
 * Pasos:
 *  1. Lee las vías por las que se puede circular (highway=…), su sentido y su velocidad.
 *  2. Lee las coordenadas de los nodos que usan esas vías.
 *  3. Recorta a la zona pedida, parte las vías en tramos entre cruces y simplifica su forma.
 *  4. Se queda con la red principal conectada (evita que una parada caiga en un aparcamiento aislado).
 *  5. Ordena los vértices por cercanía y guarda el grafo comprimido.
 *
 * Limitaciones conocidas: no aplica giros prohibidos (relaciones restriction) ni tráfico.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { encodeGraph, FLAG_ROUNDABOUT, MAX_SEGMENT_TIME, NO_ACCESS, ROAD_CLASSES, type RoadGraph } from "../src/lib/graph/format.ts";
import { forEachGroupItem, osmDataBlocks, readBlock, Vec } from "./lib/osm-pbf.ts";

const [input, output, bboxArg = "-6.6,36.8,-4.6,38.25", profile = "car"] = process.argv.slice(2);
if (!input || !output || !["car", "bike", "foot"].includes(profile)) {
  console.error("Uso: node scripts/build-graph.ts <entrada.osm.pbf> <salida.bin.gz> [minLng,minLat,maxLng,maxLat] [car|bike|foot]");
  process.exit(1);
}
const BBOX = bboxArg.split(",").map(Number) as [number, number, number, number];
if (BBOX.length !== 4 || BBOX.some((n) => !Number.isFinite(n))) throw new Error(`bbox no válido: ${bboxArg}`);
/** Punto de la red principal (Plaza Nueva, Sevilla) para elegir la componente conectada. */
const SEED = { lat: 37.389, lng: -5.9956 };
/** Tolerancia al simplificar la forma de las calles, en metros. */
const SIMPLIFY_M = 2.5;

const t0 = performance.now();
const log = (msg: string) => console.log(`[${((performance.now() - t0) / 1000).toFixed(1)} s] ${msg}`);

// ---------------------------------------------------------------- reglas de circulación

/** Velocidad media en km/h cuando la vía no tiene maxspeed (incluye semáforos, cruces, etc.). */
const DEFAULT_SPEED: Record<string, number> = {
  motorway: 100,
  motorway_link: 50,
  trunk: 85,
  trunk_link: 45,
  primary: 55,
  primary_link: 40,
  secondary: 45,
  secondary_link: 35,
  tertiary: 40,
  tertiary_link: 30,
  unclassified: 30,
  residential: 22,
  living_street: 10,
  service: 12,
  road: 20,
};

const NO_ACCESS_VALUES = new Set(["no", "private", "agricultural", "forestry", "emergency"]);
const YES_ACCESS_VALUES = new Set(["yes", "designated", "destination", "permissive", "delivery", "customers"]);

function parseMaxspeed(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const zones: Record<string, number> = { "ES:urban": 50, "ES:rural": 90, "ES:motorway": 120, "ES:trunk": 100, "ES:zone30": 30 };
  if (value in zones) return zones[value];
  const m = /^(\d+)\s*(mph)?$/.exec(value.trim());
  if (!m) return undefined;
  const n = Number(m[1]);
  return m[2] ? n * 1.609 : n;
}

interface WayRule {
  speed: number;
  /** 0 = doble sentido, 1 = solo en el sentido de la vía, -1 = solo en el contrario. */
  dir: 0 | 1 | -1;
  /** Nombre para las indicaciones: el de la calle, o la referencia en autovías ("SE-30"). */
  name: string;
  /** Tipo de vía y marcas (ver segFlags en format.ts). */
  flags: number;
}

/**
 * Nombre que se dice al conducir: en autovías, la referencia ("SE-30"); en los ramales de
 * salida, lo que ponen los carteles ("Dos Hermanas, Montequinto").
 */
function wayName(tags: Map<string, string>, hw: string): string {
  const name = tags.get("name")?.trim();
  const ref = tags.get("ref")?.trim().replace(/;/g, " / ");
  if (hw === "motorway" || hw === "trunk") return ref || name || "";
  if (hw.endsWith("_link")) {
    const dest = (tags.get("destination") ?? tags.get("destination:ref"))?.trim().replace(/\s*;\s*/g, ", ");
    return dest || name || ref || "";
  }
  return name || ref || "";
}

function wayRule(tags: Map<string, string>): WayRule | null {
  const hw = tags.get("highway");
  if (!hw || !(hw in DEFAULT_SPEED)) return null;
  if (tags.get("area") === "yes") return null;
  if (tags.get("service") === "emergency_access") return null;

  // El permiso más concreto manda: motorcar > motor_vehicle > vehicle > access.
  for (const key of ["motorcar", "motor_vehicle", "vehicle", "access"]) {
    const v = tags.get(key);
    if (v === undefined) continue;
    if (YES_ACCESS_VALUES.has(v)) break;
    if (NO_ACCESS_VALUES.has(v)) return null;
    break;
  }

  const max = parseMaxspeed(tags.get("maxspeed"));
  // En ciudad (≤50) se va bastante por debajo del límite; en carretera, algo por debajo.
  const speed = Math.max(5, max ? max * (max <= 50 ? 0.6 : 0.8) : DEFAULT_SPEED[hw]);

  const ow = tags.get("oneway");
  if (ow === "reversible" || ow === "alternating") return null; // sentido variable: mejor no usarla
  const junction = tags.get("junction");
  const roundabout = junction === "roundabout" || junction === "circular";
  let dir: 0 | 1 | -1 = 0;
  if (ow === "yes" || ow === "1" || ow === "true") dir = 1;
  else if (ow === "-1" || ow === "reverse") dir = -1;
  else if (ow !== "no") {
    // Sentido único implícito: rotondas, autovías y sus enlaces.
    if (roundabout || hw === "motorway" || hw === "motorway_link") dir = 1;
  }

  const flags = ROAD_CLASSES.indexOf(hw as (typeof ROAD_CLASSES)[number]) | (roundabout ? FLAG_ROUNDABOUT : 0);
  return { speed, dir, name: wayName(tags, hw), flags };
}

// ---------------------------------------------------------------- reglas a pie y en bici

/** Tipo de vía para las indicaciones: las que no son de coche se guardan como peatonal o como camino. */
function activeFlags(hw: string, roundabout: boolean): number {
  const cls = hw === "pedestrian" ? "living_street" : (ROAD_CLASSES as readonly string[]).includes(hw) ? hw : "path";
  return ROAD_CLASSES.indexOf(cls as (typeof ROAD_CLASSES)[number]) | (roundabout ? FLAG_ROUNDABOUT : 0);
}

const NO_VALUES = new Set(["no", "private", "use_sidepath", "agricultural", "forestry", "emergency", "military"]);
const YES_VALUES = new Set(["yes", "designated", "permissive", "official", "destination", "customers", "delivery"]);

/** Velocidad andando (km/h) por tipo de vía; las vías con coches cuentan algo más lentas para preferir aceras y calles peatonales. */
const WALK_SPEED: Record<string, number> = {
  footway: 4.8,
  pedestrian: 4.8,
  path: 4.6,
  steps: 2.5,
  living_street: 4.8,
  residential: 4.7,
  service: 4.6,
  unclassified: 4.5,
  road: 4.5,
  tertiary: 4.5,
  tertiary_link: 4.5,
  secondary: 4.4,
  secondary_link: 4.4,
  primary: 4.3,
  primary_link: 4.3,
  cycleway: 4.0,
  trunk: 4.2,
  trunk_link: 4.2,
};

/** A pie: cualquier calle con acera o peatonal, en los dos sentidos. Nunca autovías. */
function footRule(tags: Map<string, string>): WayRule | null {
  const hw = tags.get("highway");
  if (!hw || !(hw in WALK_SPEED)) return null;
  // De una zona peatonal dibujada como superficie (plaza) se usa el borde.
  if (tags.get("area") === "yes" && hw !== "pedestrian" && hw !== "footway") return null;
  const foot = tags.get("foot");
  if (foot !== undefined && NO_VALUES.has(foot)) return null;
  if (foot === undefined || !YES_VALUES.has(foot)) {
    const access = tags.get("access");
    if (access !== undefined && NO_VALUES.has(access)) return null;
    // Carreteras rápidas: solo si tienen acera.
    if (hw === "trunk" || hw === "trunk_link") {
      const sidewalk = tags.get("sidewalk") ?? tags.get("sidewalk:both") ?? tags.get("sidewalk:right") ?? tags.get("sidewalk:left");
      if (!sidewalk || sidewalk === "no" || sidewalk === "none") return null;
    }
    if (tags.get("motorroad") === "yes") return null;
  }
  return { speed: WALK_SPEED[hw], dir: 0, name: tags.get("name")?.trim() ?? "", flags: activeFlags(hw, false) };
}

/** Velocidad en bici o patín (km/h); en avenidas sin carril bici se cuenta más lento para preferir carriles y calles tranquilas. */
const RIDE_SPEED: Record<string, number> = {
  cycleway: 16,
  residential: 14,
  living_street: 10,
  unclassified: 14,
  road: 12,
  tertiary: 14,
  tertiary_link: 13,
  secondary: 12.5,
  secondary_link: 12,
  primary: 11,
  primary_link: 11,
  service: 11,
  path: 10,
  trunk: 11,
  trunk_link: 11,
};
/** Por donde no se puede ir montado se va con la bici de la mano (por las calles peatonales, montado pero despacio). */
const PUSH_SPEED: Record<string, number> = { pedestrian: 8, footway: 4.5, path: 4.5, steps: 1.5 };
/** Acera bici o senda compartida: montado, pero despacio. */
const SHARED_SPEED = 12;

/** Bici y patín: calles, carriles bici y sendas; respeta los sentidos salvo donde la bici puede ir a contramano. */
function bikeRule(tags: Map<string, string>): WayRule | null {
  const hw = tags.get("highway");
  if (!hw || (!(hw in RIDE_SPEED) && !(hw in PUSH_SPEED))) return null;
  const pushable = hw in PUSH_SPEED;
  if (tags.get("area") === "yes" && hw !== "pedestrian" && hw !== "footway") return null;
  const bicycle = tags.get("bicycle");
  const allowed = bicycle !== undefined && YES_VALUES.has(bicycle);
  const banned = bicycle !== undefined && (NO_VALUES.has(bicycle) || bicycle === "dismount");

  let speed: number;
  if (pushable && hw !== "path") {
    // Aceras, peatonales y escaleras: de la mano, salvo que estén señalizadas para bicis.
    speed = allowed && hw !== "steps" ? SHARED_SPEED : PUSH_SPEED[hw];
  } else if (hw === "path") {
    speed = banned ? PUSH_SPEED.path : RIDE_SPEED.path;
  } else {
    if (banned) return null;
    if ((hw === "trunk" || hw === "trunk_link") && !allowed) return null;
    if (tags.get("motorroad") === "yes" && !allowed) return null;
    speed = RIDE_SPEED[hw];
    // Con carril bici en la propia calle se va como por un carril bici.
    const lane = tags.get("cycleway") ?? tags.get("cycleway:both") ?? tags.get("cycleway:right") ?? tags.get("cycleway:left");
    if (lane && lane !== "no" && lane !== "none" && lane !== "separate") speed = Math.max(speed, 15);
  }
  if (!allowed) {
    for (const key of ["vehicle", "access"]) {
      const v = tags.get(key);
      if (v === undefined) continue;
      if (NO_VALUES.has(v)) {
        if (!pushable) return null; // calle cerrada a vehículos
        if (key === "access") return null; // paso privado: tampoco andando
      }
      break;
    }
  }

  const junction = tags.get("junction");
  const roundabout = junction === "roundabout" || junction === "circular";
  let dir: 0 | 1 | -1 = 0;
  // De la mano o por una calle peatonal se va como un peatón: sin sentidos.
  const riding = hw === "path" ? !banned : !pushable || (allowed && hw !== "steps" && hw !== "pedestrian");
  if (riding) {
    const ow = tags.get("oneway:bicycle") ?? tags.get("oneway");
    if (ow === "yes" || ow === "1" || ow === "true") dir = 1;
    else if (ow === "-1" || ow === "reverse") dir = -1;
    else if (ow !== "no" && roundabout) dir = 1;
    // Carril bici a contramano en una calle de sentido único.
    const contraflow = [tags.get("cycleway"), tags.get("cycleway:left"), tags.get("cycleway:right"), tags.get("cycleway:both")].some((v) => v?.startsWith("opposite"));
    if (dir !== 0 && tags.get("oneway:bicycle") === undefined && contraflow) dir = 0;
  }
  return { speed, dir, name: tags.get("name")?.trim() ?? "", flags: activeFlags(hw, roundabout && riding && !pushable) };
}

const ruleFor = profile === "foot" ? footRule : profile === "bike" ? bikeRule : wayRule;

// ---------------------------------------------------------------- lectura del .osm.pbf

const file = readFileSync(input);
log(`Leyendo ${input} (${(file.length / 1e6).toFixed(0)} MB)`);

// Paso 1: vías
const wayRefStart = new Vec((n) => new Uint32Array(n));
const wayDir = new Vec((n) => new Int8Array(n));
const waySpeed = new Vec((n) => new Float32Array(n));
const refs = new Vec((n) => new Float64Array(n));
const wayNameId = new Vec((n) => new Uint32Array(n));
const wayFlags = new Vec((n) => new Uint8Array(n));
const nameIds = new Map<string, number>([["", 0]]);
const nameId = (name: string) => {
  let id = nameIds.get(name);
  if (id === undefined) nameIds.set(name, (id = nameIds.size));
  return id;
};

for (const data of osmDataBlocks(file)) {
  const block = readBlock(data);
  const { pbf, strings } = block;
  forEachGroupItem(block, 3, (end) => {
    const keys: number[] = [];
    const vals: number[] = [];
    let rule: WayRule | null | undefined;
    while (pbf.pos < end) {
      const key = pbf.readVarint();
      const tag = key >> 3;
      if (tag === 2) pbf.readPackedVarint(keys);
      else if (tag === 3) pbf.readPackedVarint(vals);
      else if (tag === 8) {
        if (rule === undefined) {
          const tags = new Map<string, string>();
          for (let i = 0; i < keys.length; i++) tags.set(strings[keys[i]], strings[vals[i]]);
          rule = ruleFor(tags);
        }
        if (!rule) {
          pbf.skip(key & 7);
          continue;
        }
        const ids: number[] = [];
        pbf.readPackedSVarint(ids);
        if (ids.length < 2) continue;
        wayRefStart.push(refs.length);
        wayDir.push(rule.dir);
        waySpeed.push(rule.speed);
        wayNameId.push(nameId(rule.name));
        wayFlags.push(rule.flags);
        let id = 0;
        for (const d of ids) {
          id += d;
          refs.push(id);
        }
      } else pbf.skip(key & 7);
    }
  });
}
wayRefStart.push(refs.length);
const wayCount = wayRefStart.length - 1;
log(`${wayCount.toLocaleString("es")} vías ${profile === "foot" ? "para ir a pie" : profile === "bike" ? "para bici" : "para coche"}, ${refs.length.toLocaleString("es")} referencias a nodos`);

// Paso 2: coordenadas de los nodos usados
const uniq = Float64Array.from(refs.trimmed()).sort();
let n = 0;
for (let i = 0; i < uniq.length; i++) if (i === 0 || uniq[i] !== uniq[i - 1]) uniq[n++] = uniq[i];
const nodeIds = uniq.subarray(0, n);
const MISSING = 0x7fffffff;
const nodeLat = new Int32Array(n).fill(MISSING);
const nodeLng = new Int32Array(n).fill(MISSING);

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

let found = 0;
for (const data of osmDataBlocks(file)) {
  const block = readBlock(data);
  const { pbf, granularity, latOffset, lonOffset } = block;
  forEachGroupItem(block, 2, (end) => {
    const ids: number[] = [];
    const lats: number[] = [];
    const lons: number[] = [];
    while (pbf.pos < end) {
      const key = pbf.readVarint();
      const tag = key >> 3;
      if (tag === 1) pbf.readPackedSVarint(ids);
      else if (tag === 8) pbf.readPackedSVarint(lats);
      else if (tag === 9) pbf.readPackedSVarint(lons);
      else pbf.skip(key & 7);
    }
    let id = 0;
    let lat = 0;
    let lon = 0;
    let ptr = 0;
    let prevId = -Infinity;
    for (let i = 0; i < ids.length; i++) {
      id += ids[i];
      lat += lats[i];
      lon += lons[i];
      if (id < prevId) ptr = 0; // archivo sin ordenar: volvemos a buscar desde el principio
      prevId = id;
      if (ptr === 0 || nodeIds[ptr - 1] >= id) ptr = lowerBound(nodeIds, id);
      while (ptr < n && nodeIds[ptr] < id) ptr++;
      if (ptr < n && nodeIds[ptr] === id) {
        // nanogrados → microgrados
        nodeLat[ptr] = Math.round((latOffset + granularity * lat) / 1000);
        nodeLng[ptr] = Math.round((lonOffset + granularity * lon) / 1000);
        found++;
      }
    }
  });
}
log(`${n.toLocaleString("es")} nodos distintos, ${found.toLocaleString("es")} con coordenadas`);

// Paso 3: recorte, cruces y tramos
const refsArr = refs.trimmed();
const refIdx = new Uint32Array(refsArr.length);
for (let i = 0; i < refsArr.length; i++) refIdx[i] = lowerBound(nodeIds, refsArr[i]);

const [minLng, minLat, maxLng, maxLat] = BBOX.map((d) => Math.round(d * 1e6));
const inside = (k: number) =>
  nodeLat[k] !== MISSING && nodeLat[k] >= minLat && nodeLat[k] <= maxLat && nodeLng[k] >= minLng && nodeLng[k] <= maxLng;

const starts = wayRefStart.trimmed();
const keptWay = new Uint8Array(wayCount);
const usage = new Uint8Array(n);
const forcedVertex = new Uint8Array(n);
for (let w = 0; w < wayCount; w++) {
  let any = false;
  for (let i = starts[w]; i < starts[w + 1] && !any; i++) any = inside(refIdx[i]);
  if (!any) continue;
  keptWay[w] = 1;
  forcedVertex[refIdx[starts[w]]] = 1;
  forcedVertex[refIdx[starts[w + 1] - 1]] = 1;
  for (let i = starts[w]; i < starts[w + 1]; i++) {
    const k = refIdx[i];
    if (usage[k] < 255) usage[k]++;
    if (nodeLat[k] === MISSING) {
      if (i > starts[w]) forcedVertex[refIdx[i - 1]] = 1;
      if (i + 1 < starts[w + 1]) forcedVertex[refIdx[i + 1]] = 1;
    }
  }
}

const isVertex = (k: number) => nodeLat[k] !== MISSING && (usage[k] >= 2 || forcedVertex[k] === 1);
const vertexOfNode = new Int32Array(n).fill(-1);
const vLat = new Vec((m) => new Float64Array(m));
const vLng = new Vec((m) => new Float64Array(m));
const vertexId = (k: number) => {
  if (vertexOfNode[k] < 0) {
    vertexOfNode[k] = vLat.length;
    vLat.push(nodeLat[k]);
    vLng.push(nodeLng[k]);
  }
  return vertexOfNode[k];
};

/** Distancia en metros entre dos puntos en microgrados. */
function meters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371008.8;
  const toRad = Math.PI / 180e6;
  const dLat = (lat2 - lat1) * toRad;
  const dLng = (lng2 - lng1) * toRad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Douglas-Peucker sobre puntos en microgrados; devuelve los índices intermedios que se conservan. */
function simplify(lats: number[], lngs: number[], tolM: number): number[] {
  const keep = new Uint8Array(lats.length);
  keep[0] = keep[lats.length - 1] = 1;
  const cos = Math.cos((lats[0] * Math.PI) / 180e6);
  const kx = 0.111319 * cos; // metros por microgrado de longitud
  const ky = 0.110574; // metros por microgrado de latitud
  const stack: [number, number][] = [[0, lats.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const ax = lngs[a] * kx;
    const ay = lats[a] * ky;
    const dx = lngs[b] * kx - ax;
    const dy = lats[b] * ky - ay;
    const len2 = dx * dx + dy * dy;
    let worst = -1;
    let worstD = tolM;
    for (let i = a + 1; i < b; i++) {
      const px = lngs[i] * kx - ax;
      const py = lats[i] * ky - ay;
      const t = len2 > 0 ? Math.max(0, Math.min(1, (px * dx + py * dy) / len2)) : 0;
      const d = Math.hypot(px - t * dx, py - t * dy);
      if (d > worstD) {
        worstD = d;
        worst = i;
      }
    }
    if (worst >= 0) {
      keep[worst] = 1;
      stack.push([a, worst], [worst, b]);
    }
  }
  const out: number[] = [];
  for (let i = 1; i < lats.length - 1; i++) if (keep[i]) out.push(i);
  return out;
}

const sFrom = new Vec((m) => new Uint32Array(m));
const sTo = new Vec((m) => new Uint32Array(m));
const sFwd = new Vec((m) => new Uint32Array(m));
const sBwd = new Vec((m) => new Uint32Array(m));
const sGeomStart = new Vec((m) => new Uint32Array(m));
const gLat = new Vec((m) => new Float64Array(m));
const gLng = new Vec((m) => new Float64Array(m));
const sName = new Vec((m) => new Uint32Array(m));
const sFlags = new Vec((m) => new Uint8Array(m));
let clamped = 0;
let selfLoops = 0;

function emit(nodes: number[], speedKmh: number, dir: number, name: number, flags: number) {
  const a = vertexId(nodes[0]);
  const b = vertexId(nodes[nodes.length - 1]);
  if (a === b) {
    selfLoops++;
    return;
  }
  const lats = nodes.map((k) => nodeLat[k]);
  const lngs = nodes.map((k) => nodeLng[k]);
  let len = 0;
  for (let i = 1; i < nodes.length; i++) len += meters(lats[i - 1], lngs[i - 1], lats[i], lngs[i]);
  let ds = Math.max(1, Math.round((len / (speedKmh / 3.6)) * 10));
  if (ds > MAX_SEGMENT_TIME) {
    ds = MAX_SEGMENT_TIME;
    clamped++;
  }
  sFrom.push(a);
  sTo.push(b);
  sFwd.push(dir >= 0 ? ds : NO_ACCESS);
  sBwd.push(dir <= 0 ? ds : NO_ACCESS);
  sName.push(name);
  sFlags.push(flags);
  sGeomStart.push(gLat.length);
  for (const i of simplify(lats, lngs, SIMPLIFY_M)) {
    gLat.push(lats[i]);
    gLng.push(lngs[i]);
  }
}

for (let w = 0; w < wayCount; w++) {
  if (!keptWay[w]) continue;
  let piece: number[] = [];
  for (let i = starts[w]; i < starts[w + 1]; i++) {
    const k = refIdx[i];
    if (nodeLat[k] === MISSING) {
      piece = [];
      continue;
    }
    piece.push(k);
    if (isVertex(k) && piece.length > 1) {
      emit(piece, waySpeed.data[w], wayDir.data[w], wayNameId.data[w], wayFlags.data[w]);
      piece = [k];
    } else if (piece.length === 1 && !isVertex(k)) {
      piece = []; // no debería pasar: todo tramo empieza en un vértice
    }
  }
}
sGeomStart.push(gLat.length);
const S0 = sFrom.length;
const V0 = vLat.length;
log(`${V0.toLocaleString("es")} cruces y ${S0.toLocaleString("es")} tramos (descartados ${selfLoops} bucles, ${clamped} tiempos recortados)`);

// Paso 4: componente fuertemente conectada que contiene el punto semilla
function adjacency(forward: boolean) {
  const first = new Uint32Array(V0 + 1);
  const from = sFrom.data;
  const to = sTo.data;
  const fwd = sFwd.data;
  const bwd = sBwd.data;
  const addEdge = (cb: (u: number, v: number) => void) => {
    const arc = (u: number, v: number) => (forward ? cb(u, v) : cb(v, u));
    for (let s = 0; s < S0; s++) {
      if (fwd[s] !== NO_ACCESS) arc(from[s], to[s]);
      if (bwd[s] !== NO_ACCESS) arc(to[s], from[s]);
    }
  };
  addEdge((u) => first[u + 1]++);
  for (let v = 0; v < V0; v++) first[v + 1] += first[v];
  const fill = first.slice(0, V0);
  const target = new Uint32Array(first[V0]);
  addEdge((u, v) => {
    target[fill[u]++] = v;
  });
  return { first, target };
}

function reach(adj: { first: Uint32Array; target: Uint32Array }, seed: number): Uint8Array {
  const seen = new Uint8Array(V0);
  const queue = new Uint32Array(V0);
  let head = 0;
  let tail = 0;
  queue[tail++] = seed;
  seen[seed] = 1;
  while (head < tail) {
    const u = queue[head++];
    for (let e = adj.first[u]; e < adj.first[u + 1]; e++) {
      const v = adj.target[e];
      if (!seen[v]) {
        seen[v] = 1;
        queue[tail++] = v;
      }
    }
  }
  return seen;
}

let seed = 0;
let seedD = Infinity;
for (let v = 0; v < V0; v++) {
  const d = meters(vLat.data[v], vLng.data[v], SEED.lat * 1e6, SEED.lng * 1e6);
  if (d < seedD) {
    seedD = d;
    seed = v;
  }
}
const fwdReach = reach(adjacency(true), seed);
const bwdReach = reach(adjacency(false), seed);

// Paso 5: orden espacial (curva Z) para que los vértices cercanos tengan índices cercanos
const keptVertices: number[] = [];
for (let v = 0; v < V0; v++) if (fwdReach[v] && bwdReach[v]) keptVertices.push(v);

function morton(v: number): number {
  const x = Math.max(0, Math.min(65535, Math.round(((vLng.data[v] - minLng) / (maxLng - minLng)) * 65535)));
  const y = Math.max(0, Math.min(65535, Math.round(((vLat.data[v] - minLat) / (maxLat - minLat)) * 65535)));
  let code = 0;
  for (let bit = 15; bit >= 0; bit--) code = code * 4 + (((y >> bit) & 1) << 1) + ((x >> bit) & 1);
  return code;
}
const codes = new Float64Array(V0);
for (const v of keptVertices) codes[v] = morton(v);
keptVertices.sort((a, b) => codes[a] - codes[b]);
const newId = new Int32Array(V0).fill(-1);
keptVertices.forEach((v, i) => (newId[v] = i));
const V = keptVertices.length;

const keptSegments: number[] = [];
for (let s = 0; s < S0; s++) if (newId[sFrom.data[s]] >= 0 && newId[sTo.data[s]] >= 0) keptSegments.push(s);
keptSegments.sort((a, b) => newId[sFrom.data[a]] - newId[sFrom.data[b]] || newId[sTo.data[a]] - newId[sTo.data[b]]);
const S = keptSegments.length;

const vertexCoords = new Int32Array(2 * V);
keptVertices.forEach((v, i) => {
  vertexCoords[2 * i] = vLat.data[v];
  vertexCoords[2 * i + 1] = vLng.data[v];
});
const segFrom = new Uint32Array(S);
const segTo = new Uint32Array(S);
const segFwd = new Uint16Array(S);
const segBwd = new Uint16Array(S);
const geomStart = new Uint32Array(S + 1);
let G = 0;
for (const s of keptSegments) G += sGeomStart.data[s + 1] - sGeomStart.data[s];
const geomCoords = new Int32Array(2 * G);
// Nombres numerados por orden de aparición: tramos vecinos suelen compartir calle y la diferencia es 0.
const allNames = [...nameIds.keys()];
const finalNameId = new Int32Array(allNames.length).fill(-1);
finalNameId[0] = 0;
const names = [""];
const segName = new Uint32Array(S);
const segFlags = new Uint8Array(S);
let g = 0;
keptSegments.forEach((s, i) => {
  segFrom[i] = newId[sFrom.data[s]];
  segTo[i] = newId[sTo.data[s]];
  segFwd[i] = sFwd.data[s];
  segBwd[i] = sBwd.data[s];
  const nm = sName.data[s];
  if (finalNameId[nm] < 0) {
    finalNameId[nm] = names.length;
    names.push(allNames[nm]);
  }
  segName[i] = finalNameId[nm];
  segFlags[i] = sFlags.data[s];
  geomStart[i] = g;
  for (let k = sGeomStart.data[s]; k < sGeomStart.data[s + 1]; k++) {
    geomCoords[2 * g] = gLat.data[k];
    geomCoords[2 * g + 1] = gLng.data[k];
    g++;
  }
});
geomStart[S] = g;

const graph: RoadGraph = {
  vertexCount: V,
  segmentCount: S,
  vertexCoords,
  segFrom,
  segTo,
  segFwd,
  segBwd,
  geomStart,
  geomCoords,
  bbox: BBOX,
  names,
  segName,
  segFlags,
};
const named = segName.reduce((acc, id) => acc + (id ? 1 : 0), 0);
const roundabouts = segFlags.reduce((acc, f) => acc + (f & FLAG_ROUNDABOUT ? 1 : 0), 0);
log(`${names.length.toLocaleString("es")} nombres de calle; ${((named / S) * 100).toFixed(1)} % de tramos con nombre, ${roundabouts.toLocaleString("es")} tramos de rotonda`);
const raw = encodeGraph(graph);
const gz = gzipSync(raw, { level: 9 });
writeFileSync(output, gz);
log(
  `Red conectada: ${V.toLocaleString("es")} vértices (${((V / V0) * 100).toFixed(1)} %), ${S.toLocaleString("es")} tramos, ` +
    `${G.toLocaleString("es")} puntos de forma. Archivo: ${(raw.length / 1e6).toFixed(1)} MB → ${(gz.length / 1e6).toFixed(1)} MB comprimido en ${output}`,
);
