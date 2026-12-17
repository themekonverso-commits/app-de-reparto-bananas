"use client";

import { LngLatBounds, Map as MapLibreMap, Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { LocateFixed, LocateOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { addRouteLayers, paintRoute } from "@/lib/mapRoute";
import { buildStyle, openArchive } from "@/lib/mapStyle";
import { getStoredMap } from "@/lib/offlineMap";
import type { LatLng } from "@/lib/types";
import { useMyLocation } from "@/lib/useMyLocation";
import { useRouteShape } from "@/lib/useRouteShape";

const SEVILLA: LatLng = { lat: 37.389, lng: -5.9956 };
const AZUL = "#1a73e8";

/** Tu posición: flecha azul con borde blanco dentro de un halo, que apunta hacia donde vas. */
function flecha(): HTMLElement {
  const el = document.createElement("div");
  el.setAttribute("aria-label", "Tu posición");
  el.style.cssText = "width:56px;height:56px;border-radius:50%;background:rgba(26,115,232,.16);display:flex;align-items:center;justify-content:center";
  el.innerHTML = `<svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true" style="filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))"><path d="M16 2.5 27.5 28.5 16 22.6 4.5 28.5Z" fill="${AZUL}" stroke="#fff" stroke-width="2.6" stroke-linejoin="round"/></svg>`;
  return el;
}

/**
 * Mapa de la pantalla principal, a pantalla completa y en gris: sigue tu posición hasta que lo mueves
 * con el dedo (entonces sale «Centrar»). Si hay ruta, pinta el recorrido y las paradas numeradas.
 */
export default function MapaInicio({ abajo, salida }: { abajo: number; salida: LatLng | null }) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const yoRef = useRef<Marker | null>(null);
  const rumbo = useRef(0);
  const [ready, setReady] = useState(false);
  const [seguir, setSeguir] = useState(true);
  const { location: yo, status, retry } = useMyLocation();
  const { points, line, onRoads, pointKey } = useRouteShape();
  const inicio = useRef(salida ?? SEVILLA);

  useEffect(() => {
    let map: MapLibreMap | null = null;
    let cancelado = false;
    getStoredMap()
      .catch(() => null)
      .then((file) => {
        if (cancelado || !container.current) return;
        const c = inicio.current;
        map = new MapLibreMap({
          container: container.current,
          style: buildStyle(openArchive(file)),
          center: [c.lng, c.lat],
          zoom: 15,
          maxZoom: 18,
          minZoom: 9,
          attributionControl: { compact: true },
        });
        map.on("dragstart", () => setSeguir(false));
        map.on("load", () => {
          addRouteLayers(map!);
          mapRef.current = map;
          setReady(true);
        });
      });
    return () => {
      cancelado = true;
      mapRef.current = null;
      yoRef.current = null;
      setReady(false);
      map?.remove();
    };
  }, []);

  // El panel de abajo tapa parte del mapa: el centro se sube por encima.
  useEffect(() => {
    if (ready) mapRef.current?.easeTo({ padding: { top: 80, bottom: abajo, left: 0, right: 0 }, duration: 300 });
  }, [abajo, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !yo) return;
    if (yo.heading !== null) rumbo.current = yo.heading;
    if (!yoRef.current) yoRef.current = new Marker({ element: flecha(), rotationAlignment: "map" }).setLngLat([yo.lng, yo.lat]).addTo(map);
    yoRef.current.setLngLat([yo.lng, yo.lat]).setRotation(rumbo.current);
    if (seguir) map.easeTo({ center: [yo.lng, yo.lat], zoom: Math.max(map.getZoom(), 15), duration: 600 });
  }, [yo, ready, seguir]);

  useEffect(() => {
    const m = mapRef.current;
    if (m && ready) paintRoute(m, points, line, onRoads);
  }, [points, line, onRoads, ready]);

  // Sin GPS, el mapa encuadra la ruta (si la hay).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !pointKey || yo) return;
    const b = new LngLatBounds();
    for (const p of pointKey.split("|")) {
      const [lat, lng] = p.split(",").map(Number);
      b.extend([lng, lat]);
    }
    map.fitBounds(b, { padding: { top: 100, bottom: abajo + 30, left: 40, right: 40 }, maxZoom: 15, duration: 600 });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al cambiar la ruta, no al mover el panel
  }, [pointKey, ready, Boolean(yo)]);

  function centrar() {
    setSeguir(true);
    const map = mapRef.current;
    const c = yo ?? inicio.current;
    map?.easeTo({ center: [c.lng, c.lat], zoom: Math.max(map.getZoom(), 15), duration: 500 });
  }

  return (
    <>
      {/* MapLibre pone position: relative a su contenedor: el que ocupa la pantalla va por fuera. */}
      <div className="absolute inset-0 bg-[#eceeed]">
        <div ref={container} className="h-full w-full" />
      </div>
      {(!seguir || !yo) && (
        <button
          type="button"
          onClick={centrar}
          aria-label={yo ? "Centrar en mi posición" : "Centrar el mapa"}
          style={{ bottom: abajo + 16 }}
          className="absolute right-4 z-[5] flex h-14 w-14 items-center justify-center rounded-full bg-white text-tinta shadow-[0_3px_12px_rgba(0,0,0,0.25)] transition-transform duration-150 ease-out active:scale-[0.94]"
        >
          <LocateFixed className="h-6 w-6" aria-hidden />
        </button>
      )}
      {(status === "denied" || status === "unavailable") && (
        <div role="alert" style={{ bottom: abajo + 88 }} className="absolute inset-x-4 z-[5] mx-auto max-w-md rounded-2xl bg-white p-3 text-tinta shadow-[0_3px_12px_rgba(0,0,0,0.2)]">
          <p className="flex items-center gap-2 text-base font-bold">
            <LocateOff className="h-5 w-5 shrink-0 text-red-700" aria-hidden />
            Activa la ubicación
          </p>
          <p className="mt-1 text-sm text-neutral-700">
            La app la necesita para guiarte y calcular cuánto tardas en cada pedido. Permítela para esta app en los ajustes del navegador o del teléfono.
          </p>
          {status === "denied" && (
            <button onClick={retry} className="mt-2 min-h-12 w-full rounded-xl bg-brand text-base font-semibold text-white">
              Ya la he activado
            </button>
          )}
        </div>
      )}
    </>
  );
}
