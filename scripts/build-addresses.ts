/**
 * Construye el índice de direcciones de banana's Reparto a partir del servicio INSPIRE de Direcciones del Catastro
 * (un .zip por municipio: https://www.catastro.hacienda.gob.es/INSPIRE/Addresses/41/ES.SDGC.ad.atom_41.xml).
 *
 *   node scripts/build-addresses.ts <carpeta-con-los-zip> <salida.bin.gz>
 *
 * Fuente: Dirección General del Catastro. Uso libre citando la fuente.
 */

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { encodeAddresses, type AddressData } from "../src/lib/address/format.ts";
import { streetDisplayName, titleCase } from "../src/lib/address/names.ts";
import { utmToLatLng } from "./lib/utm.ts";
import { readZip } from "./lib/zip.ts";

const [inputDir, output] = process.argv.slice(2);
if (!inputDir || !output) {
  console.error("Uso: node scripts/build-addresses.ts <carpeta-con-los-zip> <salida.bin.gz>");
  process.exit(1);
}
const t0 = performance.now();
const log = (msg: string) => console.log(`[${((performance.now() - t0) / 1000).toFixed(1)} s] ${msg}`);

// ---------------------------------------------------------------- lectura de los GML

const between = (s: string, from: number, open: string, close: string): string | null => {
  const i = s.indexOf(open, from);
  if (i < 0) return null;
  const j = s.indexOf(close, i + open.length);
  return j < 0 ? null : s.slice(i + open.length, j);
};

interface RawAddress {
  street: number;
  number: number;
  suffix: number;
  postcode: number;
  lat: number;
  lng: number;
  entrance: boolean;
}

const municipalities: string[] = [];
const streetNames: string[] = [];
const streetMuni: number[] = [];
const addresses: RawAddress[] = [];
const unparsed = new Map<string, number>();
let outsideZone = 0;

const files = readdirSync(inputDir)
  .filter((f) => f.toLowerCase().endsWith(".zip"))
  .sort();
for (const file of files) {
  const gmlEntry = readZip(readFileSync(join(inputDir, file))).find((e) => e.name.toLowerCase().endsWith(".gml") && !e.name.includes(".MD."));
  if (!gmlEntry) throw new Error(`No hay GML en ${file}`);
  const gml = gmlEntry.read().toString("latin1");

  const muniIndex = municipalities.length;
  const auStart = gml.indexOf("<AD:AdminUnitName ");
  municipalities.push(titleCase(between(gml, auStart, "<GN:text>", "</GN:text>") ?? file));

  // Calles: id → índice global
  const streetOf = new Map<string, number>();
  for (let i = gml.indexOf("<AD:ThoroughfareName "); i >= 0; i = gml.indexOf("<AD:ThoroughfareName ", i + 1)) {
    const id = between(gml, i, 'gml:id="', '"')!;
    const name = between(gml, i, "<GN:text>", "</GN:text>") ?? "";
    streetOf.set(id, streetNames.length);
    streetNames.push(streetDisplayName(name));
    streetMuni.push(muniIndex);
  }

  // Códigos postales: id → número
  const postcodeOf = new Map<string, number>();
  for (let i = gml.indexOf("<AD:PostalDescriptor "); i >= 0; i = gml.indexOf("<AD:PostalDescriptor ", i + 1)) {
    postcodeOf.set(between(gml, i, 'gml:id="', '"')!, Number(between(gml, i, "<AD:postCode>", "</AD:postCode>")) || 0);
  }

  for (let i = gml.indexOf("<AD:Address "); i >= 0; ) {
    const end = gml.indexOf("</AD:Address>", i);
    const block = gml.slice(i, end);
    i = gml.indexOf("<AD:Address ", end);

    const srs = between(block, 0, 'srsName="', '"') ?? "";
    const zone = srs.endsWith("25829") ? 29 : srs.endsWith("25830") ? 30 : 0;
    if (!zone) throw new Error(`Sistema de coordenadas no soportado en ${file}: ${srs}`);
    const [x, y] = (between(block, 0, "<gml:pos>", "</gml:pos>") ?? "").trim().split(/\s+/).map(Number);
    const { lat, lng } = utmToLatLng(zone, x, y);
    if (!(lat > 36 && lat < 39 && lng > -7.5 && lng < -4)) {
      outsideZone++;
      continue;
    }

    // El número está en el <AD:designator> interior (el exterior envuelve al LocatorDesignator).
    const inner = /<AD:designator>([^<]+)<\/AD:designator>/.exec(block)?.[1]?.trim() ?? "";
    let number = 0;
    let suffix = 0;
    const m = /^(\d{1,5})\s*([A-Za-z])?$/.exec(inner);
    if (m && Number(m[1]) <= 65535) {
      number = Number(m[1]);
      suffix = m[2] ? m[2].toUpperCase().charCodeAt(0) : 0;
    } else if (inner !== "S-N") {
      const shape = inner.replace(/\d/g, "9");
      unparsed.set(shape, (unparsed.get(shape) ?? 0) + 1);
      continue;
    }

    let street = -1;
    let postcode = 0;
    for (const ref of block.matchAll(/xlink:href="#([^"]+)"/g)) {
      const id = ref[1];
      if (streetOf.has(id)) street = streetOf.get(id)!;
      else if (postcodeOf.has(id)) postcode = postcodeOf.get(id)!;
    }
    if (street < 0) continue;
    addresses.push({ street, number, suffix, postcode, lat: Math.round(lat * 1e6), lng: Math.round(lng * 1e6), entrance: block.includes(">Entrance<") });
  }
}
log(`${files.length} municipios, ${streetNames.length.toLocaleString("es")} calles, ${addresses.length.toLocaleString("es")} portales leídos`);
if (outsideZone) log(`Descartados ${outsideZone} portales con coordenadas fuera de la zona`);
if (unparsed.size) log(`Números no reconocidos (descartados): ${JSON.stringify([...unparsed.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10))}`);

// ---------------------------------------------------------------- orden y duplicados

const collator = new Intl.Collator("es", { sensitivity: "base", numeric: true });
const streetOrder = streetNames
  .map((_, s) => s)
  .sort((a, b) => collator.compare(municipalities[streetMuni[a]], municipalities[streetMuni[b]]) || collator.compare(streetNames[a], streetNames[b]));
const newStreet = new Int32Array(streetNames.length).fill(-1);

addresses.sort(
  (a, b) => a.street - b.street || a.number - b.number || a.suffix - b.suffix || Number(b.entrance) - Number(a.entrance),
);
// Un mismo número puede aparecer varias veces (varias parcelas o entradas): nos quedamos con la primera, preferiendo "entrada".
const byStreet = new Map<number, RawAddress[]>();
let duplicates = 0;
for (const a of addresses) {
  const list = byStreet.get(a.street) ?? [];
  const last = list[list.length - 1];
  if (last && last.number === a.number && last.suffix === a.suffix && a.number !== 0) {
    duplicates++;
    continue;
  }
  list.push(a);
  byStreet.set(a.street, list);
}

const outStreets: number[] = [];
for (const s of streetOrder) {
  if (!byStreet.has(s)) continue; // calles sin portales
  newStreet[s] = outStreets.length;
  outStreets.push(s);
}
const S = outStreets.length;
let A = 0;
for (const s of outStreets) A += byStreet.get(s)!.length;

const data: AddressData = {
  municipalities,
  streetNames: outStreets.map((s) => streetNames[s]),
  streetMunicipality: Uint16Array.from(outStreets.map((s) => streetMuni[s])),
  addrStart: new Uint32Array(S + 1),
  number: new Uint16Array(A),
  suffix: new Uint8Array(A),
  postcode: new Uint16Array(A),
  lat: new Int32Array(A),
  lng: new Int32Array(A),
};
let k = 0;
outStreets.forEach((s, i) => {
  data.addrStart[i] = k;
  for (const a of byStreet.get(s)!) {
    data.number[k] = a.number;
    data.suffix[k] = a.suffix;
    data.postcode[k] = a.postcode;
    data.lat[k] = a.lat;
    data.lng[k] = a.lng;
    k++;
  }
});
data.addrStart[S] = k;

const raw = encodeAddresses(data);
const gz = gzipSync(raw, { level: 9 });
writeFileSync(output, gz);
log(
  `Índice: ${S.toLocaleString("es")} calles, ${A.toLocaleString("es")} portales (${duplicates.toLocaleString("es")} duplicados quitados). ` +
    `Archivo: ${(raw.length / 1e6).toFixed(1)} MB → ${(gz.length / 1e6).toFixed(1)} MB comprimido en ${output}`,
);
log(`Ejemplos: ${data.streetNames.slice(0, 3).join(" · ")} · ${municipalities.slice(0, 4).join(" · ")}`);
