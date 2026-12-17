import { describe, expect, it } from "vitest";
import { paradasCerradas } from "./ruta";
import type { Entrega } from "./tipos";
import type { Stop } from "../types";

const parada = (id: string, done = false) => ({ id, done }) as unknown as Stop;
const entrega = (id: string, status: string) =>
  ({ id, status }) as unknown as Entrega;

describe("paradasCerradas", () => {
  it("quita del mapa las entregadas, fallidas y las que ya no están", () => {
    const stops = [parada("a"), parada("b"), parada("c"), parada("d", true)];
    const entregas = [entrega("a", "en_camino"), entrega("b", "entregada")];
    expect(paradasCerradas(stops, entregas)).toEqual(["b", "c"]);
  });
  it("no toca las abiertas", () => {
    expect(
      paradasCerradas([parada("a")], [entrega("a", "en_destino")]),
    ).toEqual([]);
  });
});
