"use client";

import { Banknote, CloudOff, CreditCard, MapPinCheck, X } from "lucide-react";
import { useState } from "react";
import { ErrorReparto } from "@/lib/reparto/cliente";
import type { Resultado } from "@/lib/reparto/cola";
import { NOMBRE_ACCION, useEntregas } from "@/lib/reparto/entregas";
import { euros } from "@/lib/reparto/formato";
import SlideToConfirm from "../SlideToConfirm";
import Celebracion from "./Celebracion";

type Props = {
  id: string;
  /** El GPS dice que estás a menos de 50 m: «He llegado» se propone solo. */
  cerca?: boolean;
  /** Tras la celebración: pasar a la siguiente parada o cerrar la ficha. */
  onEntregada(): void;
  onNoEntregado(): void;
  /** Si el envío de la entrega falla después de haber cerrado la pantalla. */
  onError?(mensaje: string): void;
};

/**
 * Los pasos en la puerta, en orden: «He llegado» → cobro (si está pendiente) → «Desliza para entregar».
 * El cobro solo apunta en Konpify lo que el repartidor ya ha cobrado en mano o con el datáfono.
 */
export default function PanelEntrega({ id, cerca = false, onEntregada, onNoEntregado, onError }: Props) {
  const entrega = useEntregas((s) => s.entregas.find((e) => e.id === id));
  const ocupada = useEntregas((s) => Boolean(s.ocupadas[id]));
  const pendiente = useEntregas((s) => s.pendientes[id]);
  const { llegar, cobrar, entregar } = useEntregas.getState();
  const [error, setError] = useState<string | null>(null);
  const [celebrando, setCelebrando] = useState(false);

  async function hacer(fn: () => Promise<Resultado>, alTerminar?: () => void) {
    setError(null);
    try {
      await fn();
      alTerminar?.();
    } catch (e) {
      setError(e instanceof ErrorReparto ? e.message : "Algo ha fallado. Inténtalo de nuevo.");
    }
  }

  /**
   * Entregar no espera a Konpify: la entrega se guarda en el teléfono y se envía por detrás (si no hay señal,
   * sale sola al volver), así que la celebración y la salida son inmediatas. Si Konpify la rechaza, se avisa.
   */
  function entregarYa() {
    setCelebrando(true);
    entregar(id).catch((e) => onError?.(`${entrega?.order.name ?? "El pedido"} no se pudo marcar como entregado: ${e instanceof ErrorReparto ? e.message : "inténtalo de nuevo."}`));
  }

  if (celebrando) return <Celebracion onFin={onEntregada} />;
  // Un paso sin confirmar bloquea el siguiente: no se cobra ni se entrega sobre algo que Konpify aún no sabe.
  // Mientras se está enviando (ocupada) no es «sin conexión»: solo se avisa si se ha quedado en cola.
  if (pendiente && entrega && !ocupada) {
    return (
      <div role="status" className="flex items-start gap-3 rounded-2xl bg-neutral-100 px-4 py-3 text-tinta">
        <CloudOff className="mt-0.5 h-6 w-6 shrink-0" aria-hidden />
        <p className="text-base">
          <strong className="block">Pendiente de enviar: {NOMBRE_ACCION[pendiente].toLowerCase()}</strong>
          Sin conexión. Lo enviamos cuando vuelva la señal y podrás seguir con este pedido.
        </p>
      </div>
    );
  }
  if (!entrega) return <p className="py-3 text-center text-base text-neutral-600">Cargando el pedido…</p>;
  if (entrega.status !== "en_camino" && entrega.status !== "en_destino") return null;

  const porCobrar = !entrega.payment.paid && entrega.payment.to_collect_cents > 0;
  const total = euros(entrega.payment.to_collect_cents, entrega.currency);
  const noEntregado = (
    <button onClick={onNoEntregado} disabled={ocupada} className="flex min-h-12 w-full items-center justify-center gap-1.5 rounded-2xl text-base font-medium text-red-700 disabled:opacity-40">
      <X className="h-5 w-5" aria-hidden />
      No entregado
    </button>
  );

  return (
    <div className="space-y-2">
      {error && (
        <p role="alert" className="rounded-2xl bg-red-100 px-3 py-2 text-sm text-red-900">
          {error}
        </p>
      )}

      {entrega.status === "en_camino" ? (
        <>
          {cerca && <p className="text-center text-sm font-semibold text-brand-dark">Parece que ya estás en la puerta.</p>}
          <button onClick={() => hacer(() => llegar(id))} disabled={ocupada} className={`flex min-h-16 w-full items-center justify-center gap-2 rounded-2xl bg-brand text-xl font-bold text-white disabled:opacity-50 ${cerca ? "ring-4 ring-sol" : ""}`}>
            <MapPinCheck className="h-6 w-6" aria-hidden />
            {ocupada ? "Un momento…" : "He llegado"}
          </button>
        </>
      ) : porCobrar ? (
        <>
          <div className="rounded-2xl bg-sol px-4 py-3 text-tinta">
            <p className="text-sm font-semibold">Cobra antes de entregar</p>
            <p className="text-3xl leading-tight font-extrabold">{total}</p>
            {(entrega.payment.pays_with || entrega.payment.change) && (
              <p className="text-base">
                {entrega.payment.pays_with && <>Paga con <strong>{entrega.payment.pays_with} €</strong></>}
                {entrega.payment.pays_with && entrega.payment.change && " · "}
                {entrega.payment.change && <>devuelve <strong>{entrega.payment.change} €</strong></>}
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => hacer(() => cobrar(id, "efectivo"))} disabled={ocupada} className="flex min-h-16 flex-col items-center justify-center rounded-2xl bg-brand px-2 text-base leading-tight font-bold text-white disabled:opacity-50">
              <Banknote className="h-6 w-6" aria-hidden />
              Cobrado en efectivo
            </button>
            <button onClick={() => hacer(() => cobrar(id, "datafono"))} disabled={ocupada} className="flex min-h-16 flex-col items-center justify-center rounded-2xl bg-brand-dark px-2 text-base leading-tight font-bold text-white disabled:opacity-50">
              <CreditCard className="h-6 w-6" aria-hidden />
              Cobrado con datáfono
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-center text-sm font-semibold text-brand-dark">
            {entrega.payment.collected_method === "efectivo" ? `Cobrado en efectivo · ${euros(entrega.payment.collected_amount_cents ?? 0, entrega.currency)}` : entrega.payment.collected_method === "datafono" ? `Cobrado con datáfono · ${euros(entrega.payment.collected_amount_cents ?? 0, entrega.currency)}` : "Ya está pagado: no hay que cobrar."}
          </p>
          <SlideToConfirm label="Desliza para entregar" busy={ocupada} onConfirm={entregarYa} />
        </>
      )}
      {noEntregado}
    </div>
  );
}
