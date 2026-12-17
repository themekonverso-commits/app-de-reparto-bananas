import { describe, expect, it } from "vitest";
import { nombreDia, resumir, ultimosDias, type EntregaPagada } from "./ganancias";

const Z = "Europe/Madrid";
// Jueves 17 de diciembre de 2026, 20:30 en Madrid (19:30 UTC).
const AHORA = new Date("2026-12-17T19:30:00Z");
const e = (id: string, iso: string, fee = 299): EntregaPagada => ({ id, order: `#${id}`, area: { zip: "41003", city: "Sevilla" }, delivered_at: iso, fee_cents: fee });

const ENTREGAS = [
  e("1", "2026-12-17T18:10:00Z"), // hoy 19:10
  e("2", "2026-12-17T16:05:00Z"), // hoy 17:05
  e("3", "2026-12-16T22:59:00Z"), // hoy 23:59 de ayer en Madrid: es AYER (16 a las 23:59)
  e("4", "2026-12-16T23:30:00Z"), // 17 a las 00:30 en Madrid: cuenta HOY
  e("5", "2026-12-11T12:00:00Z", 350), // hace 6 días: entra en 7
  e("6", "2026-12-10T12:00:00Z"), // hace 7 días: fuera de 7, dentro de 15
  e("7", "2026-11-18T12:00:00Z"), // hace 29 días: dentro de 30
  e("8", "2026-11-17T12:00:00Z"), // hace 30 días: fuera
];

describe("ganancias del repartidor", () => {
  it("cuenta por días de calendario de la tienda, no por horas desde ahora", () => {
    const hoy = resumir(ENTREGAS, "hoy", AHORA, Z);
    expect(hoy.lista.map((x) => x.id)).toEqual(["1", "2", "4"]);
    expect(hoy.total).toBe(897);
    expect(hoy.entregas).toBe(3);
    expect(hoy.media).toBe(299);
  });

  it("7, 15 y 30 días incluyen hoy y los anteriores, con el importe guardado en cada entrega", () => {
    expect(resumir(ENTREGAS, "7", AHORA, Z).total).toBe(4 * 299 + 350);
    expect(resumir(ENTREGAS, "15", AHORA, Z).entregas).toBe(6);
    const mes = resumir(ENTREGAS, "30", AHORA, Z);
    expect(mes.entregas).toBe(7);
    expect(mes.barras).toHaveLength(30);
    expect(mes.barras.at(-1)).toMatchObject({ clave: "2026-12-17", entregas: 3, cents: 897 });
  });

  it("hoy va por horas, desde la primera entrega hasta la hora actual", () => {
    const b = resumir(ENTREGAS, "hoy", AHORA, Z).barras;
    expect(b[0].clave).toBe("0");
    expect(b.at(-1)?.clave).toBe("20");
    expect(b.find((x) => x.clave === "19")).toMatchObject({ entregas: 1, cents: 299 });
    // Un día sin entregas enseña al menos 4 horas.
    expect(resumir([], "hoy", AHORA, Z).barras.map((x) => x.clave)).toEqual(["17", "18", "19", "20"]);
  });

  it("sin entregas no falla y la media es 0", () => {
    expect(resumir([], "30", AHORA, Z)).toMatchObject({ total: 0, entregas: 0, media: 0 });
  });

  it("los días no se mueven con el cambio de hora", () => {
    expect(ultimosDias(3, new Date("2026-03-29T10:00:00Z"), Z)).toEqual(["2026-03-27", "2026-03-28", "2026-03-29"]);
  });

  it("nombra los días de la lista", () => {
    expect(nombreDia("2026-12-17", AHORA, Z)).toBe("Hoy");
    expect(nombreDia("2026-12-16", AHORA, Z)).toBe("Ayer");
    expect(nombreDia("2026-12-11", AHORA, Z)).toBe("viernes, 11 de diciembre");
  });
});
