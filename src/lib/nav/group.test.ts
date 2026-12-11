import { describe, expect, it } from "vitest";
import type { Stop } from "../types";
import { biasSameStreet, groupStops, groupSummary, houseNumber, placeItems, sideOf, streetKey, streetName, type NearStreet } from "./group";

const O = { lat: 37.39, lng: -5.99 };
/** x hacia el este, y hacia el norte, en metros desde O. */
const at = (x: number, y: number) => ({ lat: O.lat + y / 110_574, lng: O.lng + x / (111_320 * Math.cos((O.lat * Math.PI) / 180)) });
let n = 0;
const stop = (label: string, x: number, y: number, placeId?: string): Stop => ({
  id: String(++n),
  label,
  placeId,
  location: at(x, y),
  position: "auto",
  serviceMinutes: 2,
  done: false,
});

describe("dirección", () => {
  it("saca número y calle de la etiqueta", () => {
    expect(houseNumber("Calle Feria 45, Sevilla")).toBe(45);
    expect(houseNumber("Calle Feria 45B, Sevilla")).toBe(45);
    expect(houseNumber("Calle Feria s/n, Sevilla")).toBeNull();
    expect(houseNumber("Hospital Virgen del Rocío")).toBeNull();
    expect(streetName("Calle Feria 45B, Sevilla")).toBe("Calle Feria");
    expect(streetName("Calle 28 de Febrero 3, Dos Hermanas")).toBe("Calle 28 de Febrero");
  });

  it("la clave de calle viene del Catastro o del nombre", () => {
    expect(streetKey({ label: "Calle Feria 45, Sevilla", placeId: "cat:812:45" })).toBe("cat:812");
    expect(streetKey({ label: "Calle Feria 12, Sevilla" })).toBe("txt:calle feria|sevilla");
    expect(streetKey({ label: "Plaza de España" })).toBeNull();
  });
});

describe("agrupar paradas", () => {
  it("junta las seguidas de la misma calle y separa las lejanas", () => {
    const groups = groupStops([
      stop("Calle Feria 12, Sevilla", 0, 0, "cat:1:12"),
      stop("Calle Feria 31, Sevilla", 0, 60, "cat:1:31"),
      stop("Calle Feria 24, Sevilla", 0, 120, "cat:1:24"),
      stop("Calle Sol 3, Sevilla", 300, 0, "cat:2:3"),
      stop("Calle Feria 90, Sevilla", 0, 500, "cat:1:90"),
      stop("Calle Feria 140, Sevilla", 0, 900, "cat:1:140"),
    ]);
    expect(groups.map((g) => g.stops.length)).toEqual([3, 1, 1, 1]);
    expect(groups[0].street).toBe("Calle Feria");
  });
});

describe("lado de la calle", () => {
  // Calle que va hacia el norte por x = 0.
  const street = (y: number): NearStreet => ({ point: at(0, y), bearing: 0, name: "Calle Feria", distance: 10 });

  it("según el sentido de la marcha", () => {
    expect(sideOf(street(0), at(10, 0), 0)).toBe("right");
    expect(sideOf(street(0), at(-10, 0), 0)).toBe("left");
    expect(sideOf(street(0), at(10, 0), 180)).toBe("left"); // circulando hacia el sur
    expect(sideOf(street(0), at(0.5, 0), 0)).toBeNull();
  });

  it("decide cada paridad por mayoría y ordena por cercanía", () => {
    const stops = [
      stop("Calle Feria 31, Sevilla", -10, 60),
      stop("Calle Feria 12, Sevilla", 10, 0),
      stop("Calle Feria 45, Sevilla", 8, 90), // mal ubicado: debería estar a la izquierda como los impares
      stop("Calle Feria 33, Sevilla", -10, 70),
      stop("Calle Feria 24, Sevilla", 10, 120),
    ];
    const items = placeItems(
      stops,
      stops.map((s) => street((s.location.lat - O.lat) * 110_574)),
      at(0, -10),
      0,
    );
    expect(items.map((it) => it.number)).toEqual([12, 31, 33, 45, 24]);
    expect(items.map((it) => it.side)).toEqual(["right", "left", "left", "left", "right"]);
    expect(groupSummary("Calle Feria", items)).toBe(
      "Tienes 5 entregas en Calle Feria. Pares a tu derecha: 12 y 24. Impares a tu izquierda: 31, 33 y 45.",
    );
  });
});

describe("optimizar con entregas en la misma calle", () => {
  it("abarata ir entre portales cercanos de la misma calle, nada más", () => {
    const a = stop("Calle Feria 12, Sevilla", 0, 0, "cat:1:12");
    const b = stop("Calle Feria 24, Sevilla", 0, 130, "cat:1:24");
    const c = stop("Calle Sol 3, Sevilla", 0, 60, "cat:2:3");
    const d = stop("Calle Feria 200, Sevilla", 0, 900, "cat:1:200");
    const cached = { ids: ["__start__", a.id, b.id, c.id, d.id], seconds: [0, 1, 2, 3, 4].map(() => [300, 300, 300, 300, 300]), source: "local" as const };
    const biased = biasSameStreet(cached, [a, b, c, d]);
    expect(biased.seconds[1][2]).toBeCloseTo(100, -1); // 130 m a pie
    expect(biased.seconds[2][1]).toBeCloseTo(100, -1);
    expect(biased.seconds[1][3]).toBe(300); // otra calle
    expect(biased.seconds[1][4]).toBe(300); // misma calle, pero lejos
    expect(biased.seconds[0][1]).toBe(300); // desde la salida no cambia
    expect(cached.seconds[1][2]).toBe(300); // la original queda intacta (sirve para las horas)
  });
});
