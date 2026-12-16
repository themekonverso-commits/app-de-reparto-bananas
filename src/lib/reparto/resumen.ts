import type { Entrega } from "./tipos";

/** Lo cobrado hoy en la calle, por método. */
export function totalesDeHoy(entregas: Entrega[]) {
  const hechas = entregas.filter((e) => e.status === "entregada");
  const suma = (m: "efectivo" | "datafono") => hechas.filter((e) => e.payment.collected_method === m).reduce((s, e) => s + (e.payment.collected_amount_cents ?? 0), 0);
  return { entregadas: hechas.length, fallidas: entregas.filter((e) => e.status === "fallida").length, efectivo: suma("efectivo"), datafono: suma("datafono"), moneda: entregas[0]?.currency ?? "EUR" };
}
