/**
 * Comprueba el grafo de calles: velocidad del motor y parecido con OSRM (motor público de OpenStreetMap).
 *
 *   node scripts/check-graph.ts <grafo.bin.gz> [--osrm]
 *
 * Solo envía a OSRM las coordenadas de los puntos de prueba (monumentos de Sevilla).
 */

import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { decodeGraph } from "../src/lib/graph/format.ts";
import { RoadRouter } from "../src/lib/graph/router.ts";

const [file, flag] = process.argv.slice(2);
if (!file) throw new Error("Uso: node scripts/check-graph.ts <grafo.bin.gz> [--osrm]");

let t = performance.now();
const lap = () => {
  const ms = performance.now() - t;
  t = performance.now();
  return `${ms.toFixed(0)} ms`;
};

const graph = decodeGraph(gunzipSync(readFileSync(file)));
console.log(`Decodificado: ${lap()} (${graph.vertexCount} vértices, ${graph.segmentCount} tramos)`);
const router = new RoadRouter(graph);
console.log(`Motor listo: ${lap()}`);

// Puntos de prueba: monumentos de Sevilla (coordenadas aproximadas).
const places = [
  { label: "Plaza Nueva", location: { lat: 37.389, lng: -5.9956 } },
  { label: "Catedral", location: { lat: 37.3858, lng: -5.9931 } },
  { label: "Plaza de España", location: { lat: 37.3772, lng: -5.9869 } },
  { label: "Torre del Oro", location: { lat: 37.3824, lng: -5.9964 } },
  { label: "Setas de Sevilla", location: { lat: 37.3933, lng: -5.9917 } },
  { label: "Alameda de Hércules", location: { lat: 37.3995, lng: -5.9937 } },
  { label: "Mercado de Triana", location: { lat: 37.3863, lng: -6.0028 } },
  { label: "Basílica de la Macarena", location: { lat: 37.403, lng: -5.9895 } },
  { label: "Isla Mágica", location: { lat: 37.406, lng: -6.0042 } },
];
const snaps = places.map((p) => router.snap(p.location));
console.log(`Ajuste a calles: ${lap()}`);
places.forEach((p, i) => console.log(`  ${p.label.padEnd(28)} a ${snaps[i]!.distance.toFixed(0).padStart(4)} m de la calle`));

const m = router.matrix(snaps.map((s) => s!));
console.log(`Matriz ${places.length}×${places.length}: ${lap()}`);

// Rendimiento con 51 puntos repartidos por el área metropolitana.
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const many = Array.from({ length: 51 }, () => router.snap({ lat: 37.33 + rnd() * 0.14, lng: -6.08 + rnd() * 0.22 })!);
lap();
const big = router.matrix(many);
const unreachable = big.flat().filter((x) => x === null).length;
console.log(`Matriz 51×51 (área metropolitana): ${lap()}, sin conexión: ${unreachable}`);

if (flag === "--osrm") {
  console.log("\nComparación con OSRM (distancia y tiempo; OSRM no cuenta semáforos ni atascos):");
  const pairs: [number, number][] = [];
  for (let i = 0; i < places.length - 1; i++) pairs.push([i, i + 1]);
  pairs.push([0, places.length - 1], [1, 5]);
  let sumRatioD = 0;
  for (const [i, j] of pairs) {
    const a = places[i].location;
    const b = places[j].location;
    const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=false`);
    const route = (await res.json()).routes?.[0];
    const ours = router.path(snaps[i]!, snaps[j]!)!;
    const ratio = ours.meters / route.distance;
    sumRatioD += ratio;
    console.log(
      `  ${places[i].label.slice(0, 18).padEnd(18)} → ${places[j].label.slice(0, 18).padEnd(18)} ` +
        `nuestro ${(ours.meters / 1000).toFixed(2)} km ${(ours.seconds / 60).toFixed(1)} min | ` +
        `OSRM ${(route.distance / 1000).toFixed(2)} km ${(route.duration / 60).toFixed(1)} min | distancia ×${ratio.toFixed(2)}`,
    );
    await new Promise((r) => setTimeout(r, 1100)); // el servidor de demostración pide ~1 petición por segundo
  }
  console.log(`  Media distancia nuestra / OSRM: ×${(sumRatioD / pairs.length).toFixed(2)}`);
}
console.log(`\nEjemplo: Salida → ${places[1].label}: ${((m[0][1] ?? NaN) / 60).toFixed(1)} min`);
