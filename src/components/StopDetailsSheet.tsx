"use client";

import { Check, Mic, X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { useRoute } from "@/lib/store";
import { COMPANIES, STOP_COLORS, detectDetails } from "@/lib/stopInfo";
import type { Stop } from "@/lib/types";
import { useDictation } from "@/lib/useDictation";

type Props = {
  stopId: string;
  /** true al abrirse justo después de añadir la parada. */
  justAdded?: boolean;
  onClose(): void;
};

const MAX_PACKAGES = 99;

/**
 * Ficha de la parada, toda opcional: color del paquete, empresa, notas (escritas o dictadas),
 * entrega o recogida y número de paquetes. Cada cambio se guarda al momento.
 */
export default function StopDetailsSheet({ stopId, justAdded, onClose }: Props) {
  const stop = useRoute((s) => s.stops.find((x) => x.id === stopId));
  const updateStop = useRoute((s) => s.updateStop);
  const titleId = useId();
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  // Lo que ya había escrito antes de dictar: lo dictado se añade detrás.
  const before = useRef("");
  const dictation = useDictation((text, final) => {
    const current = useRoute.getState().stops.find((x) => x.id === stopId);
    if (!current) return;
    const notes = before.current ? `${before.current} ${text}` : text;
    const patch: Partial<Stop> = { notes };
    if (final) {
      // "caja azul de Seur": se marcan el color y la empresa si aún no estaban puestos.
      const found = detectDetails(text);
      if (found.color && !current.color) patch.color = found.color;
      if (found.company && !current.company) patch.company = found.company;
    }
    updateStop(stopId, patch);
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // La parada se borró (o se marcó hecha desde otro sitio): no hay nada que editar.
  useEffect(() => {
    if (!stop) closeRef.current();
  }, [stop]);
  if (!stop) return null;

  const set = (patch: Partial<Stop>) => updateStop(stop.id, patch);
  const packages = stop.packages ?? 1;

  function toggleDictation() {
    if (dictation.listening) return dictation.stop();
    before.current = (stop?.notes ?? "").trim();
    dictation.start();
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white px-4 pb-[max(env(safe-area-inset-bottom),1rem)] pt-3 shadow-xl"
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-neutral-300" aria-hidden />
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            {justAdded && (
              <p className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-emerald-700">
                <Check className="h-3.5 w-3.5" aria-hidden /> Parada añadida
              </p>
            )}
            <h2 id={titleId} className="truncate text-lg font-semibold">
              {stop.label}
            </h2>
            <p className="text-xs text-neutral-500">Todo es opcional. Se guarda solo.</p>
          </div>
          <button onClick={onClose} aria-label="Cerrar" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-neutral-600">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <section className="mt-4">
          <h3 className="text-xs font-medium text-neutral-500">Color del paquete</h3>
          <div role="radiogroup" aria-label="Color del paquete" className="mt-2 flex justify-between gap-1">
            {STOP_COLORS.map((c) => {
              const on = stop.color === c.id;
              return (
                <button
                  key={c.id}
                  role="radio"
                  aria-checked={on}
                  aria-label={c.name}
                  title={c.name}
                  onClick={() => set({ color: on ? undefined : c.id })}
                  style={{ backgroundColor: c.hex }}
                  className={`h-9 w-9 rounded-full ring-offset-2 ${on ? "ring-2 ring-neutral-900" : ""}`}
                >
                  {on && <Check className="mx-auto h-4 w-4 text-white" strokeWidth={3} aria-hidden />}
                </button>
              );
            })}
          </div>
        </section>

        <section className="mt-4">
          <label className="text-xs font-medium text-neutral-500" htmlFor={`${titleId}-company`}>
            Empresa
          </label>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {COMPANIES.map((c) => {
              const on = stop.company === c;
              return (
                <button
                  key={c}
                  aria-pressed={on}
                  onClick={() => set({ company: on ? undefined : c })}
                  className={`rounded-full px-3 py-1.5 text-sm font-medium ${on ? "bg-brand text-white" : "bg-neutral-100 text-neutral-700"}`}
                >
                  {c}
                </button>
              );
            })}
          </div>
          <input
            id={`${titleId}-company`}
            value={stop.company ?? ""}
            onChange={(e) => set({ company: e.target.value || undefined })}
            placeholder="Otra empresa"
            className="mt-2 w-full rounded-lg border border-neutral-300 px-3 py-2 text-base"
          />
        </section>

        <section className="mt-4">
          <label className="text-xs font-medium text-neutral-500" htmlFor={`${titleId}-notes`}>
            Notas
          </label>
          <div className="mt-2 flex gap-2">
            <textarea
              id={`${titleId}-notes`}
              value={stop.notes ?? ""}
              onChange={(e) => set({ notes: e.target.value })}
              rows={2}
              placeholder={dictation.listening ? "Escuchando…" : "Caja grande, 2º izquierda, dejar en conserjería…"}
              className="min-w-0 flex-1 resize-none rounded-lg border border-neutral-300 px-3 py-2 text-base"
            />
            {dictation.supported && (
              <button
                onClick={toggleDictation}
                aria-label={dictation.listening ? "Dejar de escuchar" : "Dictar nota"}
                aria-pressed={dictation.listening}
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border text-lg ${
                  dictation.listening ? "animate-pulse border-red-500 bg-red-50 text-red-600" : "border-neutral-300 bg-white text-neutral-700"
                }`}
              >
                <Mic className="h-5 w-5" aria-hidden />
              </button>
            )}
          </div>
          {dictation.error ? (
            <p className="mt-1 text-xs text-red-700" role="alert">
              {dictation.error}
            </p>
          ) : (
            dictation.supported && <p className="mt-1 text-xs text-neutral-500">Di p. ej. «caja azul de Seur, segundo B»: el color y la empresa se marcan solos.</p>
          )}
        </section>

        <section className="mt-4 grid grid-cols-2 gap-3">
          <div>
            <h3 className="text-xs font-medium text-neutral-500">Tipo</h3>
            <div className="mt-2 grid grid-cols-2 overflow-hidden rounded-lg border border-neutral-300 text-sm font-medium">
              <button
                aria-pressed={stop.kind !== "pickup"}
                onClick={() => set({ kind: undefined })}
                className={`py-2 ${stop.kind !== "pickup" ? "bg-brand text-white" : "bg-white text-neutral-700"}`}
              >
                Entrega
              </button>
              <button
                aria-pressed={stop.kind === "pickup"}
                onClick={() => set({ kind: "pickup" })}
                className={`py-2 ${stop.kind === "pickup" ? "bg-brand text-white" : "bg-white text-neutral-700"}`}
              >
                Recogida
              </button>
            </div>
          </div>
          <div>
            <h3 className="text-xs font-medium text-neutral-500">Paquetes</h3>
            <div className="mt-2 flex items-center justify-between rounded-lg border border-neutral-300">
              <button
                onClick={() => set({ packages: Math.max(1, packages - 1) })}
                disabled={packages <= 1}
                aria-label="Un paquete menos"
                className="h-10 w-10 text-xl font-semibold text-neutral-700 disabled:text-neutral-300"
              >
                −
              </button>
              <span className="text-base font-semibold" aria-live="polite">
                {packages}
              </span>
              <button
                onClick={() => set({ packages: Math.min(MAX_PACKAGES, packages + 1) })}
                aria-label="Un paquete más"
                className="h-10 w-10 text-xl font-semibold text-neutral-700"
              >
                +
              </button>
            </div>
          </div>
        </section>

        <button onClick={onClose} className="mt-5 w-full rounded-xl bg-brand py-3.5 text-base font-bold text-white">
          Listo
        </button>
      </div>
    </div>
  );
}
