import { describe, expect, it } from "vitest";
import { copyStops, dayKey, defaultRouteName, groupRoutes, longDay, shortDay, type SavedRoute } from "./routes";
import type { Stop } from "./types";

const route = (id: string, date: string, createdAt = 0): SavedRoute => ({
  id,
  name: id,
  date,
  createdAt,
  data: { start: null, stops: [], endMode: "open", startTime: "09:00", optimized: false },
});

describe("rutas guardadas", () => {
  it("fechas como en el menú", () => {
    expect(dayKey(new Date(2026, 11, 5, 23, 30))).toBe("2026-12-05");
    expect(shortDay("2026-12-05")).toBe("05-dic");
    expect(longDay("2026-12-05")).toBe("sáb 05 de dic");
  });

  it("nombre por defecto: el día, y si se repite, Ruta 2, Ruta 3", () => {
    expect(defaultRouteName("2026-12-05", [])).toBe("sábado");
    expect(defaultRouteName("2026-12-05", [{ date: "2026-12-05" }])).toBe("sábado Ruta 2");
    expect(defaultRouteName("2026-12-05", [{ date: "2026-12-05" }, { date: "2026-12-05" }, { date: "2026-12-04" }])).toBe("sábado Ruta 3");
  });

  it("se agrupan por día: hoy, esta semana y luego por mes", () => {
    const today = new Date(2026, 11, 5, 10); // sábado
    const groups = groupRoutes(
      [route("vie", "2026-12-04"), route("hoy", "2026-12-05"), route("lun", "2026-11-30"), route("abr", "2023-04-01"), route("man", "2026-12-06")],
      today,
    );
    expect(groups.map((g) => [g.title, g.routes.map((r) => r.id)])).toEqual([
      ["Mañana", ["man"]],
      ["Hoy", ["hoy"]],
      ["Ayer", ["vie"]],
      ["A comienzos de esta semana", ["lun"]],
      ["abr 2023", ["abr"]],
    ]);
  });

  it("dentro del mismo día, la más nueva primero", () => {
    const groups = groupRoutes([route("a", "2026-12-05", 1), route("b", "2026-12-05", 2)], new Date(2026, 11, 5));
    expect(groups[0].routes.map((r) => r.id)).toEqual(["b", "a"]);
  });

  it("al copiar paradas vuelven a estar pendientes, con ids nuevos", () => {
    const stop: Stop = { id: "x", label: "Feria 45", location: { lat: 1, lng: 2 }, position: "auto", serviceMinutes: 2, done: true, outcome: "failed", color: "blue" };
    const [copy] = copyStops([stop]);
    expect(copy).toMatchObject({ label: "Feria 45", done: false, color: "blue" });
    expect(copy.id).not.toBe("x");
    expect(copy.outcome).toBeUndefined();
  });
});
