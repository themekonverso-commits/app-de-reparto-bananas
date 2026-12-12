/**
 * Tu posición en tiempo real para el mapa de planificación. El navegador pide el permiso de
 * ubicación la primera vez; si se deniega, la app sigue funcionando sin el punto azul.
 */

"use client";

import { useCallback, useEffect, useState } from "react";
import type { LatLng } from "./types";

export type MyLocation = LatLng & {
  /** Precisión en metros. */
  accuracy: number;
  /** Rumbo en grados si el teléfono se mueve; si no, null. */
  heading: number | null;
};

export type MyLocationStatus = "asking" | "ok" | "denied" | "unavailable";

export function useMyLocation(): { location: MyLocation | null; status: MyLocationStatus; retry(): void } {
  const [location, setLocation] = useState<MyLocation | null>(null);
  const [status, setStatus] = useState<MyLocationStatus>("asking");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!("geolocation" in navigator)) {
      queueMicrotask(() => setStatus("unavailable"));
      return;
    }
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const c = pos.coords;
        setLocation({
          lat: c.latitude,
          lng: c.longitude,
          accuracy: c.accuracy,
          heading: c.heading !== null && !Number.isNaN(c.heading) && (c.speed ?? 0) > 1 ? c.heading : null,
        });
        setStatus("ok");
      },
      (err) => {
        // Sin permiso no hay punto; sin señal se conserva el último y se sigue intentando.
        if (err.code === err.PERMISSION_DENIED) {
          setLocation(null);
          setStatus("denied");
        }
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [attempt]);

  const retry = useCallback(() => {
    setStatus("asking");
    setAttempt((a) => a + 1);
  }, []);

  return { location, status, retry };
}

/** Punto azul de «estás aquí», como el de cualquier mapa. */
export function myLocationDot(): HTMLElement {
  const el = document.createElement("div");
  el.setAttribute("aria-label", "Tu ubicación");
  el.style.cssText = "position:relative;width:18px;height:18px";
  el.innerHTML =
    '<span style="position:absolute;inset:-9px;border-radius:50%;background:rgba(26,115,232,.22)"></span>' +
    '<span style="position:absolute;inset:0;border-radius:50%;background:#1a73e8;border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)"></span>';
  return el;
}
