import { describe, expect, it } from "vitest";
import { decodeAddresses, encodeAddresses, type AddressData } from "./format";
import { AddressIndex, normalize, parseQuery } from "./search";

type Portal = [number: number, suffix: string, postcode: number, lat: number, lng: number];

/** Índice de prueba; pasa por codificar y decodificar, como el archivo real. */
function makeIndex(municipalities: string[], streets: [name: string, muni: number, portals: Portal[]][]): AddressIndex {
  const all = streets.flatMap((s) => s[2]);
  const addrStart = new Uint32Array(streets.length + 1);
  streets.forEach((s, i) => (addrStart[i + 1] = addrStart[i] + s[2].length));
  const data: AddressData = {
    municipalities,
    streetNames: streets.map((s) => s[0]),
    streetMunicipality: Uint16Array.from(streets.map((s) => s[1])),
    addrStart,
    number: Uint16Array.from(all.map((p) => p[0])),
    suffix: Uint8Array.from(all.map((p) => (p[1] ? p[1].charCodeAt(0) : 0))),
    postcode: Uint16Array.from(all.map((p) => p[2])),
    lat: Int32Array.from(all.map((p) => Math.round(p[3] * 1e6))),
    lng: Int32Array.from(all.map((p) => Math.round(p[4] * 1e6))),
  };
  return new AddressIndex(decodeAddresses(encodeAddresses(data)));
}

const index = makeIndex(
  ["Sevilla", "Dos Hermanas", "Utrera"],
  [
    ["Calle Feria", 0, [[1, "", 41003, 37.396, -5.9915], [2, "", 41003, 37.3961, -5.9914], [45, "", 41003, 37.3977, -5.9916], [46, "", 41003, 37.3978, -5.9915], [47, "B", 41003, 37.398, -5.9916]]],
    ["Avenida 28 de Febrero", 0, [[3, "", 41007, 37.38, -5.97], [5, "", 41007, 37.381, -5.971]]],
    ["Plaza Nueva", 0, [[1, "", 41001, 37.388, -5.9959], [8, "", 41001, 37.3885, -5.9955]]],
    ["Calle Feria", 1, [[45, "", 41701, 37.283, -5.92]]],
    ["Avenida de la Constitucion", 1, [[20, "", 41701, 37.28, -5.925]]],
    ["Calle Sierpes", 0, [[0, "", 41004, 37.392, -5.9948], [10, "", 41004, 37.3921, -5.9948]]],
    ["Calle Ancha", 2, [[2, "", 41710, 37.18, -5.78]]],
    ["Calle Calerilla Cinco", 0, [[4, "", 41010, 37.381, -5.981]]],
  ],
);

describe("lectura de la consulta", () => {
  it("quita tildes y signos", () => {
    expect(normalize("  Avda. de la Constitución, nº 20 ")).toBe("avda de la constitucion n 20");
  });

  it("separa tipo de vía, palabras y número", () => {
    expect(parseQuery("C/ Feria, 45")).toEqual({ words: ["feria"], number: 45, suffix: 0, type: "calle" });
    expect(parseQuery("feria 47 b")).toEqual({ words: ["feria"], number: 47, suffix: 66, type: "" });
    expect(parseQuery("feria 47B sevilla")).toMatchObject({ words: ["feria", "sevilla"], number: 47, suffix: 66 });
  });

  it("no confunde un número del nombre con el portal", () => {
    expect(parseQuery("28 de febrero")).toMatchObject({ words: ["28", "febrero"], number: null });
    expect(parseQuery("avenida 28 de febrero 5")).toMatchObject({ words: ["28", "febrero"], number: 5, type: "avenida" });
  });

  it("una consulta vacía no busca nada", () => {
    expect(parseQuery("  , . ")).toBeNull();
    expect(index.search("de la")).toEqual([]);
  });
});

describe("búsqueda de direcciones", () => {
  it("encuentra el portal exacto, primero en la ciudad grande", () => {
    const [first, second] = index.search("calle feria 45");
    expect(first).toMatchObject({ kind: "address", label: "Calle Feria 45", detail: "41003 Sevilla" });
    expect(first.location.lat).toBeCloseTo(37.3977, 6);
    expect(first.approximate).toBeUndefined();
    expect(second.detail).toBe("41701 Dos Hermanas");
  });

  it("el municipio escrito decide", () => {
    expect(index.search("feria 45 dos hermanas")[0].detail).toBe("41701 Dos Hermanas");
  });

  it("si el número no existe, da el más cercano del mismo lado", () => {
    const r = index.search("feria 44")[0];
    expect(r.label).toBe("Calle Feria 46"); // 44 no existe: 46 (par) mejor que 45 (impar)
    expect(r.approximate).toBe(true);
  });

  it("respeta la letra del portal", () => {
    expect(index.search("feria 47b")[0].label).toBe("Calle Feria 47B");
  });

  it("acepta palabras empezadas y sin tildes", () => {
    expect(index.search("constituc 20")[0].label).toBe("Avenida de la Constitucion 20");
    expect(index.search("sierp 10")[0].label).toBe("Calle Sierpes 10");
  });

  it("sin número devuelve la calle", () => {
    const r = index.search("plaza nueva")[0];
    expect(r).toMatchObject({ kind: "street", label: "Plaza Nueva", detail: "Sevilla" });
  });

  it("calles con número en el nombre", () => {
    expect(index.search("28 de febrero 5")[0].label).toBe("Avenida 28 de Febrero 5");
  });

  it("el nombre de un pueblo da su centro", () => {
    const r = index.search("utrera")[0];
    expect(r).toMatchObject({ kind: "town", label: "Utrera" });
    expect(r.location.lat).toBeCloseTo(37.18, 6);
  });

  it("prioriza lo cercano al punto indicado", () => {
    const near = { lat: 37.283, lng: -5.92 }; // Dos Hermanas
    expect(index.search("feria 45", { near })[0].detail).toBe("41701 Dos Hermanas");
  });

  it("los identificadores no se repiten entre resultados", () => {
    const ids = index.search("feria").map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("números en letra o en cifra", () => {
  it("«5» encuentra «Calle Calerilla Cinco» y «veintiocho» encuentra «28 de Febrero»", () => {
    expect(index.search("calerilla 5 4")[0]?.label).toBe("Calle Calerilla Cinco 4");
    expect(index.search("avenida veintiocho de febrero 5")[0]?.label).toBe("Avenida 28 de Febrero 5");
  });
  it("«2 Hermanas» y «Dos Hermanas» son el mismo pueblo", () => {
    expect(index.search("feria 45 dos hermanas")[0]?.municipality).toBe("Dos Hermanas");
    expect(index.search("feria 45 2 hermanas")[0]?.municipality).toBe("Dos Hermanas");
  });
});

describe("varias lecturas del dictado", () => {
  it("se queda con la que existe en el callejero", async () => {
    const { bestHeard } = await import("./heard");
    expect(bestHeard(index, ["calle ferias 45", "calle feria 45"])).toBe("calle feria 45");
    expect(bestHeard(index, ["feria 45", "feria 44"])).toBe("feria 45");
    expect(bestHeard(index, ["sierpes 10", "sierpe 10"])).toBe("sierpes 10");
    expect(bestHeard(index, [])).toBe("");
  });
});
