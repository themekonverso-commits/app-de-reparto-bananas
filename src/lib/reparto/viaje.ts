/**
 * Tiempos del aviso de pedido nuevo: de donde estás hasta banana's y de banana's hasta la zona del pedido.
 * Antes de aceptar no llega la dirección (privacidad): el destino es el centro de su código postal,
 * calculado con los portales del Catastro guardados en el teléfono.
 */

import type { AddressData } from "../address/format.ts";
import type { LatLng } from "../types";

/** Centro de los portales de un código postal (null si no hay ninguno). */
export function centroZona(d: Pick<AddressData, "postcode" | "lat" | "lng">, zip: string | null | undefined): LatLng | null {
  const cp = Number((zip ?? "").trim());
  if (!Number.isInteger(cp) || cp <= 0) return null;
  let lat = 0;
  let lng = 0;
  let n = 0;
  for (let i = 0; i < d.postcode.length; i++) {
    if (d.postcode[i] !== cp) continue;
    lat += d.lat[i];
    lng += d.lng[i];
    n++;
  }
  return n ? { lat: lat / n / 1e6, lng: lng / n / 1e6 } : null;
}

export type Tramo = { segundos: number; metros: number };
export type Viaje = { hastaTienda: Tramo | null; hastaEntrega: Tramo | null };

const cache = new Map<string, LatLng | null>();

/** Calcula los dos tramos por las calles. Sin GPS, el primero es null. */
export async function calcularViaje(yo: LatLng | null, tienda: LatLng, zip: string | null): Promise<Viaje> {
  const clave = zip ?? "";
  if (!cache.has(clave)) {
    const { loadAddressIndex } = await import("../address/load");
    cache.set(clave, centroZona((await loadAddressIndex()).data, zip));
  }
  const destino = cache.get(clave) ?? null;
  const { routePaths } = await import("../graph/client");
  const puntos = [...(yo ? [yo] : []), tienda, ...(destino ? [destino] : [])];
  if (puntos.length < 2) return { hastaTienda: null, hastaEntrega: null };
  const tramos = await routePaths(puntos);
  const t = (i: number): Tramo | null => (tramos[i] ? { segundos: tramos[i]!.seconds, metros: tramos[i]!.meters } : null);
  return yo ? { hastaTienda: t(0), hastaEntrega: destino ? t(1) : null } : { hastaTienda: null, hastaEntrega: destino ? t(0) : null };
}

/** «12 min»; por debajo de un minuto, «1 min». */
export const minutos = (s: number) => `${Math.max(1, Math.round(s / 60))} min`;
/** «3,4 km» o «450 m». */
export const distancia = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toLocaleString("es-ES", { maximumFractionDigits: 1 })} km`);
