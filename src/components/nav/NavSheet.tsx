"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  /** Abierto (expandido) o recogido. */
  open: boolean;
  onOpenChange(open: boolean): void;
  /** Parte de arriba que se puede arrastrar (sin botones dentro: tocarla abre o cierra). */
  header?: React.ReactNode;
  /** Lo que se ve con el panel recogido, debajo de la cabecera (botón principal…). */
  peek: React.ReactNode;
  /** Lo que aparece al subir el panel. Sin contenido, el panel no se puede abrir. */
  children?: React.ReactNode;
  /** Alto de la parte visible con el panel recogido: lo que flota sobre el mapa va justo encima. */
  onPeekHeight?(px: number): void;
  /** Hueco que se deja arriba al abrirlo (lo que flota sobre el mapa). */
  topGap?: string;
  /** Nombre del panel para los lectores de pantalla. */
  label?: string;
  /** Texto del asa para el teclado. */
  handleLabels?: [abrir: string, cerrar: string];
};

/** Curva y duración de iOS para hojas: sale rápido y frena suave. */
const EASE = "cubic-bezier(0.32, 0.72, 0, 1)";

/**
 * Panel inferior deslizable con dos posiciones. Recogido enseña la cabecera y `peek`; al subirlo
 * aparece `children`. Se mueve arrastrando la cabecera (decide por la posición y la velocidad al
 * soltar), tocándola, o con el asa por teclado. Escape lo recoge.
 *
 * Todo el panel se dibuja siempre y lo que no cabe queda por debajo de la pantalla
 * (translateY = alto del contenido extra), así la animación es solo un transform.
 */
export default function NavSheet({
  open,
  onOpenChange,
  header,
  peek,
  children,
  onPeekHeight,
  topGap = "11.5rem",
  label = "Panel del viaje",
  handleLabels = ["Ver paradas y detalles", "Ocultar paradas y detalles"],
}: Props) {
  const peekRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [bodyH, setBodyH] = useState(0);
  const [peekH, setPeekH] = useState(0);
  const [drag, setDrag] = useState<number | null>(null);
  const gesture = useRef<{
    y: number;
    t: number;
    base: number;
    moved: boolean;
  } | null>(null);
  const expandable = Boolean(children);
  const onPeekRef = useRef(onPeekHeight);
  useEffect(() => {
    onPeekRef.current = onPeekHeight;
  });

  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const obs = new ResizeObserver(() => {
      if (peekRef.current) {
        setPeekH(peekRef.current.offsetHeight);
        onPeekRef.current?.(peekRef.current.offsetHeight);
      }
      setBodyH(bodyRef.current?.offsetHeight ?? 0);
    });
    if (peekRef.current) obs.observe(peekRef.current);
    if (bodyRef.current) obs.observe(bodyRef.current);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) =>
      e.key === "Escape" && onOpenChange(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  // Si el contenido extra desaparece, el panel se recoge.
  useEffect(() => {
    if (!expandable && open) onOpenChange(false);
  }, [expandable, open, onOpenChange]);

  const rest = open ? 0 : bodyH;
  const y = drag ?? rest;

  function down(e: React.PointerEvent) {
    if (!expandable || e.button !== 0) return;
    gesture.current = {
      y: e.clientY,
      t: e.timeStamp,
      base: rest,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: React.PointerEvent) {
    const g = gesture.current;
    if (!g) return;
    const dy = e.clientY - g.y;
    if (!g.moved && Math.abs(dy) < 6) return;
    g.moved = true;
    // Fuera de los límites se resiste un poco, como un muelle.
    const raw = g.base + dy;
    setDrag(raw < 0 ? raw / 4 : raw > bodyH ? bodyH + (raw - bodyH) / 4 : raw);
  }
  function up(e: React.PointerEvent) {
    const g = gesture.current;
    gesture.current = null;
    if (!g) return;
    if (!g.moved) {
      onOpenChange(!open); // un toque abre o cierra
      return;
    }
    const dy = e.clientY - g.y;
    const v = dy / Math.max(1, e.timeStamp - g.t); // px/ms; negativo = hacia arriba
    const pos = g.base + dy;
    setDrag(null);
    onOpenChange(v < -0.35 ? true : v > 0.35 ? false : pos < bodyH / 2);
  }

  const dragging = drag !== null;
  const progress = bodyH > 0 ? 1 - Math.min(1, Math.max(0, y / bodyH)) : 0;

  return (
    <>
      {/* Al subir el panel, el mapa se oscurece un poco; tocarlo recoge el panel. */}
      {expandable && (
        <div
          aria-hidden
          onClick={() => onOpenChange(false)}
          className="absolute inset-0 z-10 bg-black"
          style={{
            opacity: progress * 0.3,
            pointerEvents: open ? "auto" : "none",
            transition: dragging ? "none" : `opacity 400ms ${EASE}`,
          }}
        />
      )}
      <section
        aria-label={label}
        className="absolute inset-x-0 bottom-0 z-20 motion-reduce:transition-none!"
        style={{
          transform: `translate3d(0, ${y}px, 0)`,
          transition: dragging ? "none" : `transform 450ms ${EASE}`,
        }}
      >
        <div className="mx-auto max-w-md rounded-t-3xl bg-white shadow-[0_-8px_30px_rgba(0,0,0,0.18)]">
          <div
            ref={peekRef}
            className="px-4 pb-[max(env(safe-area-inset-bottom),0.75rem)]"
          >
            <div
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={() => ((gesture.current = null), setDrag(null))}
              className={
                expandable
                  ? "cursor-grab touch-none select-none active:cursor-grabbing"
                  : ""
              }
            >
              <button
                type="button"
                // Con el ratón o el dedo lo decide la cabecera entera; el botón queda para el teclado.
                onClick={(e) =>
                  e.detail === 0 && expandable && onOpenChange(!open)
                }
                tabIndex={expandable ? 0 : -1}
                aria-expanded={open}
                aria-label={open ? handleLabels[1] : handleLabels[0]}
                className="flex h-7 w-full items-center justify-center"
              >
                <span
                  className={`h-1.5 w-11 rounded-full ${expandable ? "bg-neutral-300" : "bg-transparent"}`}
                />
              </button>
              {header}
            </div>
            {peek}
          </div>
          <div
            ref={bodyRef}
            inert={!open}
            aria-hidden={!open}
            // Abierto, el panel nunca sube tanto como para tapar el banner de la maniobra (~11 rem arriba).
            style={{
              maxHeight: `max(9rem, calc(100dvh - ${peekH}px - ${topGap}))`,
            }}
            className="overflow-y-auto overscroll-contain px-4 pb-[max(env(safe-area-inset-bottom),1rem)]"
          >
            {children}
          </div>
        </div>
      </section>
    </>
  );
}
