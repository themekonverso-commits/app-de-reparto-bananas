// Copia el worker de MapLibre a public/ (Next.js no lo empaqueta junto a la librería).
// Se ejecuta antes de `npm run dev` y `npm run build`.
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";

const { version } = JSON.parse(readFileSync("node_modules/maplibre-gl/package.json", "utf8"));
mkdirSync("public/maplibre", { recursive: true });
copyFileSync("node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", `public/maplibre/maplibre-gl-worker-${version}.mjs`);
console.log(`Worker de MapLibre ${version} copiado a public/maplibre/`);
