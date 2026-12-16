"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";

const PIEZAS = Array.from({ length: 28 }, (_, i) => ({
  izquierda: (i * 37) % 100,
  retraso: ((i * 53) % 60) / 100,
  giro: (i * 47) % 360,
  color: i % 3 === 0 ? "#FFC20E" : i % 3 === 1 ? "#0F6B4E" : "#FFF6E0",
  ancho: 8 + ((i * 7) % 8),
}));

/** «¡Pedido entregado!» a pantalla completa durante 1,5 s: mico celebrando y confeti verde y amarillo. */
export default function Celebracion({ onFin }: { onFin(): void }) {
  // La pantalla de navegación se repinta varias veces por segundo y `onFin` llega nuevo cada vez:
  // el temporizador se pone una sola vez, al aparecer, y llama al `onFin` más reciente.
  const fin = useRef(onFin);
  useEffect(() => {
    fin.current = onFin;
  });
  useEffect(() => {
    const t = setTimeout(() => fin.current(), 1500);
    return () => clearTimeout(t);
  }, []);

  return () => clearTimeout(t);
  }, [onFin]);

  return (
    <div role="status" aria-live="assertive" className="fixed inset-0 z-[70] flex flex-col items-center justify-center overflow-hidden bg-brand-dark text-center">
      <div aria-hidden className="confeti pointer-events-none absolute inset-0">
        {PIEZAS.map((p, i) => (
          <span key={i} style={{ left: `${p.izquierda}%`, width: p.ancho, height: p.ancho * 1.6, background: p.color, animationDelay: `${p.retraso}s`, rotate: `${p.giro}deg` }} />
        ))}
      </div>
      <Image src="/marca/mico-celebra.webp" alt="" width={220} height={220} priority className="mico-salta relative h-44 w-auto" />
      <p className="relative mt-4 font-titulo text-4xl font-extrabold text-sol">¡Pedido entregado!</p>
    </div>
  );
}
