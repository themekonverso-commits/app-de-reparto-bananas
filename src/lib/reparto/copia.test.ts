import { describe, expect, it } from "vitest";
import { alRecuperar, CADUCA_MS, paraGuardar } from "./copia";
import { conPendientes, prever } from "./prever";
import type { Entrega } from "./tipos";

const entrega = (id: string, status: Entrega["status"], cobrar = 750) =>
  ({
    id,
    status,
    order: { name: `#${id}` },
    currency: "EUR",
    payment: { paid: cobrar === 0, to_collect_cents: cobrar, collected_method: null, collected_amount_cents: null },
    details_visible: true,
    customer: { name: "Ana", phone: "+34600000000" },
    address: { address1: "Calle Feria 12", address2: null, zip: "41003", city: "Sevilla", province: null },
    note: "Timbre roto",
    line_items: [{ title: "Vaso", variant_title: null, quantity: 1 }],
  }) as unknown as Entrega;

describe("datos del cliente en el móvil", () => {
  it("al guardar, los pedidos cerrados pierden nombre, teléfono, dirección, nota y artículos", () => {
    const [abierta, cerrada] = paraGuardar([entrega("1", "en_camino"), entrega("2", "entregada")]);
    expect(abierta.customer?.name).toBe("Ana");
    expect(cerrada).not.toHaveProperty("customer");
    expect(cerrada).not.toHaveProperty("address");
    expect(cerrada).not.toHaveProperty("note");
    expect(cerrada).not.toHaveProperty("line_items");
    expect(cerrada.details_visible).toBe(false);
  });

  it("una copia de más de 2 horas no devuelve datos de ningún pedido", () => {
    const datos = [entrega("1", "en_camino")];
    expect(alRecuperar({ en: 0, datos }, CADUCA_MS - 1)[0].address?.address1).toBe("Calle Feria 12");
    expect(alRecuperar({ en: 0, datos }, CADUCA_MS + 1)[0]).not.toHaveProperty("address");
  });
});

describe("lo que se ve mientras un paso espera en la cola", () => {
  it("aceptar, llegar y entregar adelantan el estado; rechazar quita el pedido", () => {
    expect(prever(entrega("1", "asignada"), { accion: "aceptar" })?.status).toBe("aceptada");
    expect(prever(entrega("1", "en_camino"), { accion: "llegar" })?.status).toBe("en_destino");
    expect(prever(entrega("1", "asignada"), { accion: "rechazar" })).toBeNull();
    const entregada = prever(entrega("1", "en_destino", 0), { accion: "entregar" })!;
    expect(entregada.status).toBe("entregada");
    expect(entregada).not.toHaveProperty("customer");
  });

  it("cobrar apunta el método y el total del pedido, sin otro importe", () => {
    const e = prever(entrega("1", "en_destino", 1190), { accion: "cobrar", cuerpo: { metodo: "datafono" } })!;
    expect(e.payment).toMatchObject({ paid: true, collected_method: "datafono", collected_amount_cents: 1190, to_collect_cents: 0 });
  });

  it("no entregado guarda el motivo", () => {
    expect(prever(entrega("1", "en_camino"), { accion: "fallar", cuerpo: { motivo: "Ausente" } })).toMatchObject({ status: "fallida", fail_reason: "Ausente" });
  });

  it("la lista de Konpify se sigue viendo con lo pendiente aplicado", () => {
    const lista = conPendientes([entrega("1", "asignada"), entrega("2", "asignada"), entrega("3", "en_camino")], [
      { entregaId: "1", accion: "aceptar" },
      { entregaId: "2", accion: "rechazar" },
    ]);
    expect(lista.map((e) => `${e.id}:${e.status}`)).toEqual(["1:aceptada", "3:en_camino"]);
  });
});
