"use client";

import {
  Check,
  ChevronLeft,
  ChevronRight,
  CornerUpLeft,
  Ellipsis,
  Flag,
  LogOut,
  Navigation,
  NotebookPen,
  Package,
  SkipForward,
  Undo2,
  X,
} from "lucide-react";
import { useState } from "react";
import type { GroupItem } from "@/lib/nav/group";
import { formatDistance } from "@/lib/nav/steps";
import { stopDetails } from "@/lib/stopInfo";
import type { Stop } from "@/lib/types";

/** Flechas para repasar las paradas (anterior / siguiente) sin cambiar de destino. */
export function BrowseRow({
  label,
  badge,
  onPrev,
  onNext,
}: {
  label: string;
  badge?: string;
  onPrev: (() => void) | null;
  onNext: (() => void) | null;
}) {
  const arrow =
    "flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-neutral-800 disabled:text-neutral-300";
  return (
    <div className="mb-1 flex items-center gap-2">
      <button
        onClick={onPrev ?? undefined}
        disabled={!onPrev}
        aria-label="Parada anterior"
        className={arrow}
      >
        <ChevronLeft className="h-6 w-6" aria-hidden />
      </button>
      <div className="flex min-w-0 flex-1 flex-col items-center">
        <p className="truncate text-xs font-medium uppercase tracking-wide text-neutral-500">
          {label}
        </p>
        {badge && (
          <span className="mt-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
            {badge}
          </span>
        )}
      </div>
      <button
        onClick={onNext ?? undefined}
        disabled={!onNext}
        aria-label="Parada siguiente"
        className={arrow}
      >
        <ChevronRight className="h-6 w-6" aria-hidden />
      </button>
    </div>
  );
}

/** Otra parada de la ruta, vista con las flechas o tocando su punto: se puede marcar sin dejar de ir al destino. */
export function ViewedStop({
  stop,
  meters,
  onDelivered,
  onFailed,
  onReopen,
  onNavigate,
  onBack,
  readOnly = false,
}: {
  stop: Stop;
  meters: number | null;
  onDelivered: () => void;
  onFailed: () => void;
  onReopen: () => void;
  onNavigate: () => void;
  onBack: () => void;
  /** En reparto las paradas se cierran desde la de destino, con su cobro: aquí solo se miran. */
  readOnly?: boolean;
}) {
  const details = stopDetails(stop);
  const failed = stop.outcome === "failed";
  return (
    <>
      <p className="truncate text-lg font-semibold">
        {stop.label}
        {(stop.packages ?? 1) > 1 && (
          <span className="ml-2 inline-flex items-center gap-0.5 text-sm font-medium text-amber-700">
            <Package className="h-4 w-4" aria-hidden />×{stop.packages}
          </span>
        )}
      </p>
      {details && (
        <p className="flex items-center gap-1 text-sm font-medium text-neutral-700">
          <NotebookPen className="h-4 w-4 shrink-0" aria-hidden />
          <span className="truncate">{details}</span>
        </p>
      )}
      <p className="mt-0.5 text-sm">
        {!stop.done ? (
          <span className="text-neutral-600">
            Pendiente
            {meters !== null ? ` · a ${formatDistance(meters)} de ti` : ""}
          </span>
        ) : failed ? (
          <span className="font-medium text-red-700">
            No entregada{stop.failReason ? `: ${stop.failReason}` : ""}
          </span>
        ) : (
          <span className="font-medium text-emerald-700">Entregada</span>
        )}
      </p>
      <div
        className={`mt-3 grid grid-cols-2 gap-2 ${readOnly ? "hidden" : ""}`}
      >
        {(!stop.done || failed) && (
          <button
            onClick={onDelivered}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-brand py-3.5 text-lg font-bold text-white"
          >
            <Check className="h-5 w-5" strokeWidth={3} aria-hidden /> Entregado
          </button>
        )}
        {(!stop.done || !failed) && (
          <button
            onClick={onFailed}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-red-50 py-3.5 font-semibold text-red-800"
          >
            <X className="h-5 w-5" aria-hidden /> No entregado
          </button>
        )}
        {stop.done && (
          <button
            onClick={onReopen}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-neutral-100 py-3.5 font-semibold text-neutral-700"
          >
            <Undo2 className="h-5 w-5" aria-hidden /> Dejar pendiente
          </button>
        )}
      </div>
      <div className={`mt-2 grid gap-2 ${stop.done ? "" : "grid-cols-2"}`}>
        {!stop.done && (
          <button
            onClick={onNavigate}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-neutral-100 py-3 text-sm font-semibold text-neutral-800"
          >
            <Navigation className="h-4 w-4" aria-hidden /> Ir a esta ahora
          </button>
        )}
        <button
          onClick={onBack}
          className="flex items-center justify-center gap-1.5 rounded-xl bg-neutral-100 py-3 text-sm font-semibold text-neutral-800"
        >
          <CornerUpLeft className="h-4 w-4" aria-hidden /> Volver a la actual
        </button>
      </div>
    </>
  );
}

export function GroupList({
  street,
  items,
  onMark,
}: {
  street: string;
  items: GroupItem[];
  onMark: (s: Stop, o: "delivered" | "failed") => void;
}) {
  if (items.length === 0) return null;
  return (
    <div className="mt-1">
      <p className="truncate text-lg font-semibold">{street}</p>
      <ul className="mt-2 flex max-h-[38vh] flex-col gap-1.5 overflow-y-auto">
        {items.map((it) => (
          <li
            key={it.stop.id}
            className="flex items-center gap-2 rounded-xl bg-neutral-50 p-2"
          >
            <span
              className={`w-14 shrink-0 text-center text-xs font-bold ${it.side ? "text-brand-dark" : "text-neutral-400"}`}
              title={
                it.side
                  ? `A tu ${it.side === "right" ? "derecha" : "izquierda"}`
                  : "Lado desconocido"
              }
            >
              {it.side === "left"
                ? "‹ izq."
                : it.side === "right"
                  ? "der. ›"
                  : "—"}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">
                Nº {it.number ?? "s/n"}
                {(it.stop.packages ?? 1) > 1 && (
                  <span className="ml-1.5 inline-flex items-center gap-0.5 text-xs font-medium text-amber-700">
                    <Package className="h-3 w-3" aria-hidden />×
                    {it.stop.packages}
                  </span>
                )}
              </p>
              <p className="truncate text-xs text-neutral-500">
                {Math.abs(it.ahead) < 15
                  ? "aquí"
                  : it.ahead > 0
                    ? `${Math.round(it.ahead / 5) * 5} m adelante`
                    : `${Math.round(-it.ahead / 5) * 5} m atrás`}
                {stopDetails(it.stop) ? ` · ${stopDetails(it.stop)}` : ""}
              </p>
            </div>
            <button
              onClick={() => onMark(it.stop, "delivered")}
              aria-label={`Entregado ${it.stop.label}`}
              className="rounded-lg bg-brand px-3 py-2 text-sm font-bold text-white"
            >
              <Check className="h-4 w-4" strokeWidth={3} aria-hidden />
            </button>
            <button
              onClick={() => onMark(it.stop, "failed")}
              aria-label={`No entregado ${it.stop.label}`}
              className="rounded-lg bg-red-50 px-3 py-2 text-sm font-bold text-red-800"
            >
              <X className="h-4 w-4" strokeWidth={3} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Menu({
  onSkip,
  onExit,
  onFail,
}: {
  onSkip: () => void;
  onExit: () => void;
  onFail?: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Más opciones"
        className="h-full min-h-12 min-w-12 rounded-xl bg-neutral-100 px-4 text-xl font-bold text-neutral-700"
      >
        <Ellipsis className="h-5 w-5" aria-hidden />
      </button>
      {open && (
        <div className="absolute bottom-full right-0 mb-2 w-48 overflow-hidden rounded-xl bg-white shadow-xl ring-1 ring-black/10">
          <button
            onClick={() => {
              setOpen(false);
              onSkip();
            }}
            className="flex min-h-12 w-full items-center gap-2 px-4 py-3 text-left text-base font-medium hover:bg-neutral-50"
          >
            <SkipForward className="h-4 w-4" aria-hidden /> Saltar (dejar para
            el final)
          </button>
          {onFail && (
            <button
              onClick={() => {
                setOpen(false);
                onFail();
              }}
              className="flex min-h-12 w-full items-center gap-2 border-t border-neutral-100 px-4 py-3 text-left text-base font-medium hover:bg-neutral-50"
            >
              <X className="h-4 w-4" aria-hidden /> No se pudo entregar
            </button>
          )}
          <button
            onClick={onExit}
            className="flex w-full items-center gap-2 border-t border-neutral-100 px-4 py-3 text-left text-sm font-medium text-red-700 hover:bg-neutral-50"
          >
            <LogOut className="h-4 w-4" aria-hidden /> Salir de la navegación
          </button>
        </div>
      )}
    </div>
  );
}

export function Finished({
  stops,
  onExit,
}: {
  stops: Stop[];
  onExit: () => void;
}) {
  const ok = stops.filter(
    (s) => s.outcome === "delivered" || (s.done && !s.outcome),
  ).length;
  const failed = stops.filter((s) => s.outcome === "failed").length;
  return (
    <div className="py-2 text-center">
      <Flag className="mx-auto h-8 w-8 text-brand" aria-hidden />
      <p className="mt-1 text-2xl font-bold">¡Ruta terminada!</p>
      <p className="mt-1 text-neutral-600">
        {ok} {ok === 1 ? "entregada" : "entregadas"}
        {failed > 0 ? ` · ${failed} sin entregar` : ""}
      </p>
      <button
        onClick={onExit}
        className="mt-3 w-full rounded-xl bg-brand py-3.5 font-semibold text-white"
      >
        Volver a la ruta
      </button>
    </div>
  );
}
