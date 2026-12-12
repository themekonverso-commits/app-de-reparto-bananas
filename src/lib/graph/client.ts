/** Acceso desde la página al motor de rutas, que corre en un Web Worker. Solo en el navegador. */

import type { LatLng, TravelMode } from "../types";
import type { MatrixResponse, PathsResponse, RouterRequest, RouterResponse, StreetsResponse } from "./protocol.ts";
import type { RoutePath } from "./router.ts";

type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void };

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL("./router.worker.ts", import.meta.url), { type: "module", name: "rutavoz-rutas" });
  worker.onmessage = (event: MessageEvent<RouterResponse>) => {
    const msg = event.data;
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    if (msg.ok) p.resolve(msg.result);
    else p.reject(new Error(msg.error));
  };
  worker.onerror = (event) => {
    const err = new Error(event.message || "El motor de rutas se ha detenido.");
    for (const p of pending.values()) p.reject(err);
    pending.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

type WithoutId<T> = T extends unknown ? Omit<T, "id"> : never;

function call<T>(req: WithoutId<RouterRequest>): Promise<T> {
  const id = nextId++;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
    getWorker().postMessage({ ...req, id } as RouterRequest);
  });
}

/** Descarga (si hace falta) y prepara el mapa de calles para usarlo sin conexión. */
export const prepareRoutes = (mode: TravelMode = "car") => call<null>({ type: "load", mode });

/** Tiempos de conducción entre todos los puntos. */
export const routeMatrix = (points: LatLng[]) => call<MatrixResponse>({ type: "matrix", points });

/** Recorrido por las calles entre cada par de puntos consecutivos. */
export const routePaths = (points: LatLng[]) => call<PathsResponse>({ type: "paths", points });

/** Ruta para navegar desde la posición actual (null si no hay camino o está fuera del mapa). */
export const routeFrom = (from: LatLng, heading: number | null, to: LatLng, mode: TravelMode = "car") =>
  call<RoutePath | null>({ type: "route", from, heading, to, mode });

/** Calle más cercana a cada punto (rumbo y nombre). */
export const nearestStreets = (points: LatLng[]) => call<StreetsResponse>({ type: "streets", points });
