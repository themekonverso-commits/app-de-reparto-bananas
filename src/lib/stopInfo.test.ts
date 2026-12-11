import { describe, expect, it } from "vitest";
import { detectDetails, stopDetails } from "./stopInfo";

describe("datos de la parada", () => {
  it("se resumen en una línea, solo lo que hay", () => {
    expect(stopDetails({})).toBe("");
    expect(stopDetails({ color: "blue", company: "Seur", kind: "pickup", notes: "2º izquierda" })).toBe("Azul · Seur · Recogida · 2º izquierda");
    expect(stopDetails({ kind: "delivery", notes: "  timbre roto " })).toBe("timbre roto");
  });

  it("de una nota dictada salen el color y la empresa", () => {
    expect(detectDetails("caja azul de Seur")).toEqual({ color: "blue", company: "Seur" });
    expect(detectDetails("Bolsa roja, Correos Express")).toEqual({ color: "red", company: "Correos Express" });
    expect(detectDetails("caja de cartón grande")).toEqual({ color: "brown" });
    expect(detectDetails("dejar en el portal")).toEqual({});
    expect(detectDetails("paquete de Amazon")).toEqual({ company: "Amazon" });
  });
});
