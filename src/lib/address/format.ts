/**
 * Formato binario del índice de direcciones ("RVA", versión 1).
 *
 * Lo escribe `scripts/build-addresses.ts` a partir de las direcciones del Catastro y lo lee la app.
 * Sin imports, para que Node pueda ejecutarlo tal cual.
 *
 * Contenido:
 *  - municipios y calles (en JSON): nombre para mostrar, municipio y cuántos portales tiene;
 *  - portales, ordenados por calle y número: número, letra, código postal y coordenadas.
 */

export const ADDRESS_MAGIC = 0x31415652; // "RVA1" en little-endian
export const ADDRESS_VERSION = 1;

export interface AddressData {
  municipalities: string[];
  /** Nombre de cada calle para mostrar ("Calle Feria"). */
  streetNames: string[];
  streetMunicipality: Uint16Array;
  /** Portales de la calle s: addrStart[s] … addrStart[s+1]. */
  addrStart: Uint32Array;
  /** Número de portal; 0 = sin número. */
  number: Uint16Array;
  /** Letra tras el número como código de carácter ("12A" → 65); 0 si no tiene. */
  suffix: Uint8Array;
  postcode: Uint16Array;
  /** Coordenadas en microgrados. */
  lat: Int32Array;
  lng: Int32Array;
}

const align4 = (n: number) => (n + 3) & ~3;

export function encodeAddresses(d: AddressData): Uint8Array {
  const S = d.streetNames.length;
  const A = d.addrStart[S];
  const json = new TextEncoder().encode(
    JSON.stringify({
      municipalities: d.municipalities,
      streets: d.streetNames.map((name, s) => [name, d.streetMunicipality[s], d.addrStart[s + 1] - d.addrStart[s]]),
    }),
  );
  const size = 16 + align4(json.length) + align4(A * 2) + align4(A) + align4(A * 2) + A * 8;
  const out = new Uint8Array(size);
  const view = new DataView(out.buffer);
  let p = 0;
  const u32 = (v: number) => {
    view.setUint32(p, v, true);
    p += 4;
  };
  u32(ADDRESS_MAGIC);
  u32(ADDRESS_VERSION);
  u32(json.length);
  u32(A);
  out.set(json, p);
  p = align4(p + json.length);
  for (let i = 0; i < A; i++, p += 2) view.setUint16(p, d.number[i], true);
  p = align4(p);
  out.set(d.suffix.subarray(0, A), p);
  p = align4(p + A);
  for (let i = 0; i < A; i++, p += 2) view.setUint16(p, d.postcode[i], true);
  p = align4(p);
  // Coordenadas como diferencia con el portal anterior: los vecinos están cerca y gzip lo aprovecha.
  let prevLat = 0;
  let prevLng = 0;
  for (let i = 0; i < A; i++, p += 8) {
    view.setInt32(p, d.lat[i] - prevLat, true);
    view.setInt32(p + 4, d.lng[i] - prevLng, true);
    prevLat = d.lat[i];
    prevLng = d.lng[i];
  }
  if (p !== size) throw new Error(`Tamaño inesperado: ${p} != ${size}`);
  return out;
}

export function decodeAddresses(bytes: Uint8Array): AddressData {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 16 || view.getUint32(0, true) !== ADDRESS_MAGIC) throw new Error("El archivo no es un índice de direcciones de banana's Reparto");
  const version = view.getUint32(4, true);
  if (version !== ADDRESS_VERSION) throw new Error(`Versión de índice no soportada: ${version}`);
  const jsonLen = view.getUint32(8, true);
  const A = view.getUint32(12, true);
  let p = 16;
  const meta = JSON.parse(new TextDecoder().decode(bytes.subarray(p, p + jsonLen))) as {
    municipalities: string[];
    streets: [string, number, number][];
  };
  p = align4(p + jsonLen);
  const S = meta.streets.length;
  const streetNames = meta.streets.map((s) => s[0]);
  const streetMunicipality = Uint16Array.from(meta.streets.map((s) => s[1]));
  const addrStart = new Uint32Array(S + 1);
  meta.streets.forEach((s, i) => (addrStart[i + 1] = addrStart[i] + s[2]));
  if (addrStart[S] !== A) throw new Error("Índice de direcciones dañado");

  const number = new Uint16Array(A);
  for (let i = 0; i < A; i++, p += 2) number[i] = view.getUint16(p, true);
  p = align4(p);
  const suffix = bytes.slice(p, p + A);
  p = align4(p + A);
  const postcode = new Uint16Array(A);
  for (let i = 0; i < A; i++, p += 2) postcode[i] = view.getUint16(p, true);
  p = align4(p);
  const lat = new Int32Array(A);
  const lng = new Int32Array(A);
  let la = 0;
  let lo = 0;
  for (let i = 0; i < A; i++, p += 8) {
    la += view.getInt32(p, true);
    lo += view.getInt32(p + 4, true);
    lat[i] = la;
    lng[i] = lo;
  }
  if (p !== bytes.byteLength) throw new Error("Índice de direcciones dañado: sobran o faltan datos");
  return { municipalities: meta.municipalities, streetNames, streetMunicipality, addrStart, number, suffix, postcode, lat, lng };
}
