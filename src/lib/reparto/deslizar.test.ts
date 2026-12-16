import { describe, expect, it } from "vitest";
import { avance, confirma, tecla, UMBRAL } from "./deslizar";

describe("deslizador de confirmación", () => {
  it("un toque (sin mover) no confirma", () => {
    expect(confirma(avance(0, 0, 300))).toBe(false);
  });
  it("medio recorrido no confirma y el 85 % sí", () => {
    expect(confirma(avance(0, 150, 300))).toBe(false);
    expect(confirma(avance(0, 300 * UMBRAL - 1, 300))).toBe(false);
    expect(confirma(avance(0, 300 * UMBRAL, 300))).toBe(true);
  });
  it("no se sale de la pista ni falla con una pista sin ancho", () => {
    expect(avance(0, 9999, 300)).toBe(1);
    expect(avance(0.5, -9999, 300)).toBe(0);
    expect(avance(0, 0, 0)).toBe(0);
  });
  it("con teclado: flechas mueven, Intro solo confirma al final, Fin confirma, Escape vuelve", () => {
    expect(tecla(0, "ArrowRight")).toEqual({ p: 0.25, confirmar: false });
    expect(tecla(0.5, "Enter")).toBeNull();
    expect(tecla(1, "Enter")).toEqual({ p: 1, confirmar: true });
    expect(tecla(0.2, "End")).toEqual({ p: 1, confirmar: true });
    expect(tecla(0.75, "Escape")).toEqual({ p: 0, confirmar: false });
    expect(tecla(0.5, "a")).toBeNull();
  });
});
