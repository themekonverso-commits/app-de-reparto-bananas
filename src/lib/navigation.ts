import type { LatLng } from "./types";

/**
 * Enlaces para abrir la navegación en otra app.
 *
 * Google Maps (developers.google.com/maps/documentation/urls/get-started):
 * `api=1` es obligatorio; el número de paradas intermedias depende de dónde se abra
 * el enlace: hasta 3 en navegadores móviles y hasta 9 en el resto. Usamos 3 para
 * que funcione siempre en el móvil. Sin `origin`, Google usa la ubicación actual.
 *
 * Waze (developers.google.com/waze/deeplinks): un solo destino por enlace.
 */
export const GOOGLE_MAX_WAYPOINTS = 3;

const coord = (p: LatLng) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;

/** `stops` en orden de visita; el último es el destino y los demás, paradas intermedias. */
export function googleMapsUrl(stops: LatLng[]): string {
  if (stops.length === 0) throw new Error("Hace falta al menos un destino.");
  const waypoints = stops.slice(0, -1);
  if (waypoints.length > GOOGLE_MAX_WAYPOINTS) {
    throw new Error(`Google Maps admite como máximo ${GOOGLE_MAX_WAYPOINTS} paradas intermedias en el móvil.`);
  }
  const params = new URLSearchParams({
    api: "1",
    destination: coord(stops[stops.length - 1]),
    travelmode: "driving",
  });
  if (waypoints.length > 0) params.set("waypoints", waypoints.map(coord).join("|"));
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function wazeUrl(destination: LatLng): string {
  return `https://waze.com/ul?ll=${coord(destination)}&navigate=yes`;
}
