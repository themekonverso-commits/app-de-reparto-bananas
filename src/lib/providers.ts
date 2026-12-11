import { buildMatrix, type MatrixResult } from "./matrix";
import { UNREACHABLE_SECONDS, type LatLng } from "./types";

/**
 * Capa de proveedores: el resto de la app pide tiempos de viaje sin saber de dónde salen.
 * - "local": motor de rutas propio sobre las calles de OpenStreetMap (graph/), funciona sin conexión.
 * - "demo": estimación en línea recta; solo para pruebas o si el motor no puede cargarse.
 */
export type TravelTimeProvider = {
  id: "demo" | "local";
  getMatrix(points: LatLng[]): Promise<MatrixResult>;
};

const DEMO_SPEED_KMH = 25; // velocidad media urbana supuesta
const DEMO_DETOUR = 1.35; // las calles no van en línea recta

export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const demoProvider: TravelTimeProvider = {
  id: "demo",
  getMatrix: (points) =>
    buildMatrix(points, async (origins, destinations) =>
      origins.flatMap((o, oi) =>
        destinations.map((d, di) => ({
          originIndex: oi,
          destinationIndex: di,
          durationSeconds: ((haversineKm(o, d) * DEMO_DETOUR) / DEMO_SPEED_KMH) * 3600,
        })),
      ),
    ),
};

export const localProvider: TravelTimeProvider = {
  id: "local",
  async getMatrix(points) {
    // Import dinámico: el worker solo se crea en el navegador y cuando hace falta.
    const { routeMatrix } = await import("./graph/client");
    const { seconds, snapMeters } = await routeMatrix(points);
    let unreachablePairs = 0;
    const matrix = seconds.map((row, i) =>
      row.map((v, j) => {
        if (i === j) return 0;
        if (v === null) {
          unreachablePairs++;
          return UNREACHABLE_SECONDS;
        }
        return v;
      }),
    );
    return { matrix, unreachablePairs, snapMeters };
  },
};
