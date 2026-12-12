"use client";

import { Layers, LocateFixed } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { GOOGLE_MAP_ID, type GoogleLibs } from "@/lib/googleMaps";
import { useIsDark, useMapPrefs } from "@/lib/mapPrefs";
import { BRAND } from "@/lib/mapStyle";
import { myLocationDot, type MyLocation } from "@/lib/useMyLocation";
import { useRouteShape } from "@/lib/useRouteShape";
import MapLayersSheet from "./MapLayersSheet";

/** Mapa de Google para planificar: calles, negocios y tráfico de Google con nuestras paradas y recorrido. */
export default function GoogleMapView({ libs, me }: { libs: GoogleLibs; me: MyLocation | null }) {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const meRef = useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  /** Sin paradas, el mapa se centra en ti la primera vez que se sabe dónde estás. */
  const centeredOnMe = useRef(false);
  const mapType = useMapPrefs((st) => st.type);
  const traffic = useMapPrefs((st) => st.traffic);
  const dark = useIsDark();
  const [layers, setLayers] = useState(false);
  const { points, line, onRoads, pointKey } = useRouteShape();

  useEffect(() => {
    if (!container.current) return;
    const m = new libs.maps.Map(container.current, {
      mapId: GOOGLE_MAP_ID,
      colorScheme: dark ? google.maps.ColorScheme.DARK : google.maps.ColorScheme.LIGHT,
      mapTypeId: useMapPrefs.getState().type,
      center: { lat: 37.389, lng: -5.9845 },
      zoom: 12,
      disableDefaultUI: true,
      // Sin botones de zoom; el mapa se mueve con un dedo y se amplía pellizcando con dos.
      zoomControl: false,
      gestureHandling: "greedy",
      clickableIcons: true,
    });
    // Hasta el primer «idle» el mapa vectorial ignora el encuadre: se usa a partir de ahí.
    const once = m.addListener("idle", () => {
      once.remove();
      setMap(m);
    });
    return () => {
      once.remove();
      setMap(null);
    };
  }, [libs, dark]);

  useEffect(() => {
    map?.setMapTypeId(mapType);
  }, [map, mapType]);

  useEffect(() => {
    if (!map || !traffic) return;
    const layer = new libs.maps.TrafficLayer();
    layer.setMap(map);
    return () => layer.setMap(null);
  }, [map, traffic, libs]);

  // Recorrido: por las calles en continuo; en recto (mientras se calcula) a trazos.
  useEffect(() => {
    if (!map || line.length < 2) return;
    const path = line.map(([lat, lng]) => ({ lat, lng }));
    const poly = new libs.maps.Polyline(
      onRoads
        ? { map, path, strokeColor: BRAND, strokeOpacity: 0.9, strokeWeight: 5 }
        : {
            map,
            path,
            strokeOpacity: 0,
            icons: [{ icon: { path: "M 0,-1 0,1", strokeOpacity: 0.7, strokeColor: BRAND, scale: 3 }, offset: "0", repeat: "14px" }],
          },
    );
    return () => poly.setMap(null);
  }, [map, line, onRoads, libs]);

  useEffect(() => {
    if (!map) return;
    const markers = points.map(
      (p) =>
        new libs.marker.AdvancedMarkerElement({
          map,
          position: p.location,
          content: pin(p.label, p.kind === "start"),
          title: p.kind === "start" ? "Salida" : `Parada ${p.label}`,
          zIndex: p.kind === "start" ? 1000 : 1000 - Number(p.label),
        }),
    );
    return () => markers.forEach((mk) => (mk.map = null));
  }, [map, points, libs]);

  useEffect(() => {
    if (!map || !pointKey) return;
    const pts = pointKey.split("|").map((t) => t.split(",").map(Number));
    if (pts.length === 1) {
      map.panTo({ lat: pts[0][0], lng: pts[0][1] });
      map.setZoom(15);
      return;
    }
    const lats = pts.map((p) => p[0]);
    const lngs = pts.map((p) => p[1]);
    map.fitBounds({ south: Math.min(...lats), north: Math.max(...lats), west: Math.min(...lngs), east: Math.max(...lngs) }, 40);
  }, [map, pointKey]);

  // Tu posición: un punto azul que se mueve contigo.
  useEffect(() => {
    if (!map) return;
    if (!me) {
      if (meRef.current) meRef.current.map = null;
      meRef.current = null;
      return;
    }
    const position = { lat: me.lat, lng: me.lng };
    if (!meRef.current) {
      const dot = myLocationDot();
      dot.style.transform = "translateY(50%)"; // el marcador se ancla por abajo: así el punto queda centrado
      meRef.current = new libs.marker.AdvancedMarkerElement({ map, position, content: dot, title: "Tu ubicación", zIndex: 2000 });
    } else meRef.current.position = position;
    if (!centeredOnMe.current && !pointKey) {
      centeredOnMe.current = true;
      map.panTo(position);
      map.setZoom(15);
    }
  }, [map, me, libs, pointKey]);

  useEffect(
    () => () => {
      if (meRef.current) meRef.current.map = null;
      meRef.current = null;
    },
    [map],
  );

  return (
    <div className="relative h-72 w-full overflow-hidden rounded-xl bg-[#e8ece9] shadow-sm">
      <div ref={container} className="h-full w-full" />
      <div className="absolute left-2 top-2">
        <MapToggle on={false} onClick={() => setLayers(true)} label="Capas del mapa">
          <Layers className="h-5 w-5" aria-hidden />
        </MapToggle>
      </div>
      {me && (
        <div className="absolute right-2 top-2">
          <MapToggle
            on={false}
            onClick={() => {
              map?.panTo({ lat: me.lat, lng: me.lng });
              if ((map?.getZoom() ?? 0) < 15) map?.setZoom(15);
            }}
            label="Centrar en mi ubicación"
          >
            <LocateFixed className="h-5 w-5" aria-hidden />
          </MapToggle>
        </div>
      )}
      {layers && <MapLayersSheet onClose={() => setLayers(false)} />}
    </div>
  );
}

export function MapToggle({ on, onClick, label, children }: { on: boolean; onClick(): void; label: string; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      aria-pressed={on}
      title={label}
      className={`flex h-10 w-10 items-center justify-center rounded-full shadow-md ring-1 ring-black/10 ${on ? "bg-brand text-white" : "bg-white text-neutral-700"}`}
    >
      {children}
    </button>
  );
}

/** Círculo numerado como el del mapa propio (la salida, en oscuro con «S»). */
function pin(label: string, start: boolean): HTMLElement {
  const el = document.createElement("div");
  el.textContent = label;
  el.style.cssText = `width:26px;height:26px;border-radius:50%;background:${start ? "#14201d" : BRAND};color:#fff;border:2px solid #fff;display:flex;align-items:center;justify-content:center;font:600 12px system-ui,sans-serif;box-shadow:0 1px 3px rgba(0,0,0,.35);transform:translateY(50%)`;
  return el;
}
