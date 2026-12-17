"use client";

import { Cctv, LocateFixed } from "lucide-react";
import { useEffect } from "react";
import { formatDistance } from "@/lib/nav/steps";

/** Botón redondo que flota sobre el mapa (voz, simulación, capas). */
export function RoundButton({
  children,
  label,
  onClick,
  active = false,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={`flex h-12 w-12 items-center justify-center rounded-full shadow-lg ring-1 ring-black/5 transition-transform active:scale-95 ${active ? "bg-sol text-tinta" : "bg-white text-neutral-800"}`}
    >
      {children}
    </button>
  );
}

/**
 * Vuelve a centrar la cámara en el vehículo. Solo aparece cuando has movido el mapa con el dedo.
 * Va abajo a la derecha, justo encima del panel, donde llega el pulgar.
 */
export function RecenterButton({
  bottom,
  onClick,
}: {
  bottom: number;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      style={{ bottom }}
      aria-label="Centrar en mi posición"
      className="absolute right-3 z-10 flex h-14 items-center gap-2 rounded-full bg-white pr-5 pl-4 text-base font-semibold text-brand-dark shadow-xl ring-1 ring-black/10 transition-transform active:scale-95 animate-[entrar_200ms_ease-out]"
    >
      <LocateFixed className="h-6 w-6" aria-hidden /> Centrar
    </button>
  );
}

/**
 * Señal circular con el límite de la vía (borde rojo, como la de tráfico) y, debajo, tu velocidad.
 * Si te pasas más de 5 km/h, la velocidad se pone en rojo y el móvil vibra una vez.
 * Sin dato de límite para esa calle, la señal sale en gris con un guion.
 */
export function SpeedLimit({
  speed,
  limit,
}: {
  speed: number | null;
  limit: number | null;
}) {
  const kmh = speed !== null && speed >= 0 ? Math.round(speed * 3.6) : null;
  // Margen de 5 km/h: el GPS baila y nadie quiere un aviso por ir a 51.
  const over = kmh !== null && limit !== null && kmh > limit + 5;
  useEffect(() => {
    if (!over) return;
    try {
      navigator.vibrate?.([200, 80, 200]);
    } catch {
      // sin vibración
    }
  }, [over]);
  return (
    <div className="flex flex-col items-center gap-1.5">
      <span
        role="img"
        aria-label={
          limit !== null
            ? `Límite ${limit} kilómetros por hora`
            : "Límite desconocido"
        }
        className={`flex h-16 w-16 items-center justify-center rounded-full bg-white text-2xl font-extrabold tabular-nums shadow-lg ${limit !== null ? "border-[6px] border-[#d93025] text-neutral-900" : "border-[6px] border-neutral-300 text-neutral-400"}`}
      >
        {limit ?? "–"}
      </span>
      <span
        aria-label={
          kmh === null
            ? "Velocidad desconocida"
            : `Vas a ${kmh} kilómetros por hora`
        }
        className={`flex min-w-16 flex-col items-center rounded-2xl px-2 py-1 shadow-lg ${over ? "bg-[#d93025] text-white" : "bg-white text-neutral-900"}`}
      >
        <span className="text-xl leading-none font-bold tabular-nums">
          {kmh ?? "–"}
        </span>
        <span
          className={`text-xs font-medium ${over ? "text-white/90" : "text-neutral-600"}`}
        >
          km/h
        </span>
      </span>
    </div>
  );
}

/** Aviso de radar por delante. */
export function RadarAlert({
  distance,
  max,
}: {
  distance: number;
  max: number | null;
}) {
  return (
    <div
      role="status"
      className="flex items-center gap-2 rounded-2xl bg-white py-2 pr-3 pl-2 shadow-lg ring-2 ring-[#d93025]"
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#d93025] text-white">
        <Cctv className="h-5 w-5" aria-hidden />
      </span>
      <div className="leading-tight">
        <p className="text-xs font-semibold text-[#d93025]">
          Radar{max ? ` · ${max}` : ""}
        </p>
        <p className="text-base font-bold tabular-nums">
          {formatDistance(distance)}
        </p>
      </div>
    </div>
  );
}
