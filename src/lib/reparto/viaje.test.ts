import { describe, expect, it } from "vitest";
import { centroZona, distancia, minutos } from "./viaje";

const d = {
  postcode: Uint16Array.from([41010, 41010, 41018]),
  lat: Int32Array.from([37_380_000, 37_390_000, 37_400_000]),
  lng: Int32Array.from([-6_000_000, -6_010_000, -5_970_000]),
};

describe("centroZona", () => {
  it("promedia los portales del código postal", () => {
    expect(centroZona(d, "41010")).toEqual({ lat: 37.385, lng: -6.005 });
  });
  it("devuelve null si no hay portales o el código no vale", () => {
    expect(centroZona(d, "41099")).toBeNull();
    expect(centroZona(d, null)).toBeNull();
    expect(centroZona(d, "abc")).toBeNull();
  });
});

describe("formato", () => {
  it("minutos y distancia", () => {
    expect(minutos(20)).toBe("1 min");
    expect(minutos(610)).toBe("10 min");
    expect(distancia(447)).toBe("450 m");
    expect(distancia(3420)).toBe("3,4 km");
  });
});
