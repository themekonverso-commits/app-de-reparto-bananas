import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { firmaKonpifyValida } from "./firma";

const secreto = "kp_whsec_prueba";
const cuerpo = JSON.stringify({ topic: "deliveries/assigned", id: "e1", courier_id: "c1" });
const firmar = (t: number, c = cuerpo, s = secreto) => `t=${t},v1=${createHmac("sha256", s).update(`${t}.${c}`).digest("hex")}`;

describe("firma de los webhooks de Konpify", () => {
  it("acepta una firma correcta y reciente", () => {
    expect(firmaKonpifyValida(secreto, firmar(1000), cuerpo, 1100)).toBe(true);
  });
  it("rechaza el cuerpo cambiado, otro secreto, una marca vieja y cabeceras rotas", () => {
    expect(firmaKonpifyValida(secreto, firmar(1000), cuerpo + " ", 1100)).toBe(false);
    expect(firmaKonpifyValida(secreto, firmar(1000, cuerpo, "otro"), cuerpo, 1100)).toBe(false);
    expect(firmaKonpifyValida(secreto, firmar(1000), cuerpo, 1000 + 301)).toBe(false);
    expect(firmaKonpifyValida(secreto, "t=1000,v1=zz", cuerpo, 1000)).toBe(false);
    expect(firmaKonpifyValida(secreto, null, cuerpo, 1000)).toBe(false);
    expect(firmaKonpifyValida("", firmar(1000, cuerpo, ""), cuerpo, 1000)).toBe(false);
  });
});
