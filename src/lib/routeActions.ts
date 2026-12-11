/**
 * Acciones del menú de rutas: crear, abrir, duplicar y borrar. Mantienen sincronizadas la
 * ruta abierta (useRoute) y la lista de rutas guardadas (useRoutes).
 */

import { copyStops, dayKey, type RouteData, type SavedRoute, useRoutes } from "./routes";
import { useRoute } from "./store";
import type { Stop } from "./types";

export function currentData(): RouteData {
  const { start, stops, endMode, startTime, optimized } = useRoute.getState();
  return { start, stops, endMode, startTime, optimized };
}

/**
 * Al abrir la app: si aún no hay ruta guardada (primera vez con el menú), la que ya había
 * se guarda como la de hoy. Después, cada cambio de la ruta abierta se guarda solo.
 * Devuelve la función para dejar de escuchar.
 */
export function startRouteSync(): () => void {
  const routes = useRoutes.getState();
  const current = routes.routes.find((r) => r.id === routes.currentId);
  if (!current) {
    const data = currentData();
    routes.create({ date: dayKey(new Date()) });
    useRoutes.getState().saveCurrent(data);
  }
  return useRoute.subscribe((s, prev) => {
    if (s.stops === prev.stops && s.start === prev.start && s.endMode === prev.endMode && s.startTime === prev.startTime && s.optimized === prev.optimized) return;
    useRoutes.getState().saveCurrent(currentData());
  });
}

/** Crea una ruta y la abre. Conserva la salida, la hora y cómo acaba la ruta anterior: suelen repetirse. */
export function createRoute(opts: { name?: string; date: string; stops?: Stop[] }): SavedRoute {
  const prev = currentData();
  useRoutes.getState().saveCurrent(prev);
  const created = useRoutes.getState().create({ ...opts, stops: opts.stops ? copyStops(opts.stops) : [] });
  const data: RouteData = { ...created.data, start: prev.start, endMode: prev.endMode, startTime: prev.startTime };
  useRoutes.getState().saveCurrent(data);
  useRoute.getState().loadRoute(data);
  return { ...created, data };
}

export function openRoute(id: string): void {
  const routes = useRoutes.getState();
  if (routes.currentId === id) return;
  routes.saveCurrent(currentData());
  const route = routes.open(id);
  if (route) useRoute.getState().loadRoute(route.data);
}

export function duplicateRoute(id: string): void {
  const route = useRoutes.getState().routes.find((r) => r.id === id);
  if (route) createRoute({ date: dayKey(new Date()), stops: route.data.stops });
}

/** Borra la ruta; si era la abierta, se abre la más reciente que quede (o una nueva de hoy). */
export function deleteRoute(id: string): void {
  const routes = useRoutes.getState();
  const wasCurrent = routes.currentId === id;
  routes.remove(id);
  if (!wasCurrent) return;
  const next = [...useRoutes.getState().routes].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)[0];
  if (next) {
    useRoutes.getState().open(next.id);
    useRoute.getState().loadRoute(next.data);
  } else {
    const fresh = useRoutes.getState().create({ date: dayKey(new Date()) });
    useRoute.getState().loadRoute(fresh.data);
  }
}

/** Añade paradas de una ruta anterior a la ruta abierta. */
export function addStopsToCurrent(stops: Stop[]): void {
  const st = useRoute.getState();
  st.setStops([...st.stops, ...copyStops(stops)], false);
}
