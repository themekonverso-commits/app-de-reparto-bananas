/** Una entrega tal como la sirve Konpify (`/api/v1/reparto/entregas`). */
export type EstadoEntrega = "asignada" | "aceptada" | "rechazada" | "en_camino" | "en_destino" | "entregada" | "fallida" | "cancelada";

export type Entrega = {
  id: string;
  status: EstadoEntrega;
  route_id: string | null;
  position: number | null;
  order: { name: string; number: number; cancelled: boolean; delivery_status: string | null; created_at: string };
  area: { zip: string | null; city: string | null };
  items_count: number;
  total_cents: number;
  currency: string;
  payment: {
    paid: boolean;
    method: string | null;
    to_collect_cents: number;
    pays_with: string | null;
    change: string | null;
    collected_method: "efectivo" | "datafono" | null;
    collected_amount_cents: number | null;
    collected_at: string | null;
  };
  times: Record<"assigned" | "accepted" | "picked_up" | "started" | "arrived" | "delivered" | "failed", string | null>;
  reject_reason: string | null;
  fail_reason: string | null;
  /** false = aún no aceptada (o cerrada hace más de 2 h): no llegan nombre, teléfono ni dirección. */
  details_visible: boolean;
  customer?: { name: string | null; phone: string | null };
  address?: { address1: string | null; address2: string | null; zip: string | null; city: string | null; province: string | null };
  note?: string | null;
  custom_attributes?: unknown;
  line_items?: { title: string; variant_title: string | null; quantity: number }[];
};

export const EN_CURSO: EstadoEntrega[] = ["aceptada", "en_camino", "en_destino"];
export const CERRADAS: EstadoEntrega[] = ["entregada", "fallida"];

export const ETIQUETA_ESTADO: Record<EstadoEntrega, string> = {
  asignada: "Nuevo",
  aceptada: "Aceptado",
  rechazada: "Rechazado",
  en_camino: "En camino",
  en_destino: "En la puerta",
  entregada: "Entregado",
  fallida: "No entregado",
  cancelada: "Cancelado",
};
