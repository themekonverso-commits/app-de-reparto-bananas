"use client";

import {
  ChevronRight,
  LogOut,
  PackageX,
  Route,
  SkipForward,
  X,
} from "lucide-react";
import { useEffect, useId, useRef } from "react";

export type Incident = "no-entrega" | "saltar" | "recalcular" | "salir";

const OPCIONES: {
  id: Incident;
  titulo: string;
  texto: string;
  Icono: typeof X;
  peligro?: boolean;
}[] = [
  {
    id: "no-entrega",
    titulo: "No puedo entregar este pedido",
    texto:
      "Ausente, dirección incorrecta, rechaza el pedido… Se apunta en el pedido.",
    Icono: PackageX,
    peligro: true,
  },
  {
    id: "saltar",
    titulo: "Dejar esta parada para el final",
    texto: "Sigues con la siguiente y vuelves a esta después.",
    Icono: SkipForward,
  },
  {
    id: "recalcular",
    titulo: "La ruta va mal: recalcular",
    texto:
      "Si te has desviado o la ruta no te convence, se pide otra desde donde estás.",
    Icono: Route,
  },
  {
    id: "salir",
    titulo: "Salir de la navegación",
    texto: "Vuelves a la lista de la ruta. Los pedidos siguen asignados a ti.",
    Icono: LogOut,
  },
];

/** Hoja para reportar una incidencia: cada opción lleva a lo que ya hace la app. */
export default function IncidentSheet({
  onPick,
  onCancel,
  canFail,
}: {
  onPick(i: Incident): void;
  onCancel(): void;
  canFail: boolean;
}) {
  const titleId = useId();
  const cancelRef = useRef(onCancel);
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    cancelRef.current = onCancel;
  });
  useEffect(() => {
    first.current?.focus();
    const onKey = (e: KeyboardEvent) =>
      e.key === "Escape" && cancelRef.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const opciones = OPCIONES.filter(
    (o) => canFail || (o.id !== "no-entrega" && o.id !== "saltar"),
  );
  return (
    <div
      className="absolute inset-0 z-40 flex items-end justify-center bg-black/45"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-3xl bg-white px-4 pt-3 pb-[max(env(safe-area-inset-bottom),1rem)] shadow-xl"
      >
        <div
          className="mx-auto mb-3 h-1.5 w-11 rounded-full bg-neutral-300"
          aria-hidden
        />
        <div className="flex items-center gap-3">
          <h2 id={titleId} className="min-w-0 flex-1 text-xl font-bold">
            ¿Qué ha pasado?
          </h2>
          <button
            onClick={onCancel}
            aria-label="Cancelar"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-neutral-600"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <ul className="mt-3 flex flex-col gap-2">
          {opciones.map(({ id, titulo, texto, Icono, peligro }, i) => (
            <li key={id}>
              <button
                ref={i === 0 ? first : undefined}
                onClick={() => onPick(id)}
                className="flex min-h-16 w-full items-center gap-3 rounded-2xl bg-neutral-50 px-3 py-3 text-left active:bg-neutral-100"
              >
                <span
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${peligro ? "bg-red-100 text-red-800" : "bg-white text-neutral-800 ring-1 ring-black/5"}`}
                >
                  <Icono className="h-5 w-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={`block text-base font-semibold ${peligro ? "text-red-800" : ""}`}
                  >
                    {titulo}
                  </span>
                  <span className="block text-sm text-neutral-600">
                    {texto}
                  </span>
                </span>
                <ChevronRight
                  className="h-5 w-5 shrink-0 text-neutral-400"
                  aria-hidden
                />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
