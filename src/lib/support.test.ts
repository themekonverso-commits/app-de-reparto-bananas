import { describe, expect, it } from "vitest";
import { atTime, computeEtas, windowStatus } from "./eta";
import { buildMatrix, planMatrixBlocks, type FetchBlock } from "./matrix";
import { googleMapsUrl, wazeUrl } from "./navigation";
import { UNREACHABLE_SECONDS, type LatLng } from "./types";

const p = (lat: number, lng: number): LatLng => ({ lat, lng });

describe("navigation", () => {
  it("genera el enlace de Google Maps con destino y paradas intermedias codificadas", () => {
    const url = googleMapsUrl([p(37.3891, -5.9845), p(37.38, -5.97), p(37.4, -6)]);
    const u = new URL(url);
    expect(u.origin + u.pathname).toBe("https://www.google.com/maps/dir/");
    expect(u.searchParams.get("api")).toBe("1");
    expect(u.searchParams.get("destination")).toBe("37.400000,-6.000000");
    expect(u.searchParams.get("waypoints")).toBe("37.389100,-5.984500|37.380000,-5.970000");
    expect(u.searchParams.get("travelmode")).toBe("driving");
    expect(url).toContain("waypoints=37.389100%2C-5.984500%7C");
  });

  it("omite waypoints cuando solo hay destino", () => {
    expect(new URL(googleMapsUrl([p(1, 2)])).searchParams.has("waypoints")).toBe(false);
  });

  it("no permite más de 3 paradas intermedias (límite en el móvil)", () => {
    expect(() => googleMapsUrl([p(1, 1), p(2, 2), p(3, 3), p(4, 4)])).not.toThrow();
    expect(() => googleMapsUrl([p(1, 1), p(2, 2), p(3, 3), p(4, 4), p(5, 5)])).toThrow(/3/);
    expect(() => googleMapsUrl([])).toThrow();
  });

  it("genera el enlace de Waze a un único destino", () => {
    expect(wazeUrl(p(37.3891, -5.9845))).toBe("https://waze.com/ul?ll=37.389100,-5.984500&navigate=yes");
  });
});

describe("matrix", () => {
  it("trocea 51 puntos en bloques de como máximo 625 elementos y cubre cada pareja una vez", () => {
    const blocks = planMatrixBlocks(51);
    expect(blocks).toHaveLength(9);
    const seen = new Set<string>();
    for (const b of blocks) {
      expect(b.origins.length * b.destinations.length).toBeLessThanOrEqual(625);
      for (const o of b.origins) for (const d of b.destinations) {
        const key = `${o}-${d}`;
        expect(seen.has(key)).toBe(false);
        seen.add(key);
      }
    }
    expect(seen.size).toBe(51 * 51);
  });

  it("monta la matriz completa y marca las parejas sin ruta", async () => {
    const points = Array.from({ length: 30 }, (_, i) => p(i, 0));
    let calls = 0;
    const fetchBlock: FetchBlock = async (origins, destinations) => {
      calls++;
      return origins.flatMap((o, oi) =>
        destinations.map((d, di) => ({
          originIndex: oi,
          destinationIndex: di,
          // Simulamos que de 3 a 7 no hay ruta.
          durationSeconds: o.lat === 3 && d.lat === 7 ? null : Math.abs(o.lat - d.lat) * 60,
        })),
      );
    };
    const { matrix, unreachablePairs } = await buildMatrix(points, fetchBlock);
    expect(calls).toBe(4);
    expect(matrix[0][29]).toBe(29 * 60);
    expect(matrix[28][2]).toBe(26 * 60);
    expect(matrix[3][7]).toBe(UNREACHABLE_SECONDS);
    expect(matrix[5][5]).toBe(0);
    expect(unreachablePairs).toBe(1);
  });

  it("trata como sin ruta los elementos que Google no devuelve", async () => {
    const { matrix, unreachablePairs } = await buildMatrix([p(0, 0), p(1, 1)], async () => []);
    expect(matrix).toEqual([[0, UNREACHABLE_SECONDS], [UNREACHABLE_SECONDS, 0]]);
    expect(unreachablePairs).toBe(2);
  });
});

describe("eta", () => {
  const start = new Date(2026, 11, 4, 9, 0, 0);

  it("suma conducción y tiempo en parada", () => {
    const etas = computeEtas(start, [600, 300], [5, 2]);
    expect(etas[0].arrival.getHours() * 60 + etas[0].arrival.getMinutes()).toBe(9 * 60 + 10);
    expect(etas[0].departure.getMinutes()).toBe(15);
    expect(etas[1].arrival.getMinutes()).toBe(20);
    expect(etas[1].departure.getMinutes()).toBe(22);
  });

  it("espera a que abra la ventana horaria", () => {
    const [eta] = computeEtas(start, [600], [5], [{ start: "10:00", end: "11:00" }]);
    expect(eta.arrival.getHours()).toBe(10);
    expect(eta.arrival.getMinutes()).toBe(0);
  });

  it("detecta llegadas tarde", () => {
    const w = { start: "08:00", end: "09:30" };
    expect(windowStatus(new Date(2026, 11, 4, 9, 29), w)).toBe("ok");
    expect(windowStatus(new Date(2026, 11, 4, 9, 31), w)).toBe("late");
    expect(windowStatus(new Date(), undefined)).toBeUndefined();
  });

  it("rechaza horas mal escritas", () => {
    expect(() => atTime(start, "25:00")).toThrow();
    expect(() => atTime(start, "9:00")).toThrow();
  });
});
