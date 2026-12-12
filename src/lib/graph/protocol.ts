import type { LatLng, TravelMode } from "../types";
import type { RoutePath } from "./router.ts";

/** Mensajes entre la página y el Web Worker del motor de rutas. */
export type RouterRequest =
  /** Descarga (si hace falta) y prepara el mapa de calles de ese modo (sin `mode`, el de coche). */
  | { id: number; type: "load"; mode?: TravelMode }
  | { id: number; type: "matrix"; points: LatLng[] }
  | { id: number; type: "paths"; points: LatLng[] }
  /** Ruta desde donde está el vehículo; `heading` (grados) evita mandar a dar media vuelta sin necesidad. */
  | { id: number; type: "route"; from: LatLng; heading: number | null; to: LatLng; mode?: TravelMode }
  /** Calle más cercana a cada punto (rumbo y nombre), para decir a qué lado queda cada portal. */
  | { id: number; type: "streets"; points: LatLng[] };

export type StreetsResponse = ({ point: LatLng; bearing: number; name: string; distance: number } | null)[];

export type MatrixResponse = {
  /** Segundos de i a j; null si no se puede llegar. */
  seconds: (number | null)[][];
  /** Metros de cada punto a la calle más cercana; null si está fuera de la zona del mapa. */
  snapMeters: (number | null)[];
};

/** Un tramo por cada par de puntos consecutivos; null si no hay camino. */
export type PathsResponse = (RoutePath | null)[];

export type RouterResponse = { id: number; ok: true; result: unknown } | { id: number; ok: false; error: string };
