import { describe, expect, it } from "vitest";
import { NAV_ICONS, navIconSvg } from "./navIcons";

const width = (svg: string) => Number(/width="(\d+)"/.exec(svg)?.[1]);

describe("navIconSvg", () => {
  it("dibuja cada icono con el color elegido", () => {
    for (const { id } of NAV_ICONS.filter((i) => i.id !== "mico")) expect(navIconSvg({ icon: id, color: "#123456", size: "m" })).toContain("#123456");
  });

  it("cambia de tamaño", () => {
    const s = width(navIconSvg({ icon: "truck", color: "#000", size: "s" }));
    const m = width(navIconSvg({ icon: "truck", color: "#000", size: "m" }));
    const l = width(navIconSvg({ icon: "truck", color: "#000", size: "l" }));
    expect(s).toBeLessThan(m);
    expect(m).toBeLessThan(l);
    // El camión mediano ya no es el de 36 px de antes.
    expect(m).toBeLessThanOrEqual(26);
  });

  it("el mico en moto es una imagen con sombra que crece con el tamaño", () => {
    const m = navIconSvg({ icon: "mico", color: "#000", size: "m" });
    expect(m).toContain("/marca/mico-moto-96.webp");
    expect(m).toContain("mico-moto-192.webp 2x");
    expect(m).toContain("drop-shadow");
    expect(width(navIconSvg({ icon: "mico", color: "#000", size: "l" }))).toBeGreaterThan(width(m));
  });

  it("si el icono guardado no existe, pone la flecha", () => {
    expect(navIconSvg({ icon: "nave" as never, color: "#000", size: "m" })).toBe(navIconSvg({ icon: "arrow", color: "#000", size: "m" }));
  });
});
