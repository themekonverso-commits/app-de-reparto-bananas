import type { AccionCola } from "./cola";
import type { Entrega } from "./tipos";

/**
 * Cómo queda una entrega mientras su acción espera en la cola: lo que el repartidor ya ha hecho se ve hecho,
 * aunque Konpify aún no lo sepa. `null` = desaparece de la lista (rechazada).
 */
export function prever(e: Entrega, a: Pick<AccionCola, "accion" | "cuerpo">): Entrega | null {
  switch (a.accion) {
    case "aceptar":
      return e.status === "asignada" ? { ...e, status: "aceptada" } : e;
    case "rechazar":
      return null;
    case "llegar":
      return e.status === "en_camino" ? { ...e, status: "en_destino" } : e;
    case "cobrar": {
      const metodo = (a.cuerpo as { metodo?: "efectivo" | "datafono" } | undefined)?.metodo ?? "efectivo";
      if (e.payment.paid) return e;
      return { ...e, payment: { ...e.payment, paid: true, collected_method: metodo, collected_amount_cents: e.payment.to_collect_cents, to_collect_cents: 0 } };
    }
    case "entregar":
      return sinDatosCliente({ ...e, status: "entregada" });
    case "fallar":
      return sinDatosCliente({ ...e, status: "fallida", fail_reason: (a.cuerpo as { motivo?: string } | undefined)?.motivo ?? null });
  }
}

/** Aplica lo que hay en cola sobre la lista que llega de Konpify. */
export function conPendientes(entregas: Entrega[], pendientes: Pick<AccionCola, "entregaId" | "accion" | "cuerpo">[]): Entrega[] {
  if (!pendientes.length) return entregas;
  const porId = new Map(pendientes.map((p) => [p.entregaId, p]));
  return entregas.flatMap((e) => {
    const p = porId.get(e.id);
    const r = p ? prever(e, p) : e;
    return r ? [r] : [];
  });
}

/** Quita nombre, teléfono, dirección, nota y artículos: lo que no debe quedarse en el móvil tras entregar. */
export function sinDatosCliente(e: Entrega): Entrega {
  const { customer: _c, address: _a, note: _n, custom_attributes: _x, line_items: _l, ...resto } = e;
  void [_c, _a, _n, _x, _l];
  return { ...resto, details_visible: false };
}
