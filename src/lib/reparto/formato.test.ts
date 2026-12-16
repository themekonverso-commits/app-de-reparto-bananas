import { describe, expect, it } from "vitest";
import { atributos, cobro, direccion, enlaceLlamar, enlaceWhatsApp, euros, hora, resumenArticulos, telefono, zona } from "./formato";

describe("formato de reparto", () => {
  it("escribe el dinero en euros", () => {
    expect(euros(1250).replace(/\s/g, " ")).toBe("12,50 €");
  });

  it("da la hora en la zona de la tienda", () => {
    expect(hora("2026-12-16T22:18:46Z", "Europe/Madrid")).toBe("23:18");
    expect(hora(null)).toBe("");
  });

  it("nombra la zona por código postal y cae al código y la ciudad", () => {
    expect(zona({ zip: "41010", city: "Sevilla" })).toBe("Triana · 41010");
    expect(zona({ zip: "28001", city: "Madrid" })).toBe("28001 · Madrid");
    expect(zona({ zip: null, city: null })).toBe("Zona sin indicar");
  });

  it("limpia el teléfono y le pone prefijo", () => {
    expect(telefono("612 34 56 78")).toBe("34612345678");
    expect(telefono("+34 612-345-678")).toBe("34612345678");
    expect(telefono("0034612345678")).toBe("34612345678");
    expect(telefono("+57 322 5388514")).toBe("573225388514");
    expect(telefono("954 12 34 56")).toBe("34954123456");
    expect(telefono("123")).toBeNull();
    expect(telefono(null)).toBeNull();
  });

  it("arma los enlaces de llamar y de WhatsApp", () => {
    expect(enlaceLlamar("34612345678")).toBe("tel:+34612345678");
    expect(enlaceWhatsApp("34612345678")).toMatch(/^https:\/\/wa\.me\/34612345678\?text=Hola%2C%20soy%20el%20repartidor/);
  });

  it("dice qué hay que cobrar solo si está pendiente", () => {
    const base = { currency: "EUR", payment: { paid: false, method: "cash_on_delivery", to_collect_cents: 750 } } as Parameters<typeof cobro>[0];
    expect(cobro(base)?.replace(/\s/g, " ")).toBe("Cobrar 7,50 € en efectivo");
    expect(cobro({ ...base, payment: { ...base.payment, paid: true, to_collect_cents: 0 } })).toBeNull();
  });

  it("cuenta vasos cuando hay detalle y artículos cuando no", () => {
    expect(resumenArticulos({ items_count: 6 })).toBe("6 artículos");
    expect(resumenArticulos({ items_count: 1 })).toBe("1 artículo");
    expect(
      resumenArticulos({ items_count: 5, line_items: [{ title: "Vaso de ensalada de frutas", variant_title: "Mediano", quantity: 2 }, { title: "Topping", variant_title: "Coco", quantity: 3 }] }),
    ).toBe("2 vasos");
  });

  it("parte la dirección en calle y resto", () => {
    expect(direccion({ address1: "Calle Feria 12", address2: "Piso 1", zip: "41003", city: "Sevilla", province: null })).toEqual({ calle: "Calle Feria 12", resto: "Piso 1 · 41003 Sevilla" });
  });

  it("lee los atributos del pedido sin los de pago", () => {
    expect(atributos({ paga_con: "20", cambio: "12,50", nombre_bowl_1: "Lucía" })).toEqual([{ clave: "Nombre en el vaso 1", valor: "Lucía" }]);
    expect(atributos([{ key: "nombre_bowl_2", value: "Ana" }, { key: "vacio", value: "" }])).toEqual([{ clave: "Nombre en el vaso 2", valor: "Ana" }]);
    expect(atributos(null)).toEqual([]);
  });
});
