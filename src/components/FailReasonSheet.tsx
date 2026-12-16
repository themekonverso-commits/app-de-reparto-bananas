"use client";

import { Mic, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useDictation } from "@/lib/useDictation";

/** Motivos habituales, para apuntarlos con un toque. */
const REASONS = ["Ausente", "No contesta", "Dirección incorrecta", "Sin acceso al portal", "Rechaza el pedido", "No tiene para pagar"];

type Props = {
  /** Dirección (o calle con varias entregas) que se va a marcar como no entregada. */
  title: string;
  onConfirm(reason: string): void;
  onCancel(): void;
};

/**
 * Al tocar «No entregado»: una nota opcional con el motivo (un toque en los habituales,
 * escrita o dictada). Se guarda con la parada y se ve luego en la lista de hechas.
 */
export default function FailReasonSheet({ title, onConfirm, onCancel }: Props) {
  const [text, setText] = useState("");
  const titleId = useId();
  const cancelRef = useRef(onCancel);
  useEffect(() => {
    cancelRef.current = onCancel;
  });

  // Lo que ya había escrito antes de dictar: lo dictado se añade detrás.
  const before = useRef("");
  const dictation = useDictation((heard) => setText(before.current ? `${before.current} ${heard}` : heard));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && cancelRef.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function toggleReason(reason: string) {
    setText((t) => {
      const parts = t.split(/\s*·\s*/).filter(Boolean);
      return (parts.includes(reason) ? parts.filter((p) => p !== reason) : [...parts, reason]).join(" · ");
    });
  }

  function toggleDictation() {
    if (dictation.listening) return dictation.stop();
    before.current = text.trim();
    dictation.start();
  }

  const chosen = new Set(text.split(/\s*·\s*/));

  return (
    <div className="absolute inset-0 z-40 flex items-end justify-center bg-black/45" onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-2xl bg-white px-4 pb-[max(env(safe-area-inset-bottom),1rem)] pt-3 shadow-xl"
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-neutral-300" aria-hidden />
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-lg font-semibold">
              ¿Por qué no se entregó?
            </h2>
            <p className="truncate text-sm text-neutral-600">{title}</p>
          </div>
          <button onClick={onCancel} aria-label="Cancelar" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-neutral-600">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {REASONS.map((r) => {
            const on = chosen.has(r);
            return (
              <button
                key={r}
                aria-pressed={on}
                onClick={() => toggleReason(r)}
                className={`min-h-12 rounded-full px-4 py-2 text-base font-medium ${on ? "bg-red-700 text-white" : "bg-neutral-100 text-neutral-700"}`}
              >
                {r}
              </button>
            );
          })}
        </div>

        <label className="mt-3 block text-xs font-medium text-neutral-500" htmlFor={`${titleId}-note`}>
          Nota (opcional)
        </label>
        <div className="mt-1 flex gap-2">
          <textarea
            id={`${titleId}-note`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={2}
            placeholder={dictation.listening ? "Escuchando…" : "No había nadie, el vecino dice que vuelve a las 5…"}
            className="min-w-0 flex-1 resize-none rounded-lg border border-neutral-300 px-3 py-2 text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
          />
          {dictation.supported && (
            <button
              onClick={toggleDictation}
              aria-label={dictation.listening ? "Dejar de escuchar" : "Dictar la nota"}
              aria-pressed={dictation.listening}
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border ${
                dictation.listening ? "animate-pulse border-red-500 bg-red-50 text-red-600" : "border-neutral-300 bg-white text-neutral-700"
              }`}
            >
              <Mic className="h-5 w-5" aria-hidden />
            </button>
          )}
        </div>
        {dictation.error && (
          <p className="mt-1 text-xs text-red-700" role="alert">
            {dictation.error}
          </p>
        )}

        <div className="mt-4 grid grid-cols-[1fr_auto] gap-2">
          <button onClick={() => onConfirm(text.trim())} className="flex items-center justify-center gap-1.5 rounded-xl bg-red-700 py-3.5 text-base font-bold text-white">
            <X className="h-5 w-5 shrink-0" strokeWidth={3} aria-hidden /> Marcar no entregado
          </button>
          <button onClick={onCancel} className="rounded-xl bg-neutral-100 px-4 py-3.5 font-semibold text-neutral-700">
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}
