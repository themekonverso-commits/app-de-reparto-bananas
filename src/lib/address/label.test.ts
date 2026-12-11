import { describe, expect, it } from "vitest";
import { decodeAddresses, encodeAddresses, type AddressData } from "./format";
import { cleanStreet, findLabelAddress, labelCandidates } from "./label";
import { AddressIndex } from "./search";

type Portal = [number: number, suffix: string, postcode: number, lat: number, lng: number];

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
  ["Sevilla", "Dos Hermanas"],
  [
    ["Calle Feria", 0, [[2, "", 41003, 37.3961, -5.9914], [45, "", 41003, 37.3977, -5.9916]]],
    ["Calle Mayor", 0, [[12, "", 41001, 37.39, -5.99]]],
    ["Calle Sierpes", 0, [[10, "", 41004, 37.3921, -5.9948]]],
    ["Calle Feria", 1, [[45, "", 41701, 37.283, -5.92]]],
    ["Avenida de la Constitucion", 1, [[20, "", 41701, 37.28, -5.925]]],
  ],
);

describe("limpieza de la línea de la calle", () => {
  it("quita piso y puerta y junta el número tras la coma", () => {
    expect(cleanStreet("C/ Feria, 45 2º B")).toBe("C/ Feria 45");
    expect(cleanStreet("Calle Feria nº 45, 3º Izq")).toBe("Calle Feria 45");
    expect(cleanStreet("Calle Feria 45 2 B")).toBe("Calle Feria 45");
    expect(cleanStreet("Avda. de la Constitución 20 Bajo A")).toBe("Avda. de la Constitución 20");
  });
});

describe("dirección de la etiqueta", () => {
  it("coge la del destinatario, no la del remitente, y descarta nombre y teléfono", () => {
    const text = [
      "REMITENTE: Tienda Online SL",
      "Calle Mayor 12",
      "28013 Madrid",
      "DESTINATARIO",
      "Juan Pérez García",
      "C/ Feria, 45 2º B",
      "41003 SEVILLA (SEVILLA)",
      "Tel: 600 123 456",
      "Bultos: 1 de 1  Peso: 2,5 kg",
    ].join("\n");
    const m = findLabelAddress(index, text);
    expect(m.result?.label).toBe("Calle Feria 45");
    expect(m.result?.municipality).toBe("Sevilla");
    expect(m.confident).toBe(true);
    expect(labelCandidates(text).every((c) => !/Mayor|P[eé]rez|600/.test(c.street))).toBe(true);
  });

  it("el código postal decide entre calles con el mismo nombre", () => {
    const m = findLabelAddress(index, "Calle Feria 45\n41701 Dos Hermanas");
    expect(m.result?.municipality).toBe("Dos Hermanas");
    expect(m.confident).toBe(true);
  });

  it("aguanta una palabra mal leída si el código postal lo confirma", () => {
    const m = findLabelAddress(index, "Avda. de la Constitucibn 20\n41701 D0S HERMANAS");
    expect(m.result?.label).toBe("Avenida de la Constitucion 20");
    expect(m.confident).toBe(true);
  });

  it("piso mal leído («2*B», «2 B», «3o») no se confunde con el portal", () => {
    for (const line of ["C/ Feria, 45 2*B", "C/ Feria 45 2 B", "Calle Feria 45 3o izda", "Cl Feria 45? B"]) {
      const m = findLabelAddress(index, `${line}\n41003 SEVILLA`);
      expect(m.result?.label, line).toBe("Calle Feria 45");
      expect(m.confident, line).toBe(true);
    }
  });

  it("calle y código postal en la misma línea", () => {
    const m = findLabelAddress(index, "Entregar a: C/ Sierpes 10 41004 Sevilla");
    expect(m.result?.label).toBe("Calle Sierpes 10");
    expect(m.confident).toBe(true);
  });

  it("sin código postal ni pueblo propone la dirección pero pide confirmarla", () => {
    const m = findLabelAddress(index, "Feria 45");
    expect(m.result?.label).toBe("Calle Feria 45");
    expect(m.confident).toBe(false);
    expect(m.query).toBe("Feria 45");
  });

  it("portal que no existe: se propone el más cercano, sin añadirlo solo", () => {
    const m = findLabelAddress(index, "Calle Feria 47\n41003 Sevilla");
    expect(m.result?.approximate).toBe(true);
    expect(m.confident).toBe(false);
  });

  it("sin dirección de la provincia no devuelve nada", () => {
    expect(findLabelAddress(index, "Hola\nTel 600123456\nCalle Mayor 12\n28013 Madrid").result).toBeNull();
  });
});
