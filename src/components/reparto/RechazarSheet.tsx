"use client";

import { X } from "lucide-react";
import { useEffect, useId, useState } from "react";

const MOTIVOS = ["Estoy lejos", "Voy cargado", "Avería en la moto", "Termino mi turno", "No conozco la zona"];

type Props = { pedido: string; ocupado: boolean; onConfirm(motivo: string): void; onCancel(): void };

/** «No puedo llevarlo»: motivos de un toque y un campo libre. El pedido vuelve a banana's para reasignarlo. */
export default function RechazarSheet({ pedido, ocupado, onConfirm, onCancel }: Props) {
  const [elegido, setElegido] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const titulo = useId();
  const motivo = [elegido, texto.trim()].filter(Boolean).join(" · ");

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [onCancel]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50" onClick={onCancel}>
      <div role="dialog" aria-modal="true" aria-labelledby={titulo} onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-t-3xl bg-white px-4 pt-3 pb-[max(env(safe-area-inset-bottom),1rem)] shadow-xl">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-neutral-300" aria-hidden />
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 id={titulo} className="font-titulo text-xl font-extrabold text-brand-dark">
              ¿Por qué no puedes llevarlo?
            </h2>
            <p className="text-sm text-neutral-600">Pedido {pedido}. Se lo decimos a banana&apos;s para que lo reasigne.</p>
          </div>
          <button onClick={onCancel} aria-label="Cerrar" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-neutral-100">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Motivos">
          {MOTIVOS.map((m) => (
            <button key={m} aria-pressed={elegido === m} onClick={() => setElegido(elegido === m ? null : m)} className={`min-h-11 rounded-full px-4 text-base font-medium ${elegido === m ? "bg-brand text-white" : "bg-brand-soft text-tinta"}`}>
              {m}
            </button>
          ))}
        </div>
        <label className="mt-4 block text-sm font-medium text-neutral-700">
          Otro motivo o un detalle
          <textarea value={texto} onChange={(e) => setTexto(e.target.value.slice(0, 200))} rows={2} className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2 text-base" />
        </label>
        <button disabled={!motivo || ocupado} onClick={() => onConfirm(motivo)} className="mt-4 min-h-14 w-full rounded-2xl bg-red-700 text-lg font-semibold text-white disabled:opacity-40">
          {ocupado ? "Enviando…" : "No puedo llevarlo"}
        </button>
      </div>
    </div>
  );
}
