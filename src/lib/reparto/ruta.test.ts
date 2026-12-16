import { describe, expect, it } from "vitest";
import { START_ID, type CachedMatrix } from "../route";
import type { Stop } from "../types";
import { aParada, mismoOrden, mover, ordenOptimo } from "./ruta";
import { consultaDireccion } from "./situar";
import type { Entrega } from "./tipos";

const parada = (id: string): Stop => ({ id, label: id, location: { lat: 0, lng: 0 }, position: "auto", serviceMinutes: 3, done: false });

describe("ruta de reparto", () => {
  it("propone ir primero a la parada más cercana y encadenar las demás", () => {
    // Salida S; A a 10 min, B a 2 min, C a 6 min; B–C 3 min, C–A 3 min, B–A 9 min.
    const m = (min: number) => min * 60;
    const matriz: CachedMatrix = {
      ids: [START_ID, "A", "B", "C"],
      source: "demo",
      seconds: [
        [0, m(10), m(2), m(6)],
        [m(10), 0, m(9), m(3)],
        [m(2), m(9), 0, m(3)],
        [m(6), m(3), m(3), 0],
      ],
    };
    expect(ordenOptimo([parada("A"), parada("B"), parada("C")], matriz)).toEqual(["B", "C", "A"]);
  });

  it("compara órdenes y mueve una parada", () => {
    expect(mismoOrden(["a", "b"], ["a", "b"])).toBe(true);
    expect(mismoOrden(["a", "b"], ["b", "a"])).toBe(false);
    expect(mover(["a", "b", "c"], "c", 0)).toEqual(["c", "a", "b"]);
    expect(mover(["a", "b", "c"], "a", 5)).toEqual(["b", "c", "a"]);
    expect(mover(["a", "b"], "x", 0)).toEqual(["a", "b"]);
  });

  it("convierte una entrega situada en parada del motor", () => {
    const e = { id: "e1", order: { name: "#1001" }, address: { address1: "Calle Feria 12", address2: "Piso 1", zip: "41003", city: "Sevilla", province: null } } as Entrega;
    expect(aParada(e, { location: { lat: 37.4, lng: -5.99 }, aproximada: false })).toMatchObject({ id: "e1", label: "Calle Feria 12", location: { lat: 37.4, lng: -5.99 }, done: false });
  });

  it("busca la calle y el número sin el piso", () => {
    const a = { address2: null, zip: "41003", province: null };
    expect(consultaDireccion({ ...a, address1: "Calle Feria 12, piso 3 puerta B", city: "Sevilla" })).toBe("Calle Feria 12, Sevilla");
    expect(consultaDireccion({ ...a, address1: "Avenida de la Buhaira 10", city: "Sevilla" })).toBe("Avenida de la Buhaira 10, Sevilla");
    expect(consultaDireccion({ ...a, address1: "Calle Real 5 Bloque 2", city: "Camas" })).toBe("Calle Real 5, Camas");
  });
});
