import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { moveStop, type CachedMatrix } from "./route";
import type { RouteData } from "./routes";
import { MAX_STOPS, type EndMode, type StartPoint, type Stop } from "./types";

export type NewStop = Pick<Stop, "label" | "location"> & Partial<Omit<Stop, "id" | "label" | "location">>;

type RouteState = {
  start: StartPoint | null;
  stops: Stop[];
  endMode: EndMode;
  startTime: string; // "HH:MM"
  matrix: CachedMatrix | null;
  /** true cuando el orden actual sale del optimizador y no se ha tocado después. */
  optimized: boolean;

  setStart(start: StartPoint | null): void;
  /** Si la dirección ya está pendiente, suma un paquete a esa parada (merged = paquetes que tiene ahora). */
  addStop(stop: NewStop): { ok: true; id: string; merged?: number } | { ok: false; reason: string };
  updateStop(id: string, patch: Partial<Omit<Stop, "id">>): void;
  removeStop(id: string): void;
  moveStop(id: string, toIndex: number): void;
  setStops(stops: Stop[], optimized: boolean): void;
  setMatrix(matrix: CachedMatrix | null): void;
  setEndMode(mode: EndMode): void;
  setStartTime(time: string): void;
  clearRoute(): void;
  /** Abre otra ruta guardada (los tiempos se recalculan). */
  loadRoute(data: RouteData): void;
};

const sameLocation = (a?: { lat: number; lng: number }, b?: { lat: number; lng: number }) =>
  !!a && !!b && Math.abs(a.lat - b.lat) < 1e-7 && Math.abs(a.lng - b.lng) < 1e-7;

const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export const useRoute = create<RouteState>()(
  persist(
    (set, get) => ({
      start: null,
      stops: [],
      endMode: "open",
      startTime: "09:00",
      matrix: null,
      optimized: false,

      setStart: (start) =>
        set((s) => ({
          start,
          optimized: false,
          // La matriz guarda la salida con un id fijo: si la salida se mueve, sus tiempos ya no valen.
          matrix: sameLocation(s.start?.location, start?.location) ? s.matrix : null,
        })),

      addStop: (stop) => {
        const { stops } = get();
        const dup = stops.find(
          (s) =>
            !s.done &&
            ((stop.placeId && s.placeId === stop.placeId) ||
              (Math.abs(s.location.lat - stop.location.lat) < 1e-6 && Math.abs(s.location.lng - stop.location.lng) < 1e-6)),
        );
        if (dup) {
          const packages = (dup.packages ?? 1) + (stop.packages ?? 1);
          set({ stops: stops.map((s) => (s.id === dup.id ? { ...s, packages } : s)) });
          return { ok: true, id: dup.id, merged: packages };
        }
        if (stops.filter((s) => !s.done).length >= MAX_STOPS) {
          return { ok: false, reason: `Máximo ${MAX_STOPS} paradas por ruta.` };
        }
        const id = newId();
        set({
          stops: [...stops, { id, position: "auto", serviceMinutes: 2, done: false, ...stop }],
          optimized: false,
        });
        return { ok: true, id };
      },

      updateStop: (id, patch) =>
        set((s) => ({
          stops: s.stops.map((st) => (st.id === id ? { ...st, ...patch } : st)),
          // Cambiar dónde va la parada invalida el orden optimizado.
          optimized: "position" in patch || "location" in patch ? false : s.optimized,
          // Una parada que se mueve de sitio deja la matriz con tiempos de su sitio anterior.
          matrix: "location" in patch ? null : s.matrix,
        })),

      removeStop: (id) => set((s) => ({ stops: s.stops.filter((st) => st.id !== id) })),

      moveStop: (id, toIndex) => set((s) => ({ stops: moveStop(s.stops, id, toIndex), optimized: false })),

      setStops: (stops, optimized) => set({ stops, optimized }),
      setMatrix: (matrix) => set({ matrix }),
      setEndMode: (endMode) => set({ endMode, optimized: false }),
      setStartTime: (startTime) => set({ startTime }),
      clearRoute: () => set({ stops: [], matrix: null, optimized: false }),
      loadRoute: ({ start, stops, endMode, startTime, optimized }) => set({ start, stops, endMode, startTime, optimized, matrix: null }),
    }),
    {
      name: "rutavoz-route",
      version: 1,
      storage: createJSONStorage(() => localStorage),
    },
  ),
);
