/**
 * Mapa de Google (Maps JavaScript API). Solo se usa el mapa base: las paradas, el recorrido y la
 * navegación por voz son nuestros. Si no hay clave, no hay conexión o Google rechaza la clave,
 * la app vuelve sola al mapa propio de Sevilla (MapLibre), que funciona sin conexión.
 */

"use client";

import { importLibrary, setOptions } from "@googlemaps/js-api-loader";
import { useEffect, useState } from "react";

const KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "";
/** ID de mapa vectorial (permite girar e inclinar el mapa durante la navegación). */
export const GOOGLE_MAP_ID = process.env.NEXT_PUBLIC_GOOGLE_MAP_ID || "DEMO_MAP_ID";

export type GoogleLibs = { maps: google.maps.MapsLibrary; marker: google.maps.MarkerLibrary };
export type GoogleStatus = "loading" | "ready" | "unavailable";

let loading: Promise<GoogleLibs> | null = null;
let failed = false;
const listeners = new Set<() => void>();

function fail() {
  failed = true;
  for (const fn of listeners) fn();
}

export function loadGoogleMaps(): Promise<GoogleLibs> {
  if (failed) return Promise.reject(new Error("Google Maps no disponible"));
  if (!loading) {
    setOptions({ key: KEY, v: "weekly", language: "es", region: "ES", mapIds: [GOOGLE_MAP_ID] });
    // Google llama a esta función si la clave no vale para este sitio.
    (window as unknown as { gm_authFailure?: () => void }).gm_authFailure = fail;
    const libs = Promise.all([importLibrary("maps"), importLibrary("marker")]).then(([maps, marker]) => ({ maps, marker }));
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Google Maps tarda demasiado")), 12_000));
    loading = Promise.race([libs, timeout]).catch((e) => {
      loading = null;
      fail();
      throw e;
    });
  }
  return loading;
}

/** Si se puede usar el mapa de Google ahora mismo. */
export function useGoogleMaps(): { status: GoogleStatus; libs: GoogleLibs | null } {
  const [state, setState] = useState<{ status: GoogleStatus; libs: GoogleLibs | null }>({ status: "loading", libs: null });
  useEffect(() => {
    let cancelled = false;
    const unavailable = () => !cancelled && setState({ status: "unavailable", libs: null });
    if (!KEY || failed || !navigator.onLine) {
      queueMicrotask(unavailable);
      return () => {
        cancelled = true;
      };
    }
    listeners.add(unavailable);
    loadGoogleMaps()
      .then((libs) => !cancelled && !failed && setState({ status: "ready", libs }))
      .catch(unavailable);
    return () => {
      cancelled = true;
      listeners.delete(unavailable);
    };
  }, []);
  return state;
}

/** Punto a `meters` metros de `from` en la dirección `bearing` (grados). */
export function offsetPoint(from: { lat: number; lng: number }, bearing: number, meters: number): { lat: number; lng: number } {
  const r = 6_371_000;
  const d = meters / r;
  const b = (bearing * Math.PI) / 180;
  const lat1 = (from.lat * Math.PI) / 180;
  const lng1 = (from.lng * Math.PI) / 180;
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(b));
  const lng2 = lng1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
  return { lat: (lat2 * 180) / Math.PI, lng: (lng2 * 180) / Math.PI };
}

/** Metros que ocupa un píxel a ese zoom y latitud (proyección de Google). */
export function metersPerPixel(lat: number, zoom: number): number {
  return (156_543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;
}
