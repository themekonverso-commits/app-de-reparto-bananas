/**
 * Lo que dibujan los mapas de planificación (el de Google y el propio): los puntos numerados en
 * orden de reparto y el recorrido por las calles, calculado con el motor propio en un Web Worker.
 */

"use client";

import { useEffect, useMemo, useState } from "react";
import { pendingStops } from "./route";
import { useRoute } from "./store";
import type { LatLng } from "./types";

export type ShapePoint = { location: LatLng; label: string; kind: "start" | "stop" };

export function useRouteShape(): {
  points: ShapePoint[];
  /** Recorrido [lat, lng]; por las calles si `onRoads`, si no, en línea recta entre paradas. */
  line: [number, number][];
  onRoads: boolean;
  /** Cambia cuando cambia el conjunto de puntos (para volver a encuadrar). */
  pointKey: string;
} {
  const start = useRoute((s) => s.start);
  const stops = useRoute((s) => s.stops);
  const endMode = useRoute((s) => s.endMode);
  const [road, setRoad] = useState<{ key: string; coords: [number, number][] } | null>(null);

  const points = useMemo<ShapePoint[]>(
    () => [
      ...(start ? [{ location: start.location, label: "S", kind: "start" as const }] : []),
      ...pendingStops(stops).map((s, i) => ({ location: s.location, label: String(i + 1), kind: "stop" as const })),
    ],
    [start, stops],
  );
  const ordered = [...points.map((p) => p.location), ...(start && endMode === "return" ? [start.location] : [])];
  const orderKey = ordered.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join("|");

  useEffect(() => {
    const pts = parseKey(orderKey);
    if (pts.length < 2) return;
    let cancelled = false;
    import("./graph/client")
      .then(({ routePaths }) => routePaths(pts))
      .then((legs) => {
        if (cancelled || legs.some((l) => l === null)) return;
        setRoad({ key: orderKey, coords: legs.flatMap((l, i) => (i > 0 ? l!.coords.slice(1) : l!.coords)) });
      })
      .catch(() => {
        // Sin mapa de calles (p. ej. sin conexión la primera vez): se queda la línea recta.
      });
    return () => {
      cancelled = true;
    };
  }, [orderKey]);

  const onRoads = Boolean(road && road.key === orderKey);
  const line = useMemo(() => (onRoads ? road!.coords : parseKey(orderKey).map((p) => [p.lat, p.lng] as [number, number])), [onRoads, road, orderKey]);
  const pointKey = points
    .map((p) => `${p.location.lat.toFixed(5)},${p.location.lng.toFixed(5)}`)
    .sort()
    .join("|");
  return { points, line, onRoads, pointKey };
}

function parseKey(key: string): LatLng[] {
  if (!key) return [];
  return key.split("|").map((t) => {
    const [lat, lng] = t.split(",").map(Number);
    return { lat, lng };
  });
}
