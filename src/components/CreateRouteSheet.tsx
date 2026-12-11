"use client";

import { CalendarDays, ChevronRight, CopyPlus, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { createRoute } from "@/lib/routeActions";
import { dayKey, defaultRouteName, longDay, useRoutes } from "@/lib/routes";
import type { Stop } from "@/lib/types";
import PastStopsPicker, { preselect } from "./PastStopsPicker";

type Props = {
  onClose(): void;
  /** Para «Copiar paradas en una nueva ruta»: abre con esa ruta elegida. */
  copyFrom?: string;
};

/** «Crea una ruta»: nombre opcional, fecha (hoy, mañana o elegir) y paradas pasadas para trasladar. */
export default function CreateRouteSheet({ onClose, copyFrom }: Props) {
  const routes = useRoutes((s) => s.routes);
  const titleId = useId();
  const [today] = useState(() => dayKey(new Date()));
  const [tomorrow] = useState(() => dayKey(new Date(Date.now() + 86_400_000)));
  const [date, setDate] = useState(today);
  const [picking, setPicking] = useState(false);
  const [name, setName] = useState("");
  const [copy, setCopy] = useState(Boolean(copyFrom));
  const [stops, setStops] = useState<Stop[]>(() => {
    const from = useRoutes.getState().routes.find((r) => r.id === copyFrom)?.data.stops ?? [];
    const sel = preselect(from);
    return from.filter((s) => sel.has(s.id));
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function confirm() {
    createRoute({ name, date, stops: copy ? stops : undefined });
    onClose();
  }

  const option = (key: string, label: string) => (
    <label className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 ${date === key && !picking ? "border-brand bg-brand-soft/40" : "border-neutral-200"}`}>
      <CalendarDays className="h-5 w-5 text-neutral-600" aria-hidden />
      <span className="flex-1">
        <span className="font-semibold">{label}</span> <span className="text-neutral-500">{longDay(key)}</span>
      </span>
      <input
        type="radio"
        name={`${titleId}-date`}
        checked={date === key && !picking}
        onChange={() => {
          setDate(key);
          setPicking(false);
        }}
        className="h-5 w-5 accent-[var(--color-brand)]"
      />
    </label>
  );

  return (
    <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="fixed inset-0 z-[80] flex justify-center bg-white">
      <div className="flex w-full max-w-md flex-col">
        <div className="flex-1 overflow-y-auto px-4 pt-[max(env(safe-area-inset-top),0.75rem)]">
          <button onClick={onClose} aria-label="Cerrar" className="-ml-2 rounded-full p-2 text-neutral-600 hover:bg-neutral-100">
            <X className="h-6 w-6" aria-hidden />
          </button>
          <h2 id={titleId} className="mt-2 text-2xl font-bold">
            Crea una ruta
          </h2>

          <label className="mt-5 block text-sm text-neutral-600" htmlFor={`${titleId}-name`}>
            Nombre de la ruta (opcional)
          </label>
          <input
            id={`${titleId}-name`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={defaultRouteName(date, routes)}
            className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-3 text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
          />

          <p className="mt-5 text-sm text-neutral-600">Selecciona la fecha</p>
          <div className="mt-2 flex flex-col gap-2">
            {option(today, "Hoy")}
            {option(tomorrow, "Mañana")}
            <label className={`flex items-center gap-3 rounded-xl border px-3 py-3 ${picking ? "border-brand bg-brand-soft/40" : "border-neutral-200"}`}>
              <CalendarDays className="h-5 w-5 text-neutral-600" aria-hidden />
              <span className="flex-1 font-semibold">Elegir una fecha</span>
              {picking ? (
                <input
                  type="date"
                  value={date}
                  onChange={(e) => e.target.value && setDate(e.target.value)}
                  className="rounded-md border border-neutral-300 px-2 py-1 text-sm"
                  aria-label="Fecha de la ruta"
                />
              ) : (
                <button onClick={() => setPicking(true)} aria-label="Elegir una fecha" className="p-1 text-neutral-500">
                  <ChevronRight className="h-5 w-5" aria-hidden />
                </button>
              )}
            </label>
          </div>

          <p className="mt-5 text-sm text-neutral-600">Opciones de inicio rápido</p>
          <label className="mt-2 flex cursor-pointer items-center gap-3 rounded-xl border border-neutral-200 px-3 py-3">
            <CopyPlus className="h-5 w-5 text-neutral-600" aria-hidden />
            <span className="flex-1 font-medium">Elige paradas pasadas para trasladar</span>
            <input type="checkbox" checked={copy} onChange={(e) => setCopy(e.target.checked)} className="h-5 w-5 accent-[var(--color-brand)]" />
          </label>
          {copy && (
            <div className="mt-2 pb-4">
              <PastStopsPicker initialRouteId={copyFrom} onChange={setStops} />
            </div>
          )}
        </div>
        <div className="px-4 pb-[max(env(safe-area-inset-bottom),1rem)] pt-3">
          <button onClick={confirm} className="w-full rounded-xl bg-brand py-3.5 text-base font-bold text-white">
            Confirmar{copy && stops.length ? ` (${stops.length} ${stops.length === 1 ? "parada" : "paradas"})` : ""}
          </button>
        </div>
      </div>
    </div>
  );
}
