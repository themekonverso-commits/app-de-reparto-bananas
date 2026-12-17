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
// Marca como hechas en el mapa las paradas cuya entrega ya se cerró (se suscribe al importarse).
import "@/lib/reparto/ruta";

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

/** banana's en el mapa: el mico en un círculo amarillo con su nombre debajo. */
function marcaTienda(): HTMLElement {
  const el = document.createElement("div");
  el.setAttribute("aria-label", "banana's");
  el.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:2px";
  el.innerHTML =
    '<span style="width:46px;height:46px;border-radius:50%;background:#FFC20E;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.35);overflow:hidden;display:block"><img src="/marca/mico.webp" alt="" style="width:100%;height:100%;object-fit:cover"></span>' +
    '<span style="font:800 12px/1 system-ui,sans-serif;color:#0B2E22;background:#fff;border-radius:999px;padding:3px 7px;box-shadow:0 1px 4px rgba(0,0,0,.25)">banana&#39;s</span>';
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
  /** Al abrir se ve Sevilla con banana's (y tú, si hay GPS); seguirte empieza al tocar «Centrar». */
  const [seguir, setSeguir] = useState(false);
  const { location: yo, status, retry } = useMyLocation();
  const { points, line, onRoads, pointKey } = useRouteShape();
  const inicio = useRef(salida ?? SEVILLA);
  const salidaRef = useRef(salida);

  useEffect(() => {
    let map: MapLibreMap | null = null;
    let cancelado = false;
    getStoredMap()
      .catch(() => null)
      .then((file) => {
        if (cancelado || !container.current) return;
        const c = SEVILLA;
        map = new MapLibreMap({
          container: container.current,
          style: buildStyle(openArchive(file)),
          center: [c.lng, c.lat],
          zoom: 12.6,
          maxZoom: 18,
          minZoom: 9,
          attributionControl: { compact: true },
        });
        map.on("dragstart", () => setSeguir(false));
        map.on("load", () => {
          addRouteLayers(map!);
          if (salidaRef.current) new Marker({ element: marcaTienda(), anchor: "bottom" }).setLngLat([salidaRef.current.lng, salidaRef.current.lat]).addTo(map!);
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
    if (m && ready) paintRoute(m, points.filter((p) => p.kind !== "start"), line, onRoads);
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
        <div role="alert" style={{ bottom: abajo + 16 }} className="absolute left-4 z-[5] flex max-w-[calc(100%-6.5rem)] items-center gap-2 rounded-2xl bg-white py-2 pr-2 pl-3 text-tinta shadow-[0_3px_12px_rgba(0,0,0,0.2)]">
          <LocateOff className="h-5 w-5 shrink-0 text-red-700" aria-hidden />
          <p className="text-sm leading-tight">
            <strong className="block">Activa la ubicación</strong>
            La necesitamos para los tiempos de cada pedido.
          </p>
          {status === "denied" && (
            <button onClick={retry} className="min-h-11 shrink-0 rounded-xl bg-brand px-3 text-sm font-semibold text-white">
              Listo
            </button>
          )}
        </div>
      )}
    </>
  );
}
