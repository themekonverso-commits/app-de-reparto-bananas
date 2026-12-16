import { describe, expect, it } from "vitest";
import type { Entrega } from "./tipos";
import { totalesDeHoy } from "./resumen";

const e = (status: string, metodo: string | null, cents = 750) => ({ status, currency: "EUR", payment: { collected_method: metodo, collected_amount_cents: metodo ? cents : null } }) as unknown as Entrega;

describe("totalesDeHoy", () => {
  it("suma lo cobrado por método solo de las entregadas", () => {
    const t = totalesDeHoy([e("entregada", "efectivo"), e("entregada", "efectivo", 1190), e("entregada", "datafono"), e("entregada", null), e("fallida", null), e("en_camino", "efectivo")]);
    expect(t).toEqual({ entregadas: 4, fallidas: 1, efectivo: 1940, datafono: 750, moneda: "EUR" });
  });
  it("sin entregas no falla", () => {
    expect(totalesDeHoy([])).toEqual({ entregadas: 0, fallidas: 0, efectivo: 0, datafono: 0, moneda: "EUR" });
  });
});
