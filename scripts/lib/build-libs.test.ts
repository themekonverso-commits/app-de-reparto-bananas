import { describe, expect, it } from "vitest";
import { moveArticles, streetDisplayName, titleCase } from "../../src/lib/address/names";
import { latLngToUtm, utmToLatLng } from "./utm";

describe("UTM ↔ latitud/longitud", () => {
  it("en el meridiano central del huso la coordenada este es 500.000", () => {
    expect(latLngToUtm(30, 37.4, -3).easting).toBeCloseTo(500000, 3);
    expect(utmToLatLng(30, 500000, 4140000).lng).toBeCloseTo(-3, 9);
  });

  it("ida y vuelta sin perder precisión (milímetros)", () => {
    for (const [zone, lat, lng] of [
      [30, 37.389, -5.9956],
      [29, 37.25, -6.3],
      [30, 36.9, -4.7],
      [29, 38.2, -6.9],
    ]) {
      const { easting, northing } = latLngToUtm(zone, lat, lng);
      const back = utmToLatLng(zone, easting, northing);
      expect(back.lat).toBeCloseTo(lat, 8);
      expect(back.lng).toBeCloseTo(lng, 8);
    }
  });

  it("un mismo punto expresado en el huso 29 y en el 30 da la misma posición", () => {
    const p = { lat: 37.3, lng: -6.0 }; // justo en el límite entre husos
    const in29 = latLngToUtm(29, p.lat, p.lng);
    const in30 = latLngToUtm(30, p.lat, p.lng);
    expect(in29.easting).not.toBeCloseTo(in30.easting, 0);
    const a = utmToLatLng(29, in29.easting, in29.northing);
    const b = utmToLatLng(30, in30.easting, in30.northing);
    expect(a.lat).toBeCloseTo(b.lat, 8);
    expect(a.lng).toBeCloseTo(b.lng, 8);
  });

  it("convierte un portal real del Catastro en Sevilla capital a su sitio", () => {
    // Primer portal del archivo de Sevilla (EPSG:25830); queda en el casco urbano.
    const { lat, lng } = utmToLatLng(30, 234497.522, 4142712.6385);
    expect(lat).toBeGreaterThan(37.3);
    expect(lat).toBeLessThan(37.45);
    expect(lng).toBeGreaterThan(-6.05);
    expect(lng).toBeLessThan(-5.9);
  });
});

describe("nombres del Catastro", () => {
  it("pone tipo de vía y mayúsculas como se escriben", () => {
    expect(streetDisplayName(" CL ABAD GORDILLO")).toBe("Calle Abad Gordillo");
    expect(streetDisplayName("AV DE LA PALMERA")).toBe("Avenida de la Palmera");
    expect(streetDisplayName("PZ PIO XII")).toBe("Plaza Pio XII");
    expect(streetDisplayName("ZZ NOMBRE RARO")).toBe("Nombre Raro"); // tipo desconocido: solo el nombre
  });

  it("recoloca los artículos que el Catastro pone entre paréntesis", () => {
    expect(moveArticles("CONSTITUCION (DE LA)")).toBe("DE LA CONSTITUCION");
    expect(streetDisplayName("AV CONSTITUCION (LA)")).toBe("Avenida la Constitucion");
    expect(titleCase("CUERVO DE SEVILLA (EL)")).toBe("El Cuervo de Sevilla");
    expect(moveArticles("SAN JOSE (BARRIADA)")).toBe("SAN JOSE (BARRIADA)");
  });
});
