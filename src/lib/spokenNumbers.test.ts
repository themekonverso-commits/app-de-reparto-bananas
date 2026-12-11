import { describe, expect, it } from "vitest";
import { spokenNumbersToDigits as d } from "./spokenNumbers";

describe("números dictados en cifras", () => {
  it("unidades, decenas y compuestos", () => {
    expect(d("Calle Feria ocho")).toBe("Calle Feria 8");
    expect(d("Feria cuarenta y cinco")).toBe("Feria 45");
    expect(d("Sierpes veintidós")).toBe("Sierpes 22");
    expect(d("avenida treinta")).toBe("avenida 30");
    expect(d("número ciento cuarenta y tres")).toBe("número 143");
    expect(d("mil doscientos")).toBe("1200");
    expect(d("dos mil uno")).toBe("2001");
  });

  it("dos números seguidos no se suman", () => {
    expect(d("Feria cuarenta y cinco dos B")).toBe("Feria 45 2 B");
    expect(d("veinte cinco")).toBe("20 5");
  });

  it("deja los artículos y el pueblo Dos Hermanas", () => {
    expect(d("una caja azul")).toBe("una caja azul");
    expect(d("un paquete grande")).toBe("un paquete grande");
    expect(d("Feria cinco Dos Hermanas")).toBe("Feria 5 Dos Hermanas");
  });

  it("respeta lo que ya viene en cifras y los signos", () => {
    expect(d("Calle Feria 45, Sevilla")).toBe("Calle Feria 45, Sevilla");
    expect(d("caja número tres, empresa Seur")).toBe("caja número 3, empresa Seur");
    expect(d("Calle Dos de Mayo")).toBe("Calle 2 de Mayo");
  });
});
