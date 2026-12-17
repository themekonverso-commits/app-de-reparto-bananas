"use client";

import { Banknote, ChevronRight, Clock, CloudOff, MapPin } from "lucide-react";
import { cobro, direccion, euros, hora, resumenArticulos, zona } from "@/lib/reparto/formato";
import { ETIQUETA_ESTADO, type Entrega } from "@/lib/reparto/tipos";
import SlideToConfirm from "../SlideToConfirm";

type Props = { entrega: Entrega; zonaHoraria: string; ocupada: boolean; /** Hay un paso guardado en el teléfono sin confirmar. */ pendiente?: boolean; onAbrir(): void; onAceptar(): void; onRechazar(): void };

const TONO: Partial<Record<Entrega["status"], string>> = {
  aceptada: "bg-brand-soft text-brand-dark",
  en_camino: "bg-sol text-tinta",
  en_destino: "bg-sol text-tinta",
  entregada: "bg-neutral-200 text-neutral-700",
  fallida: "bg-red-100 text-red-800",
};

/** Un pedido en la bandeja: zona (o calle si ya está aceptado), hora, artículos, total y lo que hay que cobrar. */
export default function Tarjeta({ entrega: e, zonaHoraria, ocupada, pendiente = false, onAbrir, onAceptar, onRechazar }: Props) {
  const nueva = e.status === "asignada";
  const aCobrar = cobro(e);
  const calle = e.details_visible ? direccion(e.address).calle : "";

  return (
    <article className={`rounded-3xl border border-neutral-200 bg-white p-4 ${nueva ? "ring-2 ring-sol" : ""}`}>
      <button onClick={onAbrir} className="flex w-full items-start gap-3 text-left" aria-label={`Abrir el pedido ${e.order.name}`}>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-neutral-600">
            <span className="font-semibold text-tinta">{e.order.name}</span>
            {!nueva && <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${TONO[e.status] ?? "bg-neutral-200"}`}>{ETIQUETA_ESTADO[e.status]}</span>}
            <span className="flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" aria-hidden />
              {hora(e.order.created_at, zonaHoraria)}
            </span>
          </p>
          <p className="mt-1 flex items-start gap-1 text-xl leading-tight font-semibold">
            <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden />
            <span className="min-w-0">{calle || zona(e.area)}</span>
          </p>
          {calle && <p className="pl-6 text-sm text-neutral-600">{zona(e.area)}</p>}
          <p className="mt-1 pl-6 text-base text-neutral-700">
            {resumenArticulos(e)} · {euros(e.total_cents, e.currency)}
          </p>
        </div>
        <ChevronRight className="mt-1 h-6 w-6 shrink-0 text-neutral-400" aria-hidden />
      </button>

      {aCobrar && !["entregada", "fallida"].includes(e.status) && (
        <p className="mt-3 flex items-center gap-2 rounded-2xl bg-sol px-3 py-2 text-base font-bold text-tinta">
          <Banknote className="h-5 w-5 shrink-0" aria-hidden />
          {aCobrar}
        </p>
      )}
      {pendiente && (
        <p className="mt-2 flex items-center gap-2 rounded-2xl bg-neutral-100 px-3 py-2 text-sm font-semibold text-neutral-800">
          <CloudOff className="h-4 w-4 shrink-0" aria-hidden />
          Pendiente de enviar
        </p>
      )}
      {e.status === "fallida" && e.fail_reason && <p className="mt-2 pl-6 text-sm text-red-800">{e.fail_reason}</p>}

      {nueva && (
        <div className="mt-3 space-y-1">
          <SlideToConfirm label="Desliza para aceptar" onConfirm={onAceptar} busy={ocupada} disabled={pendiente} />
          <button onClick={onRechazar} disabled={ocupada || pendiente} className="min-h-12 w-full rounded-2xl text-base font-medium text-red-700 disabled:opacity-40">
            No puedo llevarlo
          </button>
        </div>
      )}
    </article>
  );
}
