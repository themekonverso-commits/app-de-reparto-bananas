/**
 * Rutas guardadas: cada día de reparto es una ruta con nombre y fecha. La ruta abierta se
 * edita en useRoute (store.ts) y se copia aquí con cada cambio, así nada se pierde al
 * crear otra o al cerrar la app. Todo queda en el teléfono (localStorage).
 */

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { EndMode, StartPoint, Stop } from "./types.ts";

/** Lo que se guarda de una ruta (sin la matriz de tiempos, que se recalcula). */
export type RouteData = {
  start: StartPoint | null;
  stops: Stop[];
  endMode: EndMode;
  startTime: string;
  optimized: boolean;
};

export type SavedRoute = {
  id: string;
  name: string;
  /** Día de la ruta, "AAAA-MM-DD" en hora local. */
  date: string;
  createdAt: number;
  /** Cuándo se marcó como completada. */
  completedAt?: number;
  data: RouteData;
};

export const EMPTY_ROUTE: RouteData = { start: null, stops: [], endMode: "open", startTime: "09:00", optimized: false };

const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

/** Fecha local como "AAAA-MM-DD". */
export function dayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** "AAAA-MM-DD" → Date a mediodía local (evita saltos por cambio de hora). */
export function parseDay(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

export const weekday = (key: string) => parseDay(key).toLocaleDateString("es-ES", { weekday: "long" });

/** "05-dic" */
export function shortDay(key: string): string {
  const d = parseDay(key);
  const month = d.toLocaleDateString("es-ES", { month: "short" }).replace(".", "");
  return `${String(d.getDate()).padStart(2, "0")}-${month}`;
}

/** "sáb 05 de dic" */
export function longDay(key: string): string {
  const d = parseDay(key);
  const wd = d.toLocaleDateString("es-ES", { weekday: "short" }).replace(".", "");
  const month = d.toLocaleDateString("es-ES", { month: "short" }).replace(".", "");
  return `${wd} ${String(d.getDate()).padStart(2, "0")} de ${month}`;
}

/** Nombre por defecto: el día de la semana, y si ya hay rutas ese día, "sábado Ruta 2". */
export function defaultRouteName(date: string, routes: Pick<SavedRoute, "date">[]): string {
  const day = weekday(date);
  const same = routes.filter((r) => r.date === date).length;
  return same === 0 ? day : `${day} Ruta ${same + 1}`;
}

/** Grupos del menú, como en la referencia: Hoy, Mañana, Ayer, Esta semana, y luego por mes. */
export function groupRoutes(routes: SavedRoute[], today: Date): { title: string; routes: SavedRoute[] }[] {
  const t = dayKey(today);
  const diff = (key: string) => Math.round((parseDay(key).getTime() - parseDay(t).getTime()) / 86_400_000);
  const monday = new Date(parseDay(t));
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const title = (r: SavedRoute) => {
    const n = diff(r.date);
    if (n === 0) return "Hoy";
    if (n === 1) return "Mañana";
    if (n > 1) return "Próximas";
    if (n === -1) return "Ayer";
    if (parseDay(r.date) >= monday) return "A comienzos de esta semana";
    const d = parseDay(r.date);
    return d.toLocaleDateString("es-ES", { month: "short", year: "numeric" }).replace(".", "");
  };
  const sorted = [...routes].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  // Las de días futuros arriba, luego hoy y hacia atrás.
  const order = (r: SavedRoute) => (diff(r.date) > 1 ? 0 : diff(r.date) === 1 ? 1 : 2);
  sorted.sort((a, b) => order(a) - order(b));
  const groups: { title: string; routes: SavedRoute[] }[] = [];
  for (const r of sorted) {
    const name = title(r);
    const last = groups.at(-1);
    if (last?.title === name) last.routes.push(r);
    else groups.push({ title: name, routes: [r] });
  }
  return groups;
}

/** Paradas de otra ruta para empezar una nueva: pendientes otra vez, con ids nuevos. */
export function copyStops(stops: Stop[]): Stop[] {
  return stops.map((s) => ({ ...s, id: newId(), done: false, outcome: undefined, failReason: undefined }));
}

type RoutesState = {
  routes: SavedRoute[];
  currentId: string | null;
  /** Guarda los datos de la ruta abierta. */
  saveCurrent(data: RouteData): void;
  /** Crea una ruta y la deja abierta; devuelve sus datos para cargarlos. */
  create(opts: { name?: string; date: string; stops?: Stop[] }): SavedRoute;
  open(id: string): SavedRoute | null;
  rename(id: string, name: string): void;
  remove(id: string): void;
  setCompleted(id: string, completed: boolean): void;
};

export const useRoutes = create<RoutesState>()(
  persist(
    (set, get) => ({
      routes: [],
      currentId: null,

      saveCurrent: (data) =>
        set((s) => {
          if (!s.currentId) return s;
          return { routes: s.routes.map((r) => (r.id === s.currentId ? { ...r, data } : r)) };
        }),

      create: ({ name, date, stops }) => {
        const route: SavedRoute = {
          id: newId(),
          name: name?.trim() || defaultRouteName(date, get().routes),
          date,
          createdAt: Date.now(),
          data: { ...EMPTY_ROUTE, stops: stops ?? [] },
        };
        set((s) => ({ routes: [...s.routes, route], currentId: route.id }));
        return route;
      },

      open: (id) => {
        const route = get().routes.find((r) => r.id === id) ?? null;
        if (route) set({ currentId: id });
        return route;
      },

      rename: (id, name) => set((s) => ({ routes: s.routes.map((r) => (r.id === id && name.trim() ? { ...r, name: name.trim() } : r)) })),

      remove: (id) => set((s) => ({ routes: s.routes.filter((r) => r.id !== id), currentId: s.currentId === id ? null : s.currentId })),

      setCompleted: (id, completed) =>
        set((s) => ({
          routes: s.routes.map((r) => (r.id === id ? { ...r, completedAt: completed ? Date.now() : undefined } : r)),
        })),
    }),
    { name: "rutavoz-routes", version: 1, storage: createJSONStorage(() => localStorage) },
  ),
);
