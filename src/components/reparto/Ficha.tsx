"use client";

import { useState } from "react";
import { ArrowLeft, Banknote, MapPin, MessageCircle, Phone, StickyNote } from "lucide-react";
import { atributos, cobro, direccion, enlaceLlamar, enlaceWhatsApp, euros, hora, resumenArticulos, telefono, zona } from "@/lib/reparto/formato";
import { ETIQUETA_ESTADO, type Entrega } from "@/lib/reparto/tipos";
import SlideToConfirm from "../SlideToConfirm";
import PanelEntrega from "./PanelEntrega";

type Props = {
  entrega: Entrega;
  zonaHoraria: string;
  ocupada: boolean;
  onCerrar(): void;
  onAceptar(): void;
  onRechazar(): void;
  onNoEntregado(): void;
  /** Hay un paso guardado en el teléfono sin confirmar. */
  pendiente?: boolean;
  onError?(mensaje: string): void;
};

/** Ficha del pedido. Antes de aceptar solo hay zona, artículos y cobro; después, cliente, dirección y detalle. */
export default function Ficha({ entrega: e, zonaHoraria, ocupada, onCerrar, onAceptar, onRechazar, onNoEntregado, pendiente = false, onError }: Props) {
  // Si la ficha se abrió con el pedido en la calle, el panel sigue montado al entregarlo (para la celebración).
  const [enPuerta] = useState(() => e.status === "en_camino" || e.status === "en_destino");
  const tel = telefono(e.customer?.phone);
  const dir = direccion(e.address);
  const aCobrar = cobro(e);
  const extras = atributos(e.custom_attributes);

  return (
    <div className="fixed inset-0 z-[45] flex justify-center bg-crema">
      <div className="flex w-full max-w-md flex-col">
        <header className="flex items-center gap-2 bg-brand-dark px-2 pt-[max(env(safe-area-inset-top),0.5rem)] pb-2 text-crema">
          <button onClick={onCerrar} aria-label="Volver a los pedidos" className="flex h-12 w-12 items-center justify-center rounded-full">
            <ArrowLeft className="h-6 w-6" aria-hidden />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="font-titulo text-xl leading-tight font-extrabold text-sol">Pedido {e.order.name}</h1>
            <p className="text-sm text-crema/80">
              {ETIQUETA_ESTADO[e.status]} · pedido a las {hora(e.order.created_at, zonaHoraria)}
            </p>
          </div>
        </header>

        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {aCobrar ? (
            <section className="rounded-2xl bg-sol px-4 py-3 text-tinta">
              <p className="flex items-center gap-2 text-xl font-bold">
                <Banknote className="h-6 w-6 shrink-0" aria-hidden />
                {aCobrar}
              </p>
              {(e.payment.pays_with || e.payment.change) && (
                <p className="mt-1 text-base">
                  {e.payment.pays_with && <>Paga con <strong>{e.payment.pays_with} €</strong></>}
                  {e.payment.pays_with && e.payment.change && " · "}
                  {e.payment.change && <>lleva <strong>{e.payment.change} €</strong> de cambio</>}
                </p>
              )}
            </section>
          ) : (
            <section className="rounded-2xl bg-brand-soft px-4 py-3 text-base font-semibold text-brand-dark">Ya está pagado · {euros(e.total_cents, e.currency)}</section>
          )}

          {e.details_visible ? (
            <>
              <section className="rounded-2xl bg-white px-4 py-3 shadow-sm">
                <p className="text-sm text-neutral-600">Cliente</p>
                <p className="text-xl font-semibold">{e.customer?.name || "Sin nombre"}</p>
                <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] gap-2">
                  {tel ? (
                    <>
                      <a href={enlaceLlamar(tel)} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-brand text-lg font-semibold text-white">
                        <Phone className="h-5 w-5" aria-hidden />
                        Llamar
                      </a>
                      <a href={enlaceWhatsApp(tel)} target="_blank" rel="noopener noreferrer" className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-[#128C4B] text-lg font-semibold text-white">
                        <MessageCircle className="h-5 w-5" aria-hidden />
                        WhatsApp
                      </a>
                    </>
                  ) : (
                    <p className="col-span-2 text-base text-neutral-600">El pedido no trae teléfono.</p>
                  )}
                </div>
                {tel && <p className="mt-2 text-center text-xs text-neutral-600">Si no tiene WhatsApp, usa Llamar</p>}
              </section>

              <section className="rounded-2xl bg-white px-4 py-3 shadow-sm">
                <p className="flex items-center gap-1 text-sm text-neutral-600">
                  <MapPin className="h-4 w-4" aria-hidden />
                  Dirección
                </p>
                <p className="text-xl font-semibold">{dir.calle || "Sin dirección"}</p>
                {dir.resto && <p className="text-base text-neutral-700">{dir.resto}</p>}
              </section>

              {e.note && (
                <section className="rounded-2xl bg-white px-4 py-3 shadow-sm">
                  <p className="flex items-center gap-1 text-sm text-neutral-600">
                    <StickyNote className="h-4 w-4" aria-hidden />
                    Nota del pedido
                  </p>
                  <p className="text-base whitespace-pre-line">{e.note}</p>
                </section>
              )}

              <section className="rounded-2xl bg-white px-4 py-3 shadow-sm">
                <p className="text-sm text-neutral-600">Lo que lleva · {resumenArticulos(e)}</p>
                <ul className="mt-1 divide-y divide-neutral-100">
                  {(e.line_items ?? []).map((l, i) => (
                    <li key={i} className="flex gap-3 py-2 text-base">
                      <span className="w-8 shrink-0 font-semibold text-brand">{l.quantity}×</span>
                      <span className="min-w-0 flex-1">
                        {l.title}
                        {l.variant_title && <span className="block text-sm text-neutral-600">{l.variant_title}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
                {extras.length > 0 && (
                  <dl className="mt-2 border-t border-neutral-100 pt-2 text-sm">
                    {extras.map((a) => (
                      <div key={a.clave} className="flex gap-2 py-0.5">
                        <dt className="text-neutral-600 first-letter:uppercase">{a.clave}:</dt>
                        <dd className="font-medium">{a.valor}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </section>
            </>
          ) : (
            <section className="rounded-2xl bg-white px-4 py-4 shadow-sm">
              <p className="text-xl font-semibold">{zona(e.area)}</p>
              <p className="text-base text-neutral-700">
                {resumenArticulos(e)} · {euros(e.total_cents, e.currency)}
              </p>
              <p className="mt-3 text-sm text-neutral-600">
                {e.status === "asignada" ? "El nombre, el teléfono y la dirección aparecen cuando aceptas el pedido." : "Los datos del cliente ya no están disponibles."}
              </p>
            </section>
          )}
        </div>

        {(enPuerta || e.status === "en_camino" || e.status === "en_destino") && e.status !== "fallida" && (
          <footer className="border-t border-neutral-200 bg-white px-4 pt-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
            <PanelEntrega id={e.id} onEntregada={onCerrar} onNoEntregado={onNoEntregado} onError={onError} />
          </footer>
        )}

        {e.status === "asignada" && (
          <footer className="space-y-2 border-t border-neutral-200 bg-white px-4 pt-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
            <SlideToConfirm label="Desliza para aceptar" onConfirm={onAceptar} busy={ocupada} disabled={pendiente} />
            <button onClick={onRechazar} disabled={ocupada || pendiente} className="min-h-12 w-full rounded-2xl text-base font-medium text-red-700 disabled:opacity-40">
              No puedo llevarlo
            </button>
          </footer>
        )}
      </div>
    </div>
  );
}
