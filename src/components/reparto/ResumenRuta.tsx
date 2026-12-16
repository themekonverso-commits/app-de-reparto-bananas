"use client";

import { Flag } from "lucide-react";
import { useEntregas } from "@/lib/reparto/entregas";
import { euros } from "@/lib/reparto/formato";
import { totalesDeHoy } from "@/lib/reparto/resumen";

/** «Ruta terminada»: entregas del día y lo que hay que entregar en caja. */
export default function ResumenRuta({ onSalir }: { onSalir(): void }) {
  const t = totalesDeHoy(useEntregas((s) => s.entregas));
  return (
    <div className="py-2 text-center">
      <Flag className="mx-auto h-8 w-8 text-brand" aria-hidden />
      <p className="mt-1 font-titulo text-2xl font-extrabold text-brand-dark">¡Ruta terminada!</p>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-2xl bg-brand-soft px-2 py-3">
          <dd className="text-2xl font-extrabold text-brand-dark">{t.entregadas}</dd>
          <dt className="text-xs font-medium text-neutral-700">{t.entregadas === 1 ? "entrega" : "entregas"}</dt>
        </div>
        <div className="rounded-2xl bg-sol px-2 py-3">
          <dd className="text-xl font-extrabold text-tinta">{euros(t.efectivo, t.moneda)}</dd>
          <dt className="text-xs font-medium text-tinta">en efectivo</dt>
        </div>
        <div className="rounded-2xl bg-neutral-100 px-2 py-3">
          <dd className="text-xl font-extrabold text-tinta">{euros(t.datafono, t.moneda)}</dd>
          <dt className="text-xs font-medium text-neutral-700">con datáfono</dt>
        </div>
      </dl>
      {t.fallidas > 0 && <p className="mt-2 text-sm text-red-800">{t.fallidas === 1 ? "1 pedido sin entregar" : `${t.fallidas} pedidos sin entregar`}</p>}
      <p className="mt-2 text-xs text-neutral-600">Totales de hoy. El efectivo se entrega en banana&apos;s.</p>
      <button onClick={onSalir} className="mt-3 min-h-14 w-full rounded-2xl bg-brand text-lg font-semibold text-white">
        Volver a los pedidos
      </button>
    </div>
  );
}
