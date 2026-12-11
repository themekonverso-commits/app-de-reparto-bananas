/**
 * Imprime las indicaciones giro a giro de unas rutas reales, para revisarlas a ojo.
 *
 *   node scripts/check-nav.ts public/maps/sevilla-graph.bin.gz
 */

import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { decodeGraph } from "../src/lib/graph/format.ts";
import { RoadRouter } from "../src/lib/graph/router.ts";
import { buildRoute, formatDistance, stepText } from "../src/lib/nav/steps.ts";

const [file] = process.argv.slice(2);
if (!file) {
  console.error("Uso: node scripts/check-nav.ts <grafo.bin.gz>");
  process.exit(1);
}
const router = new RoadRouter(decodeGraph(gunzipSync(readFileSync(file))));

const P = {
  plazaNueva: { lat: 37.389, lng: -5.9956 },
  setas: { lat: 37.3934, lng: -5.9918 },
  santaJusta: { lat: 37.392, lng: -5.975 },
  triana: { lat: 37.3858, lng: -6.003 },
  betis: { lat: 37.3565, lng: -5.9817 },
  dosHermanas: { lat: 37.2835, lng: -5.9209 },
  plazaEspana: { lat: 37.3772, lng: -5.9869 },
};

const trips: [keyof typeof P, keyof typeof P][] = [
  ["plazaNueva", "setas"],
  ["setas", "santaJusta"],
  ["plazaNueva", "triana"],
  ["plazaEspana", "betis"],
  ["betis", "dosHermanas"],
];

for (const [a, b] of trips) {
  const sa = router.snap(P[a]);
  const sb = router.snap(P[b]);
  const path = sa && sb ? router.path(sa, sb) : null;
  if (!path) {
    console.log(`\n${a} → ${b}: sin ruta`);
    continue;
  }
  const r = buildRoute(path, P[b]);
  console.log(`\n${a} → ${b}: ${formatDistance(r.meters)}, ${Math.round(r.seconds / 60)} min, ${r.steps.length} indicaciones`);
  for (const s of r.steps) console.log(`  ${formatDistance(s.at).padStart(7)}  ${stepText(s)}`);
}
