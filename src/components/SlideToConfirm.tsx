"use client";

import { ChevronsRight, LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Props = {
  /** «Desliza para aceptar», «Desliza para iniciar ruta», «Desliza para entregar»… */
  label: string;
  onConfirm(): void | Promise<void>;
  disabled?: boolean;
  /** Mientras la acción está en marcha: el tirador se queda al final y gira. */
  busy?: boolean;
  tone?: "verde" | "sol";
};

const UMBRAL = 0.85;
const TIRADOR = 56; // px

/**
 * Deslizador de confirmación: hay que arrastrar el tirador hasta el 85 % del recorrido. Un toque no hace
 * nada y, si se suelta antes, vuelve al principio. Con teclado: flechas para mover y Fin o Intro al final
 * para confirmar. Para lectores de pantalla hay un botón equivalente que pide dos pulsaciones.
 */
export default function SlideToConfirm({ label, onConfirm, disabled = false, busy = false, tone = "verde" }: Props) {
  const pista = useRef<HTMLDivElement>(null);
  const arrastre = useRef<{ x0: number; p0: number; id: number } | null>(null);
  const [p, setP] = useState(0); // 0..1
  const [moviendo, setMoviendo] = useState(false);
  const [armado, setArmado] = useState(false); // botón accesible: primera pulsación
  const bloqueado = disabled || busy;

  // Al terminar la acción (o si falla), el tirador vuelve al principio.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sigue a la prop `busy`
    if (!busy) setP(0);
  }, [busy]);

  useEffect(() => {
    if (!armado) return;
    const t = setTimeout(() => setArmado(false), 4000);
    return () => clearTimeout(t);
  }, [armado]);

  const recorrido = () => Math.max(1, (pista.current?.clientWidth ?? 0) - TIRADOR - 8);

  function confirmar() {
    setP(1);
    try {
      navigator.vibrate?.(60);
    } catch {
      // sin vibración
    }
    void onConfirm();
  }

  function soltar() {
    if (!arrastre.current) return;
    arrastre.current = null;
    setMoviendo(false);
    if (p >= UMBRAL) confirmar();
    else setP(0);
  }

  const color = tone === "sol" ? "bg-sol text-tinta" : "bg-brand text-white";
  const fondo = tone === "sol" ? "bg-sol/25" : "bg-brand-soft";

  return (
    <div className="relative select-none">
      <div ref={pista} className={`relative h-16 overflow-hidden rounded-full ${fondo} ${bloqueado && !busy ? "opacity-50" : ""}`}>
        <div aria-hidden className={`absolute inset-y-0 left-0 rounded-full ${tone === "sol" ? "bg-sol/60" : "bg-brand/25"}`} style={{ width: `calc(${TIRADOR + 8}px + ${p} * (100% - ${TIRADOR + 8}px))`, transition: moviendo ? "none" : "width 200ms ease-out" }} />
        <span aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center pl-12 text-base font-semibold text-tinta" style={{ opacity: Math.max(0, 1 - p * 1.6) }}>
          {busy ? "Un momento…" : label}
        </span>
        <div
          role="slider"
          tabIndex={bloqueado ? -1 : 0}
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(p * 100)}
          aria-valuetext={p >= UMBRAL ? "Suelta para confirmar" : `${Math.round(p * 100)} por ciento`}
          aria-disabled={bloqueado}
          onPointerDown={(e) => {
            if (bloqueado) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            arrastre.current = { x0: e.clientX, p0: p, id: e.pointerId };
            setMoviendo(true);
          }}
          onPointerMove={(e) => {
            const a = arrastre.current;
            if (!a || a.id !== e.pointerId) return;
            setP(Math.min(1, Math.max(0, a.p0 + (e.clientX - a.x0) / recorrido())));
          }}
          onPointerUp={soltar}
          onPointerCancel={() => {
            arrastre.current = null;
            setMoviendo(false);
            setP(0);
          }}
          onKeyDown={(e) => {
            if (bloqueado) return;
            if (e.key === "ArrowRight" || e.key === "ArrowUp") setP((v) => Math.min(1, v + 0.25));
            else if (e.key === "ArrowLeft" || e.key === "ArrowDown") setP((v) => Math.max(0, v - 0.25));
            else if (e.key === "Home" || e.key === "Escape") setP(0);
            else if (e.key === "End" || ((e.key === "Enter" || e.key === " ") && p >= 1)) confirmar();
            else return;
            e.preventDefault();
          }}
          className={`absolute top-1 flex h-14 w-14 touch-none items-center justify-center rounded-full shadow-md outline-none focus-visible:ring-4 focus-visible:ring-sol ${color} ${bloqueado ? "" : "cursor-grab active:cursor-grabbing"}`}
          style={{ left: `calc(4px + ${p} * (100% - ${TIRADOR + 8}px))`, transition: moviendo ? "none" : "left 200ms ease-out" }}
        >
          {busy ? <LoaderCircle className="h-7 w-7 animate-spin" aria-hidden /> : <ChevronsRight className="h-7 w-7" aria-hidden />}
        </div>
      </div>
      {/* Lectores de pantalla: mismo efecto con dos pulsaciones. */}
      <button
        type="button"
        disabled={bloqueado}
        className="sr-only"
        onClick={() => (armado ? (setArmado(false), confirmar()) : setArmado(true))}
      >
        {armado ? "Pulsa otra vez para confirmar" : label.replace(/^Desliza para /, "").replace(/^./, (c) => c.toUpperCase())}
      </button>
    </div>
  );
}
