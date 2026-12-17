"use client";

import { LngLatBounds, Map as MapLibreMap, Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { LocateFixed } from "lucide-react";
import { FileSource, PMTiles } from "pmtiles";
import { useEffect, useRef, useState } from "react";
import { addRouteLayers, paintRoute } from "@/lib/mapRoute";
import { buildStyle, getProtocol } from "@/lib/mapStyle";
import { MAP_BOUNDS, MAP_URL } from "@/lib/offlineMap";
import { myLocationDot, type MyLocation } from "@/lib/useMyLocation";
import { useRouteShape } from "@/lib/useRouteShape";
import { MapToggle } from "./GoogleMapView";

type Props = {
  /** Copia local del mapa (sin conexión) o null para leerlo del servidor. */
  offlineFile: File | null;
  /** Tu posición en tiempo real (null si no hay permiso o aún no se sabe). */
  me: MyLocation | null;
};

export default function MapView({ offlineFile, me }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const meRef = useRef<Marker | null>(null);
  /** Sin paradas, el mapa se centra en ti la primera vez que se sabe dónde estás. */
  const centeredOnMe = useRef(false);
  const [ready, setReady] = useState(false);
  const { points, line, onRoads, pointKey } = useRouteShape();

  // Crear el mapa (y recrearlo si pasamos de servidor a copia local).
  useEffect(() => {
    if (!container.current) return;
    const archive = new PMTiles(offlineFile ? new FileSource(offlineFile) : `${window.location.origin}${MAP_URL}`);
    getProtocol().add(archive);

    const [w, s, e, n] = MAP_BOUNDS;
    const map = new MapLibreMap({
      container: container.current,
      style: buildStyle(archive),
      bounds: [
        [-6.06, 37.33],
        [-5.92, 37.43],
      ], // Sevilla capital al abrir
      maxBounds: [
        [w - 0.3, s - 0.3],
        [e + 0.3, n + 0.3],
      ],
      minZoom: 7,
      maxZoom: 18,
      attributionControl: { compact: true },
    });
    // Sin botones de zoom: se mueve con un dedo y se amplía pellizcando con dos.
    map.on("load", () => {
      addRouteLayers(map);
      mapRef.current = map;
      setReady(true);
    });
    return () => {
      mapRef.current = null;
      meRef.current = null;
      setReady(false);
      map.remove();
    };
  }, [offlineFile]);

  // Tu posición: un punto azul que se mueve contigo.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (!me) {
      meRef.current?.remove();
      meRef.current = null;
      return;
    }
    if (!meRef.current) meRef.current = new Marker({ element: myLocationDot() }).setLngLat([me.lng, me.lat]).addTo(map);
    else meRef.current.setLngLat([me.lng, me.lat]);
    if (!centeredOnMe.current && !pointKey) {
      centeredOnMe.current = true;
      map.jumpTo({ center: [me.lng, me.lat], zoom: 15 });
    }
  }, [me, ready, pointKey]);

  // Pintar paradas y recorrido cada vez que cambian.
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !ready) return;
    paintRoute(m, points, line, onRoads);
  }, [points, line, onRoads, ready]);

  // Encuadrar todas las paradas cuando cambia el conjunto de puntos.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !pointKey) return;
    const bounds = new LngLatBounds();
    for (const p of pointKey.split("|")) {
      const [lat, lng] = p.split(",").map(Number);
      bounds.extend([lng, lat]);
    }
    map.fitBounds(bounds, { padding: 40, maxZoom: 15, duration: 600 });
  }, [pointKey, ready]);

  // MapLibre pone position: relative a su contenedor: los botones van en el de fuera.
  return (
    <div className="relative h-72 w-full overflow-hidden rounded-xl bg-[#e8ece9] shadow-sm">
      <div ref={container} className="h-full w-full" />
      {me && (
        <div className="absolute right-2 top-2">
          <MapToggle on={false} onClick={() => mapRef.current?.easeTo({ center: [me.lng, me.lat], zoom: Math.max(mapRef.current.getZoom(), 15), duration: 500 })} label="Centrar en mi ubicación">
            <LocateFixed className="h-5 w-5" aria-hidden />
          </MapToggle>
        </div>
      )}
    </div>
  );
}
