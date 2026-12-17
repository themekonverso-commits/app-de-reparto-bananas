"use client";

import { Check, NotebookPen, Package, TriangleAlert, X } from "lucide-react";
import type { NavProgress } from "@/lib/nav/engine";
import { formatDistance } from "@/lib/nav/steps";
import { formatDuration, formatTime } from "@/lib/route";
import { stopDetails } from "@/lib/stopInfo";
import type { Stop } from "@/lib/types";

/**
 * Cabecera del panel con lo que queda: tiempo (ETA) grande, distancia y hora de llegada.
 * `now` es la hora de la última posición (el GPS la da en milisegundos).
 */
export function TripSummary({
  progress,
  now,
  position,
}: {
  progress: NavProgress | null;
  now: number | null;
  position?: string;
}) {
  const ready = progress && now !== null;
  return (
    <div className="flex items-center justify-between gap-2 pb-1.5">
      <p className="flex min-w-0 items-baseline gap-2 tabular-nums">
        <span className="shrink-0 text-2xl leading-none font-extrabold text-brand">
          {ready
            ? formatDuration(Math.max(60, progress.remainingSeconds))
            : "—"}
        </span>
        <span className="truncate text-sm text-neutral-700">
          {ready ? (
            <>
              {formatDistance(progress.remainingMeters)} ·{" "}
              <strong className="font-semibold text-neutral-900">
                {formatTime(new Date(now + progress.remainingSeconds * 1000))}
              </strong>
            </>
          ) : (
            "Calculando…"
          )}
        </span>
      </p>
      {position && (
        <p className="shrink-0 rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs font-semibold text-neutral-700">
          {position}
        </p>
      )}
    </div>
  );
}

/** Cabecera al llegar: ya no hay tiempo que contar. */
export function ArrivedSummary({ position }: { position?: string }) {
  return (
    <div className="flex items-center justify-between gap-2 pb-1.5">
      <p className="text-2xl leading-none font-extrabold text-brand">
        Has llegado
      </p>
      {position && (
        <p className="shrink-0 rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs font-semibold text-neutral-700">
          {position}
        </p>
      )}
    </div>
  );
}

/** La parada de destino en una línea: dirección, bultos y pedido. */
export function DestinationLine({ stop }: { stop: Stop }) {
  const details = stopDetails(stop);
  return (
    <div className="mb-2 border-t border-neutral-100 pt-1.5">
      <p className="truncate text-base font-semibold">
        {stop.label}
        {(stop.packages ?? 1) > 1 && (
          <span className="ml-2 inline-flex items-center gap-0.5 text-sm font-medium text-amber-700">
            <Package className="h-4 w-4" aria-hidden />×{stop.packages}
          </span>
        )}
      </p>
      {details && (
        <p className="flex items-start gap-1 text-sm font-medium text-neutral-700">
          <NotebookPen className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span className="line-clamp-2">{details}</span>
        </p>
      )}
    </div>
  );
}

/** Detalle del destino actual, al subir el panel. */
export function DestinationCard({
  stop,
  number,
  total,
  meters,
}: {
  stop: Stop;
  number: number;
  total: number;
  meters: number | null;
}) {
  const details = stopDetails(stop);
  return (
    <section
      aria-labelledby="nav-destino"
      className="rounded-2xl bg-brand-soft p-4"
    >
      <h2
        id="nav-destino"
        className="text-sm font-semibold tracking-wide text-brand-dark uppercase"
      >
        Destino actual · parada {number} de {total}
      </h2>
      <p className="mt-1 text-xl leading-snug font-bold text-tinta">
        {stop.label}
      </p>
      {details && <p className="mt-0.5 text-base text-tinta/80">{details}</p>}
      <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-xl bg-white px-3 py-2">
          <dt className="text-neutral-600">Bultos</dt>
          <dd className="text-lg font-bold tabular-nums">
            {stop.packages ?? 1}
          </dd>
        </div>
        <div className="rounded-xl bg-white px-3 py-2">
          <dt className="text-neutral-600">Distancia</dt>
          <dd className="text-lg font-bold tabular-nums">
            {meters !== null ? formatDistance(meters) : "—"}
          </dd>
        </div>
      </dl>
    </section>
  );
}

/** Orden de las paradas de la ruta, con su estado. Tocar una la enseña en el mapa. */
export function StopList({
  stops,
  currentIds,
  onPick,
}: {
  stops: Stop[];
  currentIds: Set<string>;
  onPick(id: string): void;
}) {
  if (stops.length === 0) return null;
  const hechas = stops.filter((s) => s.done).length;
  return (
    <section aria-labelledby="nav-paradas" className="mt-5">
      <div className="flex items-baseline justify-between">
        <h2 id="nav-paradas" className="text-lg font-bold">
          Paradas de la ruta
        </h2>
        <p className="text-sm text-neutral-600 tabular-nums">
          {hechas} de {stops.length} hechas
        </p>
      </div>
      <ol className="mt-2">
        {stops.map((s, i) => {
          const current = currentIds.has(s.id);
          const failed = s.outcome === "failed";
          const estado = current
            ? "Ahora"
            : s.done
              ? failed
                ? `No entregada${s.failReason ? ` · ${s.failReason}` : ""}`
                : "Entregada"
              : "Pendiente";
          return (
            <li key={s.id} className="relative">
              {/* Línea que une las paradas, como un recorrido. */}
              {i < stops.length - 1 && (
                <span
                  aria-hidden
                  className="absolute top-12 bottom-0 left-[1.15rem] w-0.5 bg-neutral-200"
                />
              )}
              <button
                onClick={() => onPick(s.id)}
                className="relative flex min-h-16 w-full items-center gap-3 rounded-xl py-2 text-left active:bg-neutral-50"
              >
                <span
                  aria-hidden
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                    current
                      ? "bg-brand text-white ring-4 ring-brand-soft"
                      : s.done
                        ? failed
                          ? "bg-red-100 text-red-800"
                          : "bg-emerald-100 text-emerald-800"
                        : "bg-neutral-100 text-neutral-700"
                  }`}
                >
                  {s.done && !current ? (
                    failed ? (
                      <X className="h-4 w-4" strokeWidth={3} />
                    ) : (
                      <Check className="h-4 w-4" strokeWidth={3} />
                    )
                  ) : (
                    i + 1
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={`block truncate text-base font-semibold ${s.done && !current ? "text-neutral-500" : ""}`}
                  >
                    {s.label}
                  </span>
                  <span
                    className={`block truncate text-sm ${current ? "font-semibold text-brand" : failed ? "text-red-800" : "text-neutral-600"}`}
                  >
                    {[s.notes?.trim(), estado].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Botón para avisar de un problema con la parada o el trayecto. */
export function IncidentButton({ onClick }: { onClick(): void }) {
  return (
    <button
      onClick={onClick}
      className="mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-red-200 bg-white text-base font-semibold text-red-800 active:bg-red-50"
    >
      <TriangleAlert className="h-5 w-5" aria-hidden /> Reportar una incidencia
    </button>
  );
}
