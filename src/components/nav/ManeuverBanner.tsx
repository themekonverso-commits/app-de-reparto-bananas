"use client";

import {
  Flag,
  Hourglass,
  MapPin,
  SatelliteDish,
  TriangleAlert,
} from "lucide-react";
import type { NavState } from "@/lib/nav/session";
import { formatDistance, stepText, type NavStep } from "@/lib/nav/steps";

/**
 * Banner de la próxima maniobra, arriba y flotando sobre el mapa: fondo casi negro y texto blanco
 * grande para leerlo de un vistazo con sol. Flecha del giro, distancia hasta él y nombre de la vía.
 */
export default function ManeuverBanner({
  state,
  finished,
  gpsError,
  home,
}: {
  state: NavState;
  finished: boolean;
  gpsError: string | null;
  home: boolean;
}) {
  const { phase, progress, rerouting } = state;
  let main: React.ReactNode;
  if (finished)
    main = (
      <Plain
        icon={<Flag className="h-7 w-7" aria-hidden />}
        title="Ruta terminada"
      />
    );
  else if (gpsError && !state.fix)
    main = (
      <Plain
        icon={<SatelliteDish className="h-7 w-7" aria-hidden />}
        title={gpsError}
      />
    );
  else if (phase === "waiting-gps")
    main = (
      <Plain
        icon={<SatelliteDish className="h-7 w-7" aria-hidden />}
        title="Buscando señal GPS…"
      />
    );
  else if (phase === "routing")
    main = (
      <Plain
        icon={<Hourglass className="h-7 w-7" aria-hidden />}
        title="Calculando ruta…"
      />
    );
  else if (phase === "no-route")
    main = (
      <Plain
        icon={<TriangleAlert className="h-7 w-7" aria-hidden />}
        title={state.error ?? "No hay ruta"}
      />
    );
  else if (phase === "arrived") {
    const side = state.route?.steps.at(-1)?.side;
    main = (
      <Plain
        icon={<MapPin className="h-7 w-7" aria-hidden />}
        title={home ? "Has vuelto al punto de salida" : "Has llegado"}
        sub={
          side
            ? `El destino está a tu ${side === "right" ? "derecha" : "izquierda"}`
            : undefined
        }
      />
    );
  } else if (progress) {
    const street =
      progress.step.type === "arrive" ? null : progress.step.name || null;
    main = (
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/12">
          <ManeuverIcon step={progress.step} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-baseline gap-2">
            <span className="shrink-0 text-[1.75rem] leading-none font-extrabold tracking-tight tabular-nums">
              {formatDistance(progress.distanceToStep)}
            </span>
            {street && (
              <span className="truncate text-sm font-medium text-white/70">
                {verb(progress.step)}
              </span>
            )}
          </p>
          <p className="mt-0.5 truncate text-lg leading-tight font-bold">
            {street ?? verb(progress.step)}
          </p>
        </div>
      </div>
    );
  }
  return (
    <div
      role="status"
      aria-live="polite"
      className="overflow-hidden rounded-2xl bg-[#101311] text-white shadow-[0_10px_30px_rgba(0,0,0,0.35)] ring-1 ring-white/10"
    >
      <div className="px-3 py-2.5">{main}</div>
      {progress && phase === "driving" && progress.then && (
        <div className="flex items-center gap-2 border-t border-white/10 bg-[#1c211e] px-3 py-1.5 text-sm">
          <span className="text-white/70">Después</span>
          <ManeuverIcon step={progress.then} small />
          <span className="truncate font-medium">
            {bannerText(progress.then)}
          </span>
        </div>
      )}
      {rerouting && (
        <div className="bg-sol px-3 py-1 text-sm font-semibold text-tinta">
          Recalculando…
        </div>
      )}
    </div>
  );
}

/** Lo que hay que hacer, sin el nombre de la vía (que va aparte y en grande). */
function verb(step: NavStep): string {
  if (step.type === "arrive") return bannerText(step);
  return stepText({ ...step, name: "" });
}

/** Texto de la maniobra que viene (la llegada se anuncia como destino, no como «has llegado»). */
export function bannerText(step: NavStep): string {
  if (step.type !== "arrive") return stepText(step);
  return step.side
    ? `Destino a tu ${step.side === "right" ? "derecha" : "izquierda"}`
    : "Destino";
}

function Plain({
  icon,
  title,
  sub,
}: {
  icon: React.ReactNode;
  title: string;
  sub?: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <span
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/12"
        aria-hidden
      >
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-lg leading-tight font-bold">{title}</p>
        {sub && <p className="mt-0.5 text-sm text-white/80">{sub}</p>}
      </div>
    </div>
  );
}

const TURN_ANGLE: Record<string, number> = {
  straight: 0,
  "slight-right": 40,
  right: 90,
  "sharp-right": 135,
  "slight-left": -40,
  left: -90,
  "sharp-left": -135,
  "keep-right": 25,
  "keep-left": -25,
};

/** Flecha de la maniobra (dibujada, para que se vea igual en todos los teléfonos). */
export function ManeuverIcon({
  step,
  small = false,
}: {
  step: NavStep;
  small?: boolean;
}) {
  const size = small ? 18 : 34;
  if (step.type === "arrive")
    return <Flag width={size * 0.8} height={size * 0.8} aria-hidden />;
  if (step.type === "roundabout") {
    return (
      <span
        className="relative inline-flex items-center justify-center"
        style={{ width: size, height: size }}
        aria-hidden
      >
        <svg
          viewBox="0 0 24 24"
          width={size}
          height={size}
          fill="none"
          stroke="currentColor"
          strokeWidth={2.4}
          strokeLinecap="round"
        >
          <circle cx="12" cy="12" r="6" />
          <path d="M12 18v5M17 7l3-3M20 4h-3.5M20 4v3.5" />
        </svg>
        {!small && step.exit && (
          <span className="absolute text-sm font-bold">{step.exit}</span>
        )}
      </span>
    );
  }
  if (step.modifier === "uturn") {
    return (
      <svg
        viewBox="0 0 24 24"
        width={size}
        height={size}
        fill="none"
        stroke="currentColor"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M8 21V9a5 5 0 0 1 10 0v4" />
        <path d="M14.5 10.5 18 14l3.5-3.5" />
      </svg>
    );
  }
  const angle = TURN_ANGLE[step.modifier] ?? 0;
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {/* Tramo de llegada fijo y salida girada según la maniobra. */}
      <path d="M12 22v-8" />
      <g transform={`rotate(${angle} 12 14)`}>
        <path d="M12 14V4" />
        <path d="M7.5 8.5 12 4l4.5 4.5" />
      </g>
    </svg>
  );
}
