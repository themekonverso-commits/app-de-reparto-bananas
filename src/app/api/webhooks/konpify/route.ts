import { firmaKonpifyValida } from "@/lib/push/firma";
import { avisarRepartidor } from "@/lib/push/servidor";

/**
 * Avisos de Konpify (`deliveries/assigned` y `deliveries/unassigned`). Se comprueba la firma y se manda una
 * notificación al móvil del repartidor. El aviso no lleva datos del cliente: la app vuelve a pedir la entrega.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function POST(req: Request) {
  const cuerpo = await req.text();
  if (cuerpo.length > 4096) return new Response("Demasiado grande", { status: 413 });
  const secreto = process.env.KONPIFY_WEBHOOK_SECRET ?? "";
  if (!firmaKonpifyValida(secreto, req.headers.get("x-konpify-signature"), cuerpo)) return new Response("Firma no válida", { status: 401 });

  let aviso: { topic?: string; courier_id?: string };
  try {
    aviso = JSON.parse(cuerpo);
  } catch {
    return new Response("Cuerpo no válido", { status: 400 });
  }
  const repartidor = aviso.courier_id;
  if (!repartidor || !UUID.test(repartidor)) return Response.json({ ok: true, enviados: 0 });

  let enviados = 0;
  if (aviso.topic === "deliveries/assigned") {
    enviados = await avisarRepartidor(
      repartidor,
      { titulo: "Pedido nuevo", cuerpo: "Abre la app para verlo y aceptarlo.", etiqueta: "pedido-nuevo" },
      { tipo: "pedido_nuevo", titulo: "🍌 Pedido nuevo", cuerpo: "Toca para verlo y aceptarlo." },
    );
  } else if (aviso.topic === "deliveries/unassigned") {
    enviados = await avisarRepartidor(
      repartidor,
      { titulo: "Un pedido ya no es tuyo", cuerpo: "banana's lo ha reasignado o cancelado.", etiqueta: "pedido-quitado" },
      { tipo: "pedido_quitado", titulo: "Un pedido ya no es tuyo", cuerpo: "banana's lo ha reasignado o cancelado." },
    );
  }
  return Response.json({ ok: true, enviados });
}
