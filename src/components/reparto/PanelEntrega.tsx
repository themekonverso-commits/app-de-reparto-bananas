"use client";

import { Banknote, CloudOff, CreditCard } from "lucide-react";
import { useState } from "react";
import { ErrorReparto } from "@/lib/reparto/cliente";
import type { Resultado } from "@/lib/reparto/cola";
import { NOMBRE_ACCION, useEntregas } from "@/lib/reparto/entregas";
import { euros } from "@/lib/reparto/formato";
import SlideToConfirm from "../SlideToConfirm";
import Celebracion from "./Celebracion";

type Props = {
  id: string;
  /** El GPS dice que estás a menos de 50 m (ya no cambia nada: se entrega deslizando). */
  cerca?: boolean;
  /** Tras la celebración: pasar a la siguiente parada o cerrar la ficha. */
  onEntregada(): void;
  /** «No se pudo entregar» va en el menú «···» de la navegación. */
  onNoEntregado?(): void;
  /** Si el envío de la entrega falla después de haber cerrado la pantalla. */
  onError?(mensaje: string): void;
};

/**
 * En la puerta: cobro (si está pendiente) → «Desliza para entregar». Sin «He llegado»: Konpify deja cobrar y
 * entregar desde «En camino».
 * El cobro solo apunta en Konpify lo que el repartidor ya ha cobrado en mano o con el datáfono.
 */
export default function PanelEntrega({ id, onEntregada, onError }: Props) {
  const entrega = useEntregas((s) => s.entregas.find((e) => e.id === id));
  const ocupada = useEntregas((s) => Boolean(s.ocupadas[id]));
  const pendiente = useEntregas((s) => s.pendientes[id]);
  const { cobrar, entregar } = useEntregas.getState();
  const [error, setError] = useState<string | null>(null);
  const [celebrando, setCelebrando] = useState(false);

  async function hacer(fn: () => Promise<Resultado>, alTerminar?: () => void) {
    setError(null);
    try {
      await fn();
      alTerminar?.();
    } catch (e) {
      setError(
        e instanceof ErrorReparto
          ? e.message
          : "Algo ha fallado. Inténtalo de nuevo.",
      );
    }
  }

  /**
   * Entregar no espera a Konpify: la entrega se guarda en el teléfono y se envía por detrás (si no hay señal,
   * sale sola al volver), así que la celebración y la salida son inmediatas. Si Konpify la rechaza, se avisa.
   */
  function entregarYa() {
    setCelebrando(true);
    entregar(id).catch((e) =>
      onError?.(
        `${entrega?.order.name ?? "El pedido"} no se pudo marcar como entregado: ${e instanceof ErrorReparto ? e.message : "inténtalo de nuevo."}`,
      ),
    );
  }

  if (celebrando) return <Celebracion onFin={onEntregada} />;
  // Un paso sin confirmar bloquea el siguiente: no se cobra ni se entrega sobre algo que Konpify aún no sabe.
  // Mientras se está enviando (ocupada) no es «sin conexión»: solo se avisa si se ha quedado en cola.
  if (pendiente && entrega && !ocupada) {
    return (
      <div
        role="status"
        className="flex items-start gap-3 rounded-2xl bg-neutral-100 px-4 py-3 text-tinta"
      >
        <CloudOff className="mt-0.5 h-6 w-6 shrink-0" aria-hidden />
        <p className="text-base">
          <strong className="block">
            Pendiente de enviar: {NOMBRE_ACCION[pendiente].toLowerCase()}
          </strong>
          Sin conexión. Lo enviamos cuando vuelva la señal y podrás seguir con
          este pedido.
        </p>
      </div>
    );
  }
  if (!entrega)
    return (
      <p className="py-3 text-center text-base text-neutral-600">
        Cargando el pedido…
      </p>
    );
  if (entrega.status !== "en_camino" && entrega.status !== "en_destino")
    return null;

  const porCobrar =
    !entrega.payment.paid && entrega.payment.to_collect_cents > 0;
  const total = euros(entrega.payment.to_collect_cents, entrega.currency);
  const cobrado =
    entrega.payment.collected_method === "efectivo"
      ? `Cobrado en efectivo · ${euros(entrega.payment.collected_amount_cents ?? 0, entrega.currency)}`
      : entrega.payment.collected_method === "datafono"
        ? `Cobrado con datáfono · ${euros(entrega.payment.collected_amount_cents ?? 0, entrega.currency)}`
        : "Pagado · no hay que cobrar";

  return (
    <div className="space-y-2">
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-red-100 px-3 py-2 text-sm text-red-900"
        >
          {error}
        </p>
      )}

      {porCobrar ? (
        <>
          <div className="flex items-baseline justify-between gap-2 rounded-xl bg-sol px-3 py-1.5 text-tinta">
            <p className="text-sm font-semibold">Cobra</p>
            <p className="min-w-0 truncate text-right text-sm">
              <strong className="mr-1.5 text-xl font-extrabold">{total}</strong>
              {entrega.payment.pays_with && (
                <>con {entrega.payment.pays_with} €</>
              )}
              {entrega.payment.change && (
                <> · cambio {entrega.payment.change} €</>
              )}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => hacer(() => cobrar(id, "efectivo"))}
              disabled={ocupada}
              className="flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-brand px-2 text-sm font-bold text-white disabled:opacity-50"
            >
              <Banknote className="h-5 w-5" aria-hidden />
              Efectivo
            </button>
            <button
              onClick={() => hacer(() => cobrar(id, "datafono"))}
              disabled={ocupada}
              className="flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-brand-dark px-2 text-sm font-bold text-white disabled:opacity-50"
            >
              <CreditCard className="h-5 w-5" aria-hidden />
              Datáfono
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-xs font-semibold text-brand-dark">{cobrado}</p>
          <SlideToConfirm
            label="Desliza para entregar"
            busy={ocupada}
            onConfirm={entregarYa}
          />
        </>
      )}
    </div>
  );
}
