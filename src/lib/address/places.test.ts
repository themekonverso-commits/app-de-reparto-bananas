import { describe, expect, it } from "vitest";
import { categoryOf } from "./placeCategories";
import { mergePlaces, PlaceIndex, type PlaceData } from "./places";
import type { AddressResult } from "./search";

/** Lugares inventados para la prueba (no son datos reales). */
const data: PlaceData = {
  version: 1,
  cats: ["Óptica", "Farmacia", "Supermercado", "Bar"],
  munis: ["Sevilla", "Dos Hermanas"],
  name: ["Óptica Ejemplo", "Farmacia del Centro", "Farmacia Lejana", "Súper Prueba", "Bar La Esquina", "Parking Súper Prueba"],
  cat: [0, 1, 1, 2, 3, 3],
  muni: [0, 0, 1, 0, 0, 0],
  detail: ["Calle Feria 45", "Calle Sierpes 10", "", "Avenida de la Palmera 3", "Calle Feria 2", ""],
  lat: [37_390_000, 37_391_000, 37_285_000, 37_360_000, 37_392_000, 37_360_100],
  lng: [-5_990_000, -5_995_000, -5_922_000, -5_985_000, -5_991_000, -5_985_100],
};
const index = new PlaceIndex(data);
const centre = { lat: 37.39, lng: -5.99 };

describe("buscador de negocios y lugares", () => {
  it("encuentra por nombre, sin tildes y con palabras empezadas", () => {
    expect(index.search("optica ejem")[0].label).toBe("Óptica Ejemplo");
    expect(index.search("ESQUINA")[0].label).toBe("Bar La Esquina");
  });

  it("muestra el tipo y la dirección en el detalle", () => {
    const r = index.search("optica ejemplo")[0];
    expect(r.detail).toBe("Óptica · Calle Feria 45, Sevilla");
    expect(r.kind).toBe("place");
    expect(r.location).toEqual({ lat: 37.39, lng: -5.99 });
  });

  it("con solo el tipo, primero lo más cercano", () => {
    const near = index.search("farmacia", { near: centre });
    expect(near.map((r) => r.label)).toEqual(["Farmacia del Centro", "Farmacia Lejana"]);
    const far = index.search("farmacia", { near: { lat: 37.285, lng: -5.922 } });
    expect(far[0].label).toBe("Farmacia Lejana");
  });

  it("el pueblo acota la búsqueda pero no basta por sí solo", () => {
    expect(index.search("farmacia dos hermanas").map((r) => r.label)).toEqual(["Farmacia Lejana"]);
    expect(index.search("sevilla")).toEqual([]);
  });

  it("el nombre que empieza por lo buscado va antes", () => {
    expect(index.search("super prueba", { near: centre })[0].label).toBe("Súper Prueba");
  });

  it("no devuelve nada si alguna palabra no encaja", () => {
    expect(index.search("optica inexistente")).toEqual([]);
    expect(index.search("a")).toEqual([]);
  });
});

describe("mezcla de lugares guardados y de internet", () => {
  const place = (id: string, label: string, lat: number, lng: number): AddressResult => ({ id, label, detail: "", municipality: "Sevilla", location: { lat, lng }, kind: "place" });

  it("no repite el mismo sitio", () => {
    const merged = mergePlaces([place("osm:1", "Óptica Ejemplo", 37.39, -5.99)], [place("cc:1", "OPTICA EJEMPLO", 37.3901, -5.9901), place("cc:2", "Óptica Ejemplo", 37.3, -5.9)]);
    expect(merged.map((r) => r.id)).toEqual(["osm:1", "cc:2"]);
  });
});

describe("tipos de lugar de OpenStreetMap", () => {
  const tags = (o: Record<string, string>) => new Map(Object.entries(o));

  it("reconoce negocios, centros públicos y edificios", () => {
    expect(categoryOf(tags({ shop: "optician" }))?.label).toBe("Óptica");
    expect(categoryOf(tags({ shop: "algo_raro" }))?.label).toBe("Tienda");
    expect(categoryOf(tags({ amenity: "pharmacy" }))?.label).toBe("Farmacia");
    expect(categoryOf(tags({ amenity: "place_of_worship", religion: "muslim" }))?.label).toBe("Mezquita");
    expect(categoryOf(tags({ building: "yes" }))?.label).toBe("Edificio");
  });

  it("descarta lo que no sirve para una ruta", () => {
    expect(categoryOf(tags({ amenity: "bench" }))).toBeNull();
    expect(categoryOf(tags({ highway: "bus_stop" }))).toBeNull();
    expect(categoryOf(tags({ shop: "vacant" }))).toBeNull();
  });

  it("un negocio pesa más que el edificio donde está", () => {
    expect(categoryOf(tags({ shop: "bakery", building: "yes" }))!.weight).toBeGreaterThan(categoryOf(tags({ building: "yes" }))!.weight);
  });
});
