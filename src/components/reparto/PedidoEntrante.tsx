"use client";

import { Banknote, CircleCheck, Clock, LocateOff, ShoppingBag, Store, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { euros, resumenArticulos, zona } from "@/lib/reparto/formato";
import type { Entrega } from "@/lib/reparto/tipos";
import { calcularViaje, distancia, minutos, type Viaje } from "@/lib/reparto/viaje";
import type { StartPoint } from "@/lib/types";
import { useMyLocation } from "@/lib/useMyLocation";

type Props = {
  entrega: Entrega;
  /** Cuántos pedidos nuevos hay en total (si hay más de uno, «1 de 3»). */
  cuantos: number;
  tienda: StartPoint | null;
  ocupada: boolean;
  pendiente: boolean;
  onAceptar(): void;
  /** Lo deja para luego: sigue en la lista como nuevo. */
  onLuego(): void;
};

/**
 * Aviso de pedido nuevo que sube desde abajo sobre el mapa (o sobre la navegación), con lo que hay que
 * cobrar al cliente (nada si ya está pagado), la recogida en banana's, la zona de entrega y los tiempos reales por las calles desde donde estás.
 */
export default function PedidoEntrante({ entrega: e, cuantos, tienda, ocupada, pendiente, onAceptar, onLuego }: Props) {
  const { location: yo, status } = useMyLocation();
  const [viaje, setViaje] = useState<Viaje | null>(null);
  const [entrado, setEntrado] = useState(false);
  const boton = useRef<HTMLButtonElement>(null);
  // Se recalcula al moverse unos 100 m, no con cada lectura del GPS.
  const yoClave = yo ? `${yo.lat.toFixed(3)},${yo.lng.toFixed(3)}` : "";
  const zip = e.area.zip;

  useEffect(() => {
    const r = requestAnimationFrame(() => setEntrado(true));
    boton.current?.focus({ preventScroll: true });
    return () => cancelAnimationFrame(r);
  }, []);

  useEffect(() => {
    if (!tienda) return;
    let vale = true;
    const [lat, lng] = yoClave ? yoClave.split(",").map(Number) : [];
    calcularViaje(yoClave ? { lat, lng } : null, tienda.location, zip)
      .then((v) => vale && setViaje(v))
      .catch(() => vale && setViaje({ hastaTienda: null, hastaEntrega: null }));
    return () => {
      vale = false;
    };
  }, [yoClave, tienda, zip]);

  const total = viaje?.hastaTienda && viaje.hastaEntrega ? { s: viaje.hastaTienda.segundos + viaje.hastaEntrega.segundos, m: viaje.hastaTienda.metros + viaje.hastaEntrega.metros } : null;
  const porCobrar = !e.payment.paid && e.payment.to_collect_cents > 0;

  return (
    <div className="fixed inset-0 z-[65] flex items-end justify-center">
      <div aria-hidden className="absolute inset-0 bg-black/25" style={{ opacity: entrado ? 1 : 0, transition: "opacity 300ms ease-out" }} />
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="pe-titulo"
        aria-describedby="pe-ganancia"
        style={{ transform: entrado ? "none" : "translateY(110%)", transition: "transform 500ms cubic-bezier(0.32, 0.72, 0, 1)" }}
        className="relative mx-3 mb-[max(env(safe-area-inset-bottom),0.75rem)] w-full max-w-md overflow-hidden rounded-3xl border border-black/10 bg-white shadow-[0_-6px_30px_rgba(0,0,0,0.25)] motion-reduce:transition-none!"
      >
        <div className="px-5 pt-4">
          <div className="flex items-start justify-between gap-3">
            <p id="pe-titulo" className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-2.5 py-1 text-sm font-semibold text-white">
              <ShoppingBag className="h-4 w-4" aria-hidden />
              Pedido nuevo{cuantos > 1 ? ` · 1 de ${cuantos}` : ""}
            </p>
            <button onClick={onLuego} aria-label="Dejarlo para luego (sigue en tu lista)" className="-mt-1 -mr-2 flex h-12 w-12 items-center justify-center rounded-xl bg-neutral-100 text-tinta">
              <X className="h-5 w-5" aria-hidden />
            </button>
          </div>
          {porCobrar ? (
            <>
              <p className="mt-1 font-titulo text-5xl leading-none font-extrabold tabular-nums">{euros(e.payment.to_collect_cents, e.currency)}</p>
              <p id="pe-ganancia" className="mt-2 flex w-fit items-center gap-1.5 rounded-lg bg-sol px-2.5 py-1 text-sm font-semibold text-tinta">
                <Banknote className="h-4 w-4" aria-hidden />
                {e.payment.method === "cash_on_delivery" ? "Cobrar en efectivo al entregar" : "Cobrar al entregar"} · {e.order.name}
              </p>
            </>
          ) : (
            <p id="pe-ganancia" className="mt-2 flex w-fit items-center gap-1.5 rounded-lg bg-brand-soft px-2.5 py-1 text-base font-semibold text-brand-dark">
              <CircleCheck className="h-5 w-5" aria-hidden />
              Ya está pagado · no cobras nada · {e.order.name}
            </p>
          )}
        </div>

        <ul className="mt-3 divide-y divide-neutral-200 border-y border-neutral-200 text-base">
          <li className="flex min-h-12 items-center gap-3 px-5 py-2">
            <ShoppingBag className="h-5 w-5 shrink-0" aria-hidden />
            {resumenArticulos(e)}
          </li>
          <li className="flex min-h-12 items-center gap-3 px-5 py-2">
            <Clock className="h-5 w-5 shrink-0" aria-hidden />
            {!viaje ? (
              <span className="h-4 w-40 animate-pulse rounded-full bg-neutral-200" aria-label="Calculando el tiempo" />
            ) : total ? (
              <span>
                <strong className="font-semibold">{minutos(total.s)}</strong> ({distancia(total.m)}) en total
              </span>
            ) : viaje.hastaEntrega ? (
              <span>
                <strong className="font-semibold">{minutos(viaje.hastaEntrega.segundos)}</strong> de banana&apos;s a la entrega
              </span>
            ) : (
              <span className="text-neutral-600">Sin tiempo estimado</span>
            )}
          </li>
        </ul>

        {/* Recogida y entrega, unidas por una línea, con el tiempo de cada tramo. */}
        <ol className="px-5 py-3">
          <li className="relative flex gap-3 pb-4">
            <span className="absolute top-8 bottom-0 left-[0.9rem] w-0.5 bg-neutral-300" aria-hidden />
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-white">
              <Store className="h-4 w-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-lg leading-tight font-bold">Recogida en banana&apos;s</p>
              <p className="text-sm text-neutral-600">
                {tienda?.label ?? "La tienda"}
                {viaje?.hastaTienda && ` · ${minutos(viaje.hastaTienda.segundos)} desde donde estás (${distancia(viaje.hastaTienda.metros)})`}
              </p>
            </div>
          </li>
          <li className="flex gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center" aria-hidden>
              <span className="h-4 w-4 rounded-sm bg-tinta ring-4 ring-tinta/15" />
            </span>
            <div className="min-w-0">
              <p className="text-lg leading-tight font-bold">{zona(e.area)}</p>
              <p className="text-sm text-neutral-600">
                {viaje?.hastaEntrega ? `${minutos(viaje.hastaEntrega.segundos)} desde banana's (${distancia(viaje.hastaEntrega.metros)}) · ` : ""}
                La calle exacta sale al aceptar
              </p>
            </div>
          </li>
        </ol>

        {(status === "denied" || status === "unavailable") && (
          <p className="mx-5 mb-3 flex items-start gap-2 rounded-xl bg-neutral-100 px-3 py-2 text-sm text-neutral-800">
            <LocateOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            Activa la ubicación para saber cuánto tardas hasta banana&apos;s.
          </p>
        )}

        <div className="px-5 pb-5">
          <button
            ref={boton}
            onClick={onAceptar}
            disabled={ocupada || pendiente}
            className="flex min-h-14 w-full items-center justify-center rounded-2xl bg-[#101311] text-lg font-semibold text-white transition-transform duration-150 ease-out active:scale-[0.98] disabled:opacity-50"
          >
            {ocupada ? "Aceptando…" : "Aceptar pedido"}
          </button>
        </div>
      </section>
    </div>
  );
}
