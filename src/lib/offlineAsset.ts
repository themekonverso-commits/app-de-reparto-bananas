/**
 * Descarga una vez un archivo de datos (.gz) y lo guarda en el dispositivo (Cache Storage) para usarlo sin conexión.
 * Funciona en la página y en Web Workers, también en Safari.
 */

export interface OfflineAsset {
  url: string;
  /** Cámbiala al regenerar los datos: se descarga la versión nueva y se borra la anterior. */
  version: string;
  cacheName: string;
  /** Para los mensajes de error ("el mapa de calles"). */
  description: string;
}

export async function loadOfflineAsset(asset: OfflineAsset): Promise<Uint8Array> {
  const key = `${asset.url}?v=${asset.version}`;
  const cache = await caches.open(asset.cacheName);
  let res = await cache.match(key);
  if (!res) {
    let fresh: Response;
    try {
      fresh = await fetch(key, { cache: "no-store" });
    } catch {
      throw new Error(`No hay conexión y ${asset.description} aún no está guardado. Conéctate una vez para descargarlo.`);
    }
    if (!fresh.ok) throw new Error(`No se pudo descargar ${asset.description} (error ${fresh.status}).`);
    await cache.put(key, fresh.clone());
    for (const req of await cache.keys()) if (!req.url.endsWith(key)) await cache.delete(req);
    res = fresh;
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  // Si el servidor ya lo descomprimió (Content-Encoding), viene sin la cabecera gzip.
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes;
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
