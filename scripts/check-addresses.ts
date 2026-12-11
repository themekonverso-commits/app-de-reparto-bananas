/**
 * Comprueba el índice de direcciones: búsquedas de ejemplo y que los portales caen junto a una calle del grafo
 * (si la conversión de coordenadas UTM estuviera mal, quedarían a cientos de metros).
 *
 *   node scripts/check-addresses.ts <direcciones.bin.gz> <grafo.bin.gz> [consulta…]
 */

import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { decodeAddresses } from "../src/lib/address/format.ts";
import { AddressIndex } from "../src/lib/address/search.ts";
import { decodeGraph } from "../src/lib/graph/format.ts";
import { RoadRouter } from "../src/lib/graph/router.ts";

const [addrFile, graphFile, ...queries] = process.argv.slice(2);
if (!addrFile || !graphFile) throw new Error("Uso: node scripts/check-addresses.ts <direcciones.bin.gz> <grafo.bin.gz> [consulta…]");

let t = performance.now();
const lap = () => {
  const ms = performance.now() - t;
  t = performance.now();
  return `${ms.toFixed(0)} ms`;
};
const data = decodeAddresses(gunzipSync(readFileSync(addrFile)));
const index = new AddressIndex(data);
console.log(`Índice listo: ${lap()} (${data.streetNames.length} calles, ${data.number.length} portales)`);

const examples = queries.length
  ? queries
  : ["calle feria 45 sevilla", "c/ sierpes 10", "avda de la constitucion 20", "plaza nueva", "utrera", "real 5 camas", "28 de febrero", "feri 300", "san jacinto 12b", "avenida de andalucia 3 dos hermanas"];
for (const q of examples) {
  const res = index.search(q, { limit: 3 });
  console.log(`\n«${q}» (${lap()})`);
  for (const r of res) console.log(`   ${r.kind.padEnd(7)} ${r.label} · ${r.detail}${r.approximate ? " (nº aproximado)" : ""}  [${r.location.lat.toFixed(5)}, ${r.location.lng.toFixed(5)}]`);
}

// Distancia de una muestra de portales a la calle más cercana, separando municipios del huso 29 y del 30 (oeste/este de -6°).
const router = new RoadRouter(decodeGraph(gunzipSync(readFileSync(graphFile))));
const west: number[] = [];
const east: number[] = [];
for (let i = 0; i < data.number.length; i += 97) {
  const p = { lat: data.lat[i] / 1e6, lng: data.lng[i] / 1e6 };
  const snap = router.snap(p);
  if (snap) (p.lng < -6 ? west : east).push(snap.distance);
}
const pct = (arr: number[], q: number) => [...arr].sort((a, b) => a - b)[Math.floor(arr.length * q)];
for (const [name, arr] of [["oeste de -6°", west], ["este de -6°", east]] as const) {
  console.log(`\nPortales ${name}: ${arr.length} de muestra · mediana ${pct(arr, 0.5).toFixed(0)} m · 90 % a menos de ${pct(arr, 0.9).toFixed(0)} m de una calle`);
}
