/**
 * Copia del mapa en el teléfono para usarlo sin conexión.
 *
 * Se guarda en la Cache Storage del navegador (disponible también en Safari/iPhone).
 * Si cambia MAP_VERSION, la copia antigua se borra y hay que volver a descargar.
 */
export const MAP_VERSION = "20261203";
export const MAP_URL = "/maps/sevilla.pmtiles";
export const MAP_BOUNDS: [number, number, number, number] = [-6.6, 36.8, -4.6, 38.25]; // oeste, sur, este, norte

const CACHE_NAME = "reparto-map";
const cacheKey = () => `${MAP_URL}?v=${MAP_VERSION}`;

export async function getStoredMap(): Promise<File | null> {
  if (typeof caches === "undefined") return null;
  const cache = await caches.open(CACHE_NAME);
  const res = await cache.match(cacheKey());
  if (!res) return null;
  const blob = await res.blob();
  return new File([blob], "sevilla.pmtiles", { type: "application/octet-stream" });
}

export async function downloadMap(onProgress: (fraction: number) => void): Promise<void> {
  if (typeof caches === "undefined") throw new Error("Este navegador no permite guardar el mapa.");
  // Pide que el navegador no borre los datos guardados cuando falte espacio.
  await navigator.storage?.persist?.().catch(() => false);

  const res = await fetch(MAP_URL, { cache: "no-store" });
  if (!res.ok || !res.body) throw new Error(`No se pudo descargar el mapa (error ${res.status}).`);
  const total = Number(res.headers.get("Content-Length")) || 0;

  const reader = res.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;
    if (total) onProgress(received / total);
  }
  if (total && received !== total) throw new Error("La descarga del mapa quedó incompleta. Vuelve a intentarlo.");

  const cache = await caches.open(CACHE_NAME);
  // Borra versiones anteriores.
  for (const req of await cache.keys()) await cache.delete(req);
  await cache.put(
    cacheKey(),
    new Response(new Blob(chunks), { headers: { "Content-Type": "application/octet-stream", "Content-Length": String(received) } }),
  );
  onProgress(1);
}

export async function deleteStoredMap(): Promise<void> {
  if (typeof caches !== "undefined") await caches.delete(CACHE_NAME);
}
