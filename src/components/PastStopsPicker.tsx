"use client";

import { Check, ChevronLeft, X } from "lucide-react";
import { useState } from "react";
import { shortDay, useRoutes } from "@/lib/routes";
import type { Stop } from "@/lib/types";

/**
 * Elegir paradas de una ruta anterior: primero la ruta, luego las paradas.
 * Vienen marcadas las que no se entregaron (lo normal es volver a llevarlas).
 */
export default function PastStopsPicker({ excludeId, initialRouteId, onChange }: { excludeId?: string | null; initialRouteId?: string; onChange(stops: Stop[]): void }) {
  const routes = useRoutes((s) => s.routes);
  const candidates = routes
    .filter((r) => r.id !== excludeId && r.data.stops.length > 0)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  const [routeId, setRouteId] = useState<string | null>(initialRouteId ?? null);
  const [picked, setPicked] = useState<Set<string>>(() => preselect(routes.find((r) => r.id === initialRouteId)?.data.stops ?? []));
  const route = candidates.find((r) => r.id === routeId);

  function choose(id: string) {
    const stops = candidates.find((r) => r.id === id)?.data.stops ?? [];
    const sel = preselect(stops);
    setRouteId(id);
    setPicked(sel);
    onChange(stops.filter((s) => sel.has(s.id)));
  }

  function toggle(id: string) {
    const next = new Set(picked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setPicked(next);
    onChange(route!.data.stops.filter((s) => next.has(s.id)));
  }

  if (!candidates.length) return <p className="rounded-lg bg-neutral-50 px-3 py-3 text-sm text-neutral-500">No hay rutas anteriores con paradas.</p>;

  if (!route)
    return (
      <ul className="flex flex-col divide-y divide-neutral-100 rounded-xl border border-neutral-200">
        {candidates.map((r) => (
          <li key={r.id}>
            <button onClick={() => choose(r.id)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left">
              <span className="w-14 shrink-0 text-sm text-neutral-500">{shortDay(r.date)}</span>
              <span className="min-w-0 flex-1 truncate font-medium">{r.name}</span>
              <span className="text-xs text-neutral-500">{r.data.stops.length} paradas</span>
            </button>
          </li>
        ))}
      </ul>
    );

  return (
    <div className="rounded-xl border border-neutral-200">
      <div className="flex items-center gap-2 border-b border-neutral-100 px-2 py-2">
        <button
          onClick={() => {
            setRouteId(null);
            onChange([]);
          }}
          aria-label="Elegir otra ruta"
          className="rounded-full p-1.5 text-neutral-600 hover:bg-neutral-100"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </button>
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">
          {shortDay(route.date)} · {route.name}
        </p>
        <span className="pr-2 text-xs text-neutral-500">
          {picked.size} de {route.data.stops.length}
        </span>
      </div>
      <ul className="max-h-64 overflow-y-auto">
        {route.data.stops.map((s) => {
          const on = picked.has(s.id);
          return (
            <li key={s.id}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2">
                <input type="checkbox" checked={on} onChange={() => toggle(s.id)} className="h-4 w-4 accent-[var(--color-brand)]" />
                <span className="min-w-0 flex-1 truncate text-sm">{s.label}</span>
                {s.outcome === "failed" ? (
                  <X className="h-4 w-4 shrink-0 text-red-600" aria-label="No entregada" />
                ) : s.done ? (
                  <Check className="h-4 w-4 shrink-0 text-emerald-600" aria-label="Entregada" />
                ) : null}
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Se proponen las que quedaron sin entregar; si se entregaron todas, ninguna. */
export function preselect(stops: Stop[]): Set<string> {
  return new Set(stops.filter((s) => !s.done || s.outcome === "failed").map((s) => s.id));
}
