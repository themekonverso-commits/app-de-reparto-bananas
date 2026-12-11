/**
 * Construye public/maps/sevilla-speed.json (límites de velocidad y radares) a partir de dos
 * respuestas de Overpass (OpenStreetMap) de la provincia de Sevilla:
 *
 *   radares:  [out:json];(node["highway"="speed_camera"](bbox);relation["enforcement"="maxspeed"](bbox););out body;>;out skel qt;
 *   límites:  [out:json];way["highway"~"…"]["maxspeed"](bbox);out tags geom qt;
 *
 *   node scripts/build-speed.ts <radares.json> <limites.json> public/maps/sevilla-speed.json.gz
 */

import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

type El = {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  tags?: Record<string, string>;
  members?: { type: string; ref: number; role: string }[];
  geometry?: { lat: number; lon: number }[];
};

const [camerasPath, limitsPath, outPath] = process.argv.slice(2);
if (!camerasPath || !limitsPath || !outPath) {
  console.error("Uso: node scripts/build-speed.ts <radares.json> <limites.json> <salida.json>");
  process.exit(1);
}

const read = (p: string) => (JSON.parse(readFileSync(p, "utf8")) as { elements: El[] }).elements;
const q = (v: number) => Math.round(v * 1e5);

function parseMaxspeed(value: string | undefined): number {
  if (!value) return 0;
  const zones: Record<string, number> = { "ES:urban": 50, "ES:rural": 90, "ES:motorway": 120, "ES:trunk": 100, "ES:zone30": 30, "ES:zone20": 20 };
  if (value in zones) return zones[value];
  const m = /^(\d+)\s*(mph)?$/.exec(value.trim());
  if (!m) return 0;
  const n = Number(m[1]);
  return Math.round(m[2] ? n * 1.609 : n);
}

function bearing(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const r = Math.PI / 180;
  const y = Math.sin((b.lon - a.lon) * r) * Math.cos(b.lat * r);
  const x = Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lon - a.lon) * r);
  return Math.round((Math.atan2(y, x) / r + 360) % 360);
}

// ---------------------------------------------------------------- radares

const cams = read(camerasPath);
const nodes = new Map<number, El>();
for (const n of cams) if (n.type === "node") if (!nodes.get(n.id)?.tags || n.tags) nodes.set(n.id, n);

/** Radar por nodo del dispositivo: el sentido sale de la relación (de «from» a «to») o de direction=. */
const radars = new Map<number, [number, number, number, number]>();
for (const r of cams.filter((e) => e.type === "relation")) {
  const role = (k: string) => nodes.get(r.members?.find((m) => m.role === k)?.ref ?? -1);
  const dev = role("device");
  const from = role("from");
  const to = role("to");
  if (!dev?.lat || !dev.lon) continue;
  const dir = from?.lat && to?.lat ? bearing(from as { lat: number; lon: number }, to as { lat: number; lon: number }) : -1;
  radars.set(dev.id, [q(dev.lat), q(dev.lon), dir, parseMaxspeed(r.tags?.maxspeed) || parseMaxspeed(dev.tags?.maxspeed)]);
}
for (const n of nodes.values()) {
  if (n.tags?.highway !== "speed_camera" || !n.lat || !n.lon) continue;
  const d = Number(n.tags.direction);
  const own: [number, number, number, number] = [q(n.lat), q(n.lon), Number.isFinite(d) && n.tags.direction !== "" ? Math.round(((d % 360) + 360) % 360) : -1, parseMaxspeed(n.tags.maxspeed)];
  const rel = radars.get(n.id);
  // La relación manda en el sentido; el límite, el que se sepa.
  radars.set(n.id, rel ? [rel[0], rel[1], rel[2] >= 0 ? rel[2] : own[2], rel[3] || own[3]] : own);
}

// ---------------------------------------------------------------- límites

const ways: number[][] = [];
let skipped = 0;
for (const w of read(limitsPath)) {
  if (w.type !== "way" || !w.geometry || w.geometry.length < 2) continue;
  const max = parseMaxspeed(w.tags?.maxspeed);
  if (!max || max > 130) {
    skipped++;
    continue;
  }
  const out = [max, q(w.geometry[0].lat), q(w.geometry[0].lon)];
  let [plat, plon] = [out[1], out[2]];
  for (const p of w.geometry.slice(1)) {
    const [lat, lon] = [q(p.lat), q(p.lon)];
    out.push(lat - plat, lon - plon);
    [plat, plon] = [lat, lon];
  }
  ways.push(out);
}

writeFileSync(outPath, gzipSync(JSON.stringify({ radars: [...radars.values()], ways }), { level: 9 }));
console.log(`${radars.size} radares, ${ways.length} vías con límite (${skipped} con límite no numérico, omitidas) → ${outPath}`);
