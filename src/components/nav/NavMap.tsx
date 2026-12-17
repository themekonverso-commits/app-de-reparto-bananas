"use client";

import {
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  type GeoJSONSource,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { useGoogleMaps } from "@/lib/googleMaps";
import { tiltFor, useMapPrefs, useNavIconStyle } from "@/lib/mapPrefs";
import { buildStyle, openArchive } from "@/lib/mapStyle";
import type { Fix, NavProgress } from "@/lib/nav/engine";
import { houseNumber } from "@/lib/nav/group";
import { maneuverArrow, NAV_COLORS, splitRoute } from "@/lib/nav/routeArt";
import type { RouteRadar } from "@/lib/nav/speedData";
import type { NavRoute } from "@/lib/nav/steps";
import { navIconSvg, radarElement, stopPinElement } from "@/lib/nav/navIcons";
import { getStoredMap } from "@/lib/offlineMap";
import { useRoute } from "@/lib/store";
import type { LatLng } from "@/lib/types";

const GoogleNavMap = dynamic(() => import("../GoogleNavMap"), { ssr: false });

type MapTarget = { location: LatLng; label: string };
/** Otra parada que se dibuja en el mapa (cercana o la que se está mirando). */
export type MapStop = {
  id: string;
  location: LatLng;
  label: string;
  done: boolean;
};

export const NO_RADARS: RouteRadar[] = [];

type NavMapProps = {
  radars: RouteRadar[];
  route: NavRoute | null;
  progress: NavProgress | null;
  fix: Fix | null;
  targets: MapTarget[];
  /** Otras paradas cercanas, con su número de orden; al tocarlas se ven en el panel. */
  stops: MapStop[];
  selectedId: string | null;
  onPickStop: (id: string) => void;
  /** Parada que se quiere enseñar: el mapa se encuadra para verla junto a tu posición. */
  focus: LatLng | null;
  /** Píxeles de abajo que tapa el panel: el vehículo y lo que se encuadra quedan por encima. */
  bottomInset: number;
  follow: boolean;
  onUserMove: () => void;
};

/** Mapa de la navegación: el de Google si se puede; si no (sin conexión), el propio. */
export default function NavMap(props: NavMapProps) {
  const gmaps = useGoogleMaps();
  if (gmaps.status === "ready" && gmaps.libs)
    return <GoogleNavMap libs={gmaps.libs} {...props} />;
  if (gmaps.status === "loading") return null;
  return <OfflineNavMap {...props} />;
}

/** Mapa propio (MapLibre, sin conexión) que sigue al vehículo, girado en el sentido de la marcha. */
function OfflineNavMap({
  route,
  progress,
  fix,
  targets,
  radars,
  stops,
  selectedId,
  onPickStop,
  focus,
  bottomInset,
  follow,
  onUserMove,
}: NavMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const view = useMapPrefs((s) => s.view);
  const iconStyle = useNavIconStyle();
  const iconRef = useRef(iconStyle);
  useEffect(() => {
    iconRef.current = iconStyle;
    const el = markerRef.current?.getElement();
    if (el) el.innerHTML = navIconSvg(iconStyle);
  }, [iconStyle]);
  const lastHeading = useRef(0);
  /** Punta de la flecha blanca del giro. */
  const headRef = useRef<Marker | null>(null);
  const [ready, setReady] = useState(false);
  const onUserMoveRef = useRef(onUserMove);
  const onPickRef = useRef(onPickStop);
  const fixRef = useRef(fix);
  const insetRef = useRef(bottomInset);
  useEffect(() => {
    onUserMoveRef.current = onUserMove;
    onPickRef.current = onPickStop;
    fixRef.current = fix;
    insetRef.current = bottomInset;
  });

  useEffect(() => {
    let map: MapLibreMap | null = null;
    let cancelled = false;
    getStoredMap()
      .catch(() => null)
      .then((file) => {
        if (cancelled || !container.current) return;
        const first = useRoute.getState().start?.location ?? {
          lat: 37.389,
          lng: -5.9956,
        };
        map = new MapLibreMap({
          container: container.current,
          style: buildStyle(openArchive(file)),
          center: [first.lng, first.lat],
          zoom: 16,
          pitch: 50,
          maxZoom: 19,
          attributionControl: { compact: true },
        });
        map.on("dragstart", () => onUserMoveRef.current());
        map.on("load", () => {
          const m = map!;
          m.addSource("nav-done", { type: "geojson", data: empty() });
          m.addSource("nav-route", { type: "geojson", data: empty() });
          m.addSource("nav-arrow", { type: "geojson", data: empty() });
          m.addSource("nav-targets", { type: "geojson", data: empty() });
          const round = { "line-join": "round", "line-cap": "round" } as const;
          // Como en Google Maps: gris lo recorrido, azul lo que queda y flecha blanca en el giro.
          m.addLayer({
            id: "nav-done-casing",
            type: "line",
            source: "nav-done",
            layout: round,
            paint: { "line-color": NAV_COLORS.doneCasing, "line-width": 12 },
          });
          m.addLayer({
            id: "nav-done-line",
            type: "line",
            source: "nav-done",
            layout: round,
            paint: { "line-color": NAV_COLORS.done, "line-width": 8 },
          });
          m.addLayer({
            id: "nav-route-casing",
            type: "line",
            source: "nav-route",
            layout: round,
            paint: { "line-color": NAV_COLORS.routeCasing, "line-width": 13 },
          });
          m.addLayer({
            id: "nav-route-line",
            type: "line",
            source: "nav-route",
            layout: round,
            paint: { "line-color": NAV_COLORS.route, "line-width": 9 },
          });
          m.addLayer({
            id: "nav-arrow-casing",
            type: "line",
            source: "nav-arrow",
            layout: round,
            paint: { "line-color": NAV_COLORS.arrowCasing, "line-width": 15 },
          });
          m.addLayer({
            id: "nav-arrow-line",
            type: "line",
            source: "nav-arrow",
            layout: round,
            paint: { "line-color": NAV_COLORS.arrow, "line-width": 10 },
          });
          m.addLayer({
            id: "nav-targets-circle",
            type: "circle",
            source: "nav-targets",
            paint: {
              "circle-radius": 9,
              "circle-color": "#ea4335",
              "circle-stroke-color": "#fff",
              "circle-stroke-width": 3,
            },
          });
          m.addLayer({
            id: "nav-targets-label",
            type: "symbol",
            source: "nav-targets",
            layout: {
              "text-field": ["get", "label"],
              "text-font": ["Noto Sans Medium"],
              "text-size": 13,
              "text-offset": [0, 1.4],
              "text-allow-overlap": true,
            },
            paint: {
              "text-color": "#202124",
              "text-halo-color": "#fff",
              "text-halo-width": 2,
            },
          });
          const el = document.createElement("div");
          el.innerHTML = navIconSvg(iconRef.current);
          el.style.filter = "drop-shadow(0 1px 2px rgba(0,0,0,.35))";
          const head = document.createElement("div");
          head.innerHTML = `<svg width="34" height="29" viewBox="0 0 26 22" aria-hidden="true"><path d="M13 1 25 21H1Z" fill="${NAV_COLORS.arrow}" stroke="${NAV_COLORS.arrowCasing}" stroke-width="2" stroke-linejoin="round"/></svg>`;
          headRef.current = new Marker({
            element: head,
            rotationAlignment: "map",
            pitchAlignment: "map",
          }).setLngLat([first.lng, first.lat]);
          markerRef.current = new Marker({
            element: el,
            rotationAlignment: "map",
            pitchAlignment: "map",
          }).setLngLat([first.lng, first.lat]);
          mapRef.current = m;
          setReady(true);
        });
      });
    return () => {
      cancelled = true;
      mapRef.current = null;
      markerRef.current = null;
      headRef.current = null;
      setReady(false);
      map?.remove();
    };
  }, []);

  const along =
    progress && progress.distanceFromRoute < 30
      ? Math.round(progress.along)
      : 0;
  const step = progress?.step ?? null;
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !ready) return;
    const set = (id: string, pts: [number, number][] | null) =>
      (m.getSource(id) as GeoJSONSource | undefined)?.setData(
        pts && pts.length >= 2
          ? {
              type: "FeatureCollection",
              features: [
                {
                  type: "Feature",
                  geometry: {
                    type: "LineString",
                    coordinates: pts.map(([lat, lng]) => [lng, lat]),
                  },
                  properties: {},
                },
              ],
            }
          : empty(),
      );
    const { done, ahead } = route
      ? splitRoute(route, along)
      : { done: null, ahead: null };
    const arrow = route && step ? maneuverArrow(route, step) : null;
    set("nav-done", done);
    set("nav-route", ahead);
    set("nav-arrow", arrow);
    const head = headRef.current;
    if (!head) return;
    if (arrow) {
      const [a, b] = [arrow[arrow.length - 2], arrow[arrow.length - 1]];
      head.setLngLat([b[1], b[0]]).setRotation(bearingDeg(a, b));
      if (!head.getElement().isConnected) head.addTo(m);
    } else head.remove();
  }, [route, along, step, ready]);

  const targetsKey = targets
    .map((t) => `${t.location.lat},${t.location.lng},${t.label}`)
    .join("|");
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !ready) return;
    (m.getSource("nav-targets") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: targetsKey
        ? targetsKey.split("|").map((t) => {
            const [lat, lng, ...rest] = t.split(",");
            const label = rest.join(",");
            const num = houseNumber(label);
            return {
              type: "Feature",
              geometry: {
                type: "Point",
                coordinates: [Number(lng), Number(lat)],
              },
              properties: { label: num !== null ? String(num) : "" },
            };
          })
        : [],
    });
  }, [targetsKey, ready]);

  useEffect(() => {
    const m = mapRef.current;
    if (!m || !ready || radars.length === 0) return;
    const markers = radars.map((r) =>
      new Marker({ element: radarElement(r.max) })
        .setLngLat([r.lng, r.lat])
        .addTo(m),
    );
    return () => markers.forEach((mk) => mk.remove());
  }, [radars, ready]);

  // Otras paradas cercanas: círculos con su número, que se pueden tocar.
  const stopsKey = stops
    .map(
      (p) =>
        `${p.id},${p.location.lat},${p.location.lng},${p.label},${p.done ? 1 : 0},${p.id === selectedId ? 1 : 0}`,
    )
    .join("|");
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !ready || !stopsKey) return;
    const markers = stopsKey.split("|").map((t) => {
      const [id, lat, lng, label, done, selected] = t.split(",");
      const el = stopPinElement(label, {
        done: done === "1",
        selected: selected === "1",
      });
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        onPickRef.current(id);
      });
      el.style.zIndex = selected === "1" ? "3" : "2";
      return new Marker({ element: el })
        .setLngLat([Number(lng), Number(lat)])
        .addTo(m);
    });
    return () => markers.forEach((mk) => mk.remove());
  }, [stopsKey, ready]);

  // Al mirar otra parada, el mapa se encuadra para verla junto a tu posición.
  const focusKey = focus ? `${focus.lat},${focus.lng}` : "";
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !ready || !focusKey) return;
    const [lat, lng] = focusKey.split(",").map(Number);
    const bounds = new LngLatBounds([lng, lat], [lng, lat]);
    const me = fixRef.current;
    if (me) bounds.extend([me.lng, me.lat]);
    // El margen que deja la cámara al seguirte se quita: aquí manda el encuadre.
    m.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
    m.fitBounds(bounds, {
      padding: { top: 150, bottom: insetRef.current + 50, left: 60, right: 60 },
      maxZoom: 17,
      bearing: 0,
      pitch: 0,
      duration: 600,
    });
  }, [focusKey, ready]);

  // Posición y cámara.
  useEffect(() => {
    const m = mapRef.current;
    const marker = markerRef.current;
    if (!m || !ready || !marker || !fix) return;
    const onRoute = progress && progress.distanceFromRoute < 30;
    const [lat, lng] = onRoute ? progress.point : [fix.lat, fix.lng];
    const moving = fix.speed !== null && fix.speed > 2 && fix.heading !== null;
    const heading = onRoute
      ? progress.bearing
      : moving
        ? fix.heading!
        : lastHeading.current;
    lastHeading.current = heading;
    marker.setLngLat([lng, lat]).setRotation(heading);
    if (!marker.getElement().isConnected) marker.addTo(m);
    if (!follow) return;
    const speed = fix.speed ?? 0;
    const zoom = speed > 22 ? 15 : speed > 14 ? 16 : 17;
    const h = m.getContainer().clientHeight;
    const north = view === "north";
    // Si el panel de abajo crece (varias entregas, paradas cercanas…), el vehículo sube lo mismo.
    const extra = Math.max(0, bottomInset - 210);
    m.easeTo({
      center: [lng, lat],
      bearing: north ? 0 : heading,
      pitch: tiltFor(view),
      zoom,
      padding: {
        top: north ? 0 : Math.max(0, h * 0.35 - extra),
        bottom: north ? 0 : extra,
        left: 0,
        right: 0,
      },
      duration: 900,
      essential: true,
    });
  }, [fix, progress, follow, ready, view, bottomInset]);

  // MapLibre pone position: relative a su contenedor: el que ocupa la pantalla es el de fuera.
  return (
    <div className="absolute inset-0">
      <div ref={container} className="h-full w-full" />
    </div>
  );
}

/** Rumbo (grados) de a a b, ambos [lat, lng]. */
function bearingDeg(a: [number, number], b: [number, number]): number {
  const r = Math.PI / 180;
  const y = Math.sin((b[1] - a[1]) * r) * Math.cos(b[0] * r);
  const x =
    Math.cos(a[0] * r) * Math.sin(b[0] * r) -
    Math.sin(a[0] * r) * Math.cos(b[0] * r) * Math.cos((b[1] - a[1]) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}

function empty(): GeoJSON.FeatureCollection {
  return { type: "FeatureCollection", features: [] };
}
