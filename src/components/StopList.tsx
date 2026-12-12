"use client";

import { Check, CircleCheck, CopyPlus, CornerUpLeft, House, MapPinPlus, NotebookPen, Package, Plus, Trash2, X } from "lucide-react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useState } from "react";
import { windowStatus, type Eta } from "@/lib/eta";
import { formatTime, pendingStops } from "@/lib/route";
import { groupStops } from "@/lib/nav/group";
import { useRoute } from "@/lib/store";
import { addStopsToCurrent } from "@/lib/routeActions";
import { useRoutes } from "@/lib/routes";
import { colorOf, stopDetails } from "@/lib/stopInfo";
import PastStopsPicker from "./PastStopsPicker";
import type { Stop, StopPosition } from "@/lib/types";

const POSITION_LABEL: Record<StopPosition, string> = { auto: "Auto", first: "Primera", last: "Última" };
const NEXT_POSITION: Record<StopPosition, StopPosition> = { auto: "first", first: "last", last: "auto" };

export default function StopList({
  etas,
  onDetails,
  onNewRoute,
}: {
  etas: Eta[] | null;
  onDetails(id: string): void;
  /** Crear una ruta nueva; copyFrom = proponer las paradas de esta. */
  onNewRoute(copyFrom?: string): void;
}) {
  const stops = useRoute((s) => s.stops);
  const moveStop = useRoute((s) => s.moveStop);
  const pending = pendingStops(stops);
  const done = stops.filter((s) => s.done);
  // Entregas seguidas en la misma calle: se hacen en una sola parada.
  const sameStreet = new Map<string, number>();
  for (const g of groupStops(pending)) if (g.stops.length > 1) for (const s of g.stops) sameStreet.set(s.id, g.stops.length);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const to = stops.findIndex((s) => s.id === over.id);
    if (to !== -1) moveStop(String(active.id), to);
  }

  if (stops.length === 0) return <EmptyRoute />;

  return (
    <div className="flex flex-col gap-2">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={pending.map((s) => s.id)} strategy={verticalListSortingStrategy}>
          <ol className="flex flex-col gap-2">
            {pending.map((stop, i) => (
              <StopItem key={stop.id} stop={stop} number={i + 1} eta={etas?.[i]} sameStreet={sameStreet.get(stop.id)} onDetails={onDetails} />
            ))}
          </ol>
        </SortableContext>
      </DndContext>

      {done.length > 0 && (
        <details className="mt-2 rounded-xl bg-white/60 px-3 py-2 text-sm">
          <summary className="cursor-pointer font-medium text-neutral-600">Hechas ({done.length})</summary>
          <ul className="mt-2 flex flex-col gap-1">
            {done.map((s) => (
              <DoneItem key={s.id} stop={s} />
            ))}
          </ul>
        </details>
      )}

      <RouteEnd stops={stops} onNewRoute={onNewRoute} />
    </div>
  );
}

/** Ruta vacía: como en la referencia, invitar a añadir paradas o copiarlas de una ruta anterior. */
function EmptyRoute() {
  const currentId = useRoutes((s) => s.currentId);
  const [copying, setCopying] = useState(false);
  const [picked, setPicked] = useState<Stop[]>([]);
  return (
    <div className="flex flex-col items-center gap-3 py-8 text-center">
      <MapPinPlus className="h-8 w-8 text-neutral-400" aria-hidden />
      <p className="text-sm text-neutral-500">Agrega las primeras paradas para empezar a crear la ruta</p>
      {copying ? (
        <div className="w-full text-left">
          <PastStopsPicker excludeId={currentId} onChange={setPicked} />
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button onClick={() => setCopying(false)} className="rounded-xl bg-neutral-100 py-3 font-medium text-neutral-700">
              Cancelar
            </button>
            <button onClick={() => addStopsToCurrent(picked)} disabled={!picked.length} className="rounded-xl bg-brand py-3 font-semibold text-white disabled:opacity-50">
              Añadir {picked.length || ""}
            </button>
          </div>
        </div>
      ) : (
        <button onClick={() => setCopying(true)} className="flex items-center gap-2 rounded-xl px-4 py-2 font-medium text-brand-dark hover:bg-brand-soft/50">
          <CopyPlus className="h-5 w-5" aria-hidden /> Copiar paradas de una ruta anterior
        </button>
      )}
    </div>
  );
}

/** Final de la lista: «Marcar la ruta como completada» y, ya completada, «¡Ruta finalizada!». */
function RouteEnd({ stops, onNewRoute }: { stops: Stop[]; onNewRoute(copyFrom?: string): void }) {
  const route = useRoutes((s) => s.routes.find((r) => r.id === s.currentId));
  const setCompleted = useRoutes((s) => s.setCompleted);
  if (!route) return null;
  if (!route.completedAt)
    return (
      <button
        onClick={() => setCompleted(route.id, true)}
        className="mt-3 flex items-center justify-center gap-2 rounded-xl border border-brand/30 bg-white py-3 font-semibold text-brand-dark"
      >
        <Check className="h-5 w-5" aria-hidden /> Marcar la ruta como completada
      </button>
    );
  const delivered = stops.filter((s) => s.done && s.outcome !== "failed").length;
  const failed = stops.filter((s) => s.outcome === "failed").length;
  const pending = stops.filter((s) => !s.done).length;
  return (
    <div className="mt-3 flex flex-col gap-2">
      <div className="rounded-xl bg-white p-4 text-center shadow-sm">
        <CircleCheck className="mx-auto h-8 w-8 text-emerald-600" aria-hidden />
        <p className="mt-1 text-lg font-bold">¡Ruta finalizada!</p>
        <p className="text-sm text-neutral-600">
          {stops.length} {stops.length === 1 ? "parada" : "paradas"} · {delivered} entregadas
          {failed ? ` · ${failed} sin entregar` : ""}
          {pending ? ` · ${pending} sin hacer` : ""}
        </p>
        <button onClick={() => setCompleted(route.id, false)} className="mt-1 text-xs text-neutral-500 underline">
          Reabrir la ruta
        </button>
      </div>
      <button onClick={() => onNewRoute(route.id)} className="flex items-center justify-center gap-2 rounded-xl border border-brand/30 bg-white py-3 font-semibold text-brand-dark">
        <CopyPlus className="h-5 w-5" aria-hidden /> Copiar paradas en una nueva ruta
      </button>
      <button onClick={() => onNewRoute()} className="flex items-center justify-center gap-2 rounded-xl bg-brand py-3 font-semibold text-white">
        <Plus className="h-5 w-5" aria-hidden /> Crear nueva ruta
      </button>
    </div>
  );
}

function StopItem({
  stop,
  number,
  eta,
  sameStreet,
  onDetails,
}: {
  stop: Stop;
  number: number;
  eta?: Eta;
  sameStreet?: number;
  onDetails(id: string): void;
}) {
  const updateStop = useRoute((s) => s.updateStop);
  const removeStop = useRoute((s) => s.removeStop);
  const [open, setOpen] = useState(false);
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: stop.id });
  const late = eta && windowStatus(eta.arrival, stop.timeWindow) === "late";
  const color = colorOf(stop.color);
  const details = stopDetails(stop);

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`rounded-xl bg-white shadow-sm ${isDragging ? "relative z-10 ring-2 ring-brand" : ""}`}
    >
      <div className="flex items-center gap-2 p-2.5">
        <button
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Mover ${stop.label}`}
          className="flex h-10 w-6 shrink-0 cursor-grab touch-none items-center justify-center text-neutral-400 active:cursor-grabbing"
        >
          ⋮⋮
        </button>
        <span
          style={color ? { backgroundColor: color.hex } : undefined}
          title={color ? `Paquete ${color.name.toLowerCase()}` : undefined}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-white"
        >
          {number}
        </span>
        <button onClick={() => setOpen((o) => !o)} className="min-w-0 flex-1 text-left" aria-expanded={open}>
          <p className="truncate font-medium">
            {stop.label}
            {(stop.packages ?? 1) > 1 && <span className="ml-1.5 inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 align-middle text-xs font-semibold text-amber-900"><Package className="h-3 w-3" aria-hidden />×{stop.packages}</span>}
          </p>
          {sameStreet && (
            <p className="flex items-center gap-1 text-xs font-medium text-brand-dark">
              <House className="h-3.5 w-3.5 shrink-0" aria-hidden /> {sameStreet} entregas en esta calle: una sola parada
            </p>
          )}
          <p className="text-xs text-neutral-500">
            {eta ? `Llegada ${formatTime(eta.arrival)}` : "Optimiza para ver la hora"}
            {stop.timeWindow && (
              <span className={late ? "font-semibold text-red-600" : ""}>
                {" "}
                · {stop.timeWindow.start}–{stop.timeWindow.end}
                {late ? " (tarde)" : ""}
              </span>
            )}
          </p>
          {details && (
            <p className="flex items-center gap-1 text-xs font-medium text-neutral-700">
              {stop.kind === "pickup" ? <CornerUpLeft className="h-3.5 w-3.5 shrink-0" aria-hidden /> : <NotebookPen className="h-3.5 w-3.5 shrink-0" aria-hidden />}
              <span className="truncate">{details}</span>
            </p>
          )}
        </button>
        <button
          onClick={() => updateStop(stop.id, { position: NEXT_POSITION[stop.position] })}
          title="Forzar posición al optimizar"
          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
            stop.position === "auto" ? "bg-neutral-100 text-neutral-600" : "bg-brand-soft text-brand-dark"
          }`}
        >
          {POSITION_LABEL[stop.position]}
        </button>
      </div>

      {open && (
        <div className="grid grid-cols-2 gap-2 border-t border-neutral-100 p-3 text-sm">
          <button onClick={() => onDetails(stop.id)} className="col-span-2 flex items-center gap-2 rounded-lg bg-neutral-100 px-3 py-2 text-left font-medium text-neutral-800">
            <NotebookPen className="h-4 w-4" aria-hidden /> Color, empresa, notas y paquetes
          </button>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-neutral-500">Minutos en parada</span>
            <input
              type="number"
              min={0}
              max={120}
              value={stop.serviceMinutes}
              onChange={(e) => updateStop(stop.id, { serviceMinutes: clampInt(e.target.value, 0, 120) })}
              className="rounded-md border border-neutral-300 px-2 py-1.5"
            />
          </label>
          <TimeWindowEditor stop={stop} />
          <div className="col-span-2 flex justify-between pt-1">
            <button onClick={() => updateStop(stop.id, { done: true })} className="flex items-center gap-1.5 rounded-lg bg-brand-soft px-3 py-1.5 font-medium text-brand-dark">
              <Check className="h-4 w-4" aria-hidden /> Marcar hecha
            </button>
            <button onClick={() => removeStop(stop.id)} className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium text-red-700 hover:bg-red-50">
              <Trash2 className="h-4 w-4" aria-hidden /> Eliminar
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

function TimeWindowEditor({ stop }: { stop: Stop }) {
  const updateStop = useRoute((s) => s.updateStop);
  const [start, setStart] = useState(stop.timeWindow?.start ?? "");
  const [end, setEnd] = useState(stop.timeWindow?.end ?? "");

  function commit(s: string, e: string) {
    setStart(s);
    setEnd(e);
    if (!s && !e) updateStop(stop.id, { timeWindow: undefined });
    else if (s && e && s < e) updateStop(stop.id, { timeWindow: { start: s, end: e } });
  }

  const invalid = Boolean(start && end && start >= end);
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs text-neutral-500">Horario (opcional)</span>
      <div className="flex items-center gap-1">
        <input type="time" value={start} onChange={(e) => commit(e.target.value, end)} className="w-full rounded-md border border-neutral-300 px-1 py-1.5" />
        <input type="time" value={end} onChange={(e) => commit(start, e.target.value)} className="w-full rounded-md border border-neutral-300 px-1 py-1.5" />
      </div>
      {invalid && <span className="text-xs text-red-600">El fin debe ser posterior al inicio.</span>}
    </label>
  );
}

function DoneItem({ stop }: { stop: Stop }) {
  const updateStop = useRoute((s) => s.updateStop);
  return (
    <li className="flex items-center justify-between gap-2 text-neutral-500">
      <span className="truncate">
        {stop.outcome === "failed" ? <X className="mr-1 inline h-3.5 w-3.5 align-[-2px] text-red-700" aria-hidden /> : <Check className="mr-1 inline h-3.5 w-3.5 align-[-2px] text-emerald-700" aria-hidden />}
        <span className="line-through">{stop.label}</span>
        {stop.outcome === "failed" && <span className="ml-1 text-xs text-red-700">no entregado{stop.failReason ? `: ${stop.failReason}` : ""}</span>}
      </span>
      <button onClick={() => updateStop(stop.id, { done: false, outcome: undefined, failReason: undefined })} className="shrink-0 text-xs text-brand-dark underline">
        Deshacer
      </button>
    </li>
  );
}

function clampInt(value: string, min: number, max: number): number {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
}
