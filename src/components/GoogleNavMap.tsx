"use client";

import { useEffect, useRef, useState } from "react";
import { GOOGLE_MAP_ID, metersPerPixel, offsetPoint, type GoogleLibs } from "@/lib/googleMaps";
import { tiltFor, useIsDark, useMapPrefs, useNavIconStyle } from "@/lib/mapPrefs";
import type { Fix, NavProgress } from "@/lib/nav/engine";
import { houseNumber } from "@/lib/nav/group";
import { maneuverArrow, NAV_COLORS, splitRoute } from "@/lib/nav/routeArt";
import type { NavRoute } from "@/lib/nav/steps";
import type { RouteRadar } from "@/lib/nav/speedData";
import { navIconSvg, radarElement, type NavIconStyle } from "@/lib/nav/navIcons";
import { useRoute } from "@/lib/store";
import type { LatLng } from "@/lib/types";

type Camera = { lat: number; lng: number; heading: number; zoom: number; tilt: number };
type Anim = { raf: number | null; lastFrame: number };

/**
 * Mapa de Google para la navegación: sigue al vehículo girado en el sentido de la marcha e
 * inclinado. La ruta y las indicaciones son las del motor propio; Google solo pone el mapa.
 */
export default function GoogleNavMap({
  libs,
  route,
  progress,
  fix,
  targets,
  radars,
  follow,
  onUserMove,
}: {
  libs: GoogleLibs;
  radars: RouteRadar[];
  route: NavRoute | null;
  progress: NavProgress | null;
  fix: Fix | null;
  targets: { location: LatLng; label: string }[];
  follow: boolean;
  onUserMove: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const meRef = useRef<{ marker: google.maps.marker.AdvancedMarkerElement; arrow: HTMLElement } | null>(null);
  const headingRef = useRef(0);
  const anim = useRef<Anim>({ raf: null, lastFrame: 0 });
  const onUserMoveRef = useRef(onUserMove);
  useEffect(() => {
    onUserMoveRef.current = onUserMove;
  });

  const mapType = useMapPrefs((s) => s.type);
  const view = useMapPrefs((s) => s.view);
  const traffic = useMapPrefs((s) => s.traffic);
  const dark = useIsDark();
  // Satélite y relieve son imágenes planas: no se pueden inclinar ni girar.
  const flat = mapType !== "roadmap";

  useEffect(() => {
    if (!container.current) return;
    const first = useRoute.getState().start?.location ?? { lat: 37.389, lng: -5.9956 };
    const m = new libs.maps.Map(container.current, {
      mapId: GOOGLE_MAP_ID,
      // El modo noche solo se puede elegir al crear el mapa: cambiarlo crea uno nuevo.
      colorScheme: dark ? google.maps.ColorScheme.DARK : google.maps.ColorScheme.LIGHT,
      mapTypeId: useMapPrefs.getState().type,
      center: first,
      zoom: 17,
      tilt: tiltFor(useMapPrefs.getState().view),
      heading: 0,
      disableDefaultUI: true,
      gestureHandling: "greedy",
      clickableIcons: false,
      keyboardShortcuts: false,
    });
    const frames = anim; // número de animación, no un nodo
    const drag = m.addListener("dragstart", () => onUserMoveRef.current());
    // Al girar el mapa a mano, la flecha sigue apuntando hacia donde va el vehículo.
    const rotate = m.addListener("heading_changed", () => {
      const me = meRef.current;
      if (me) me.arrow.style.transform = `rotate(${headingRef.current - (m.getHeading() ?? 0)}deg)`;
    });
    const once = m.addListener("idle", () => {
      once.remove();
      setMap(m);
    });
    return () => {
      drag.remove();
      rotate.remove();
      once.remove();
      if (frames.current.raf) cancelAnimationFrame(frames.current.raf);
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

  // Ruta como en Google Maps: azul por delante, gris lo ya recorrido y flecha blanca en el giro.
  const lines = useRef<Record<"doneCasing" | "done" | "aheadCasing" | "ahead" | "arrowCasing" | "arrow", google.maps.Polyline> | null>(null);
  useEffect(() => {
    if (!map) return;
    const arrowHead = (color: string, scale: number): google.maps.IconSequence => ({
      icon: { path: google.maps.SymbolPath.FORWARD_CLOSED_ARROW, scale, fillColor: color, fillOpacity: 1, strokeColor: color, strokeWeight: 1 },
      offset: "100%",
    });
    const line = (opts: google.maps.PolylineOptions) => new libs.maps.Polyline({ map, strokeOpacity: 1, clickable: false, ...opts });
    const l = {
      doneCasing: line({ strokeColor: NAV_COLORS.doneCasing, strokeWeight: 12, zIndex: 1 }),
      done: line({ strokeColor: NAV_COLORS.done, strokeWeight: 8, zIndex: 2 }),
      aheadCasing: line({ strokeColor: NAV_COLORS.routeCasing, strokeWeight: 13, zIndex: 3 }),
      ahead: line({ strokeColor: NAV_COLORS.route, strokeWeight: 9, zIndex: 4 }),
      arrowCasing: line({ strokeColor: NAV_COLORS.arrowCasing, strokeWeight: 15, zIndex: 5, icons: [arrowHead(NAV_COLORS.arrowCasing, 5)] }),
      arrow: line({ strokeColor: NAV_COLORS.arrow, strokeWeight: 10, zIndex: 6, icons: [arrowHead(NAV_COLORS.arrow, 3.6)] }),
    };
    lines.current = l;
    return () => {
      Object.values(l).forEach((pl) => pl.setMap(null));
      lines.current = null;
    };
  }, [map, libs]);

  const along = progress && progress.distanceFromRoute < 30 ? Math.round(progress.along) : 0;
  const step = progress?.step ?? null;
  useEffect(() => {
    const l = lines.current;
    if (!map || !l) return;
    const toPath = (pts: [number, number][]) => pts.map(([lat, lng]) => ({ lat, lng }));
    if (!route) {
      Object.values(l).forEach((pl) => pl.setPath([]));
      return;
    }
    const { done, ahead } = splitRoute(route, along);
    l.doneCasing.setPath(toPath(done));
    l.done.setPath(toPath(done));
    l.aheadCasing.setPath(toPath(ahead));
    l.ahead.setPath(toPath(ahead));
    const arrow = step ? maneuverArrow(route, step) : null;
    l.arrowCasing.setPath(arrow ? toPath(arrow) : []);
    l.arrow.setPath(arrow ? toPath(arrow) : []);
  }, [map, route, along, step]);

  useEffect(() => {
    if (!map || radars.length === 0) return;
    const markers = radars.map(
      (r) => new libs.marker.AdvancedMarkerElement({ map, position: { lat: r.lat, lng: r.lng }, content: radarElement(r.max), title: "Radar", zIndex: 900 }),
    );
    return () => markers.forEach((mk) => (mk.map = null));
  }, [map, radars, libs]);

  const targetsKey = targets.map((t) => `${t.location.lat},${t.location.lng},${t.label}`).join("|");
  useEffect(() => {
    if (!map || !targetsKey) return;
    const markers = targetsKey.split("|").map((t) => {
      const [lat, lng, ...rest] = t.split(",");
      const num = houseNumber(rest.join(","));
      return new libs.marker.AdvancedMarkerElement({ map, position: { lat: Number(lat), lng: Number(lng) }, content: targetPin(num !== null ? String(num) : "") });
    });
    return () => markers.forEach((mk) => (mk.map = null));
  }, [map, targetsKey, libs]);

  // Icono elegido en «Capas del mapa»: se cambia al momento.
  const iconStyle = useNavIconStyle();
  const iconRef = useRef(iconStyle);
  useEffect(() => {
    iconRef.current = iconStyle;
    if (meRef.current) meRef.current.arrow.innerHTML = navIconSvg(iconStyle);
  }, [iconStyle]);

  // Posición y cámara.
  useEffect(() => {
    if (!map || !fix) return;
    const onRoute = progress && progress.distanceFromRoute < 30;
    const [lat, lng] = onRoute ? progress.point : [fix.lat, fix.lng];
    const moving = fix.speed !== null && fix.speed > 2 && fix.heading !== null;
    const heading = onRoute ? progress.bearing : moving ? fix.heading! : headingRef.current;
    headingRef.current = heading;

    if (!meRef.current) {
      const { el, arrow } = meMarker(iconRef.current);
      meRef.current = { marker: new libs.marker.AdvancedMarkerElement({ map, position: { lat, lng }, content: el, zIndex: 2000 }), arrow };
    } else meRef.current.marker.position = { lat, lng };
    meRef.current.arrow.style.transform = `rotate(${heading - (map.getHeading() ?? 0)}deg)`;

    if (!follow) return;
    const speed = fix.speed ?? 0;
    const zoom = speed > 22 ? 15 : speed > 14 ? 16 : 17;
    const northUp = view === "north" || flat;
    const tilt = flat ? 0 : tiltFor(view);
    // Mapa girado: el vehículo, en la parte de abajo (el centro va un poco por delante).
    const h = map.getDiv().clientHeight;
    const center = northUp ? { lat, lng } : offsetPoint({ lat, lng }, heading, h * (tilt ? 0.175 : 0.22) * metersPerPixel(lat, zoom));
    animateCamera(map, { ...center, heading: northUp ? 0 : heading, zoom, tilt }, anim);
  }, [map, fix, progress, follow, libs, view, flat]);

  useEffect(
    () => () => {
      if (meRef.current) meRef.current.marker.map = null;
      meRef.current = null;
    },
    [map],
  );

  return (
    <div className="absolute inset-0">
      <div ref={container} className="h-full w-full" />
    </div>
  );
}

/** Lleva la cámara a `to` en 900 ms, girando por el lado corto. */
function animateCamera(map: google.maps.Map, to: Camera, anim: { current: Anim }) {
  const a = anim.current;
  const now = performance.now();
  if (a.raf !== null) {
    cancelAnimationFrame(a.raf);
    a.raf = null;
    // Si los fotogramas no llegan (móvil muy cargado o app en segundo plano), se salta al destino.
    if (now - a.lastFrame > 400) {
      map.moveCamera({ center: { lat: to.lat, lng: to.lng }, heading: to.heading, zoom: to.zoom, tilt: to.tilt });
      a.lastFrame = now;
      return;
    }
  } else a.lastFrame = now;
  const c = map.getCenter();
  if (!c) return;
  const from: Camera = { lat: c.lat(), lng: c.lng(), heading: map.getHeading() ?? 0, zoom: map.getZoom() ?? to.zoom, tilt: map.getTilt() ?? to.tilt };
  const turn = ((((to.heading - from.heading) % 360) + 540) % 360) - 180;
  const t0 = now;
  const step = (t1: number) => {
    a.lastFrame = t1;
    const t = Math.min(1, (t1 - t0) / 900);
    const k = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    map.moveCamera({
      center: { lat: from.lat + (to.lat - from.lat) * k, lng: from.lng + (to.lng - from.lng) * k },
      heading: from.heading + turn * k,
      zoom: from.zoom + (to.zoom - from.zoom) * k,
      tilt: from.tilt + (to.tilt - from.tilt) * k,
    });
    a.raf = t < 1 ? requestAnimationFrame(step) : null;
  };
  a.raf = requestAnimationFrame(step);
}

function meMarker(style: NavIconStyle): { el: HTMLElement; arrow: HTMLElement } {
  const el = document.createElement("div");
  el.style.transform = "translateY(50%)";
  const arrow = document.createElement("div");
  arrow.style.transition = "transform 300ms linear";
  arrow.style.filter = "drop-shadow(0 1px 2px rgba(0,0,0,.35))";
  arrow.innerHTML = navIconSvg(style);
  el.appendChild(arrow);
  return { el, arrow };
}

/** Destino: chincheta roja como la de Google Maps, con el número del portal debajo. */
function targetPin(label: string): HTMLElement {
  const el = document.createElement("div");
  el.style.cssText = "display:flex;flex-direction:column;align-items:center;transform:translateY(calc(100% - 40px))";
  el.innerHTML = `<svg width="30" height="40" viewBox="0 0 30 40" aria-hidden="true"><path d="M15 39C15 39 2 23.5 2 14a13 13 0 0 1 26 0c0 9.5-13 25-13 25Z" fill="#ea4335" stroke="#a50e0e" stroke-width="1.5"/><circle cx="15" cy="14" r="5" fill="#a50e0e"/></svg>${
    label ? `<span style="margin-top:1px;padding:0 5px;border-radius:6px;background:#fff;font:700 13px system-ui,sans-serif;color:#202124;box-shadow:0 1px 3px rgba(0,0,0,.3)">${label}</span>` : ""
  }`;
  return el;
}
