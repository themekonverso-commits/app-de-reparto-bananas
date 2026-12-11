"use client";

import { Check, ChevronRight, NotebookPen, Play } from "lucide-react";
import { GOOGLE_MAX_WAYPOINTS, googleMapsUrl, wazeUrl } from "@/lib/navigation";
import { pendingStops } from "@/lib/route";
import { useRoute } from "@/lib/store";
import { stopDetails } from "@/lib/stopInfo";

/** Barra fija abajo: la siguiente parada y los botones para navegar con otra app. */
export default function NextStopBar({ onNavigate }: { onNavigate: () => void }) {
  const stops = useRoute((s) => s.stops);
  const updateStop = useRoute((s) => s.updateStop);
  const pending = pendingStops(stops);
  const next = pending[0];
  if (!next) return null;

  // Google Maps en el móvil admite 3 paradas intermedias + destino.
  const batch = pending.slice(0, GOOGLE_MAX_WAYPOINTS + 1);

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-white/95 shadow-[0_-4px_16px_rgba(0,0,0,0.08)] backdrop-blur">
      <div className="mx-auto max-w-md px-4 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-3">
        <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">Siguiente parada</p>
        <p className="truncate text-lg font-semibold">{next.label}</p>
        {stopDetails(next) && (
          <p className="flex items-center gap-1 text-sm text-neutral-600">
            <NotebookPen className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="truncate">{stopDetails(next)}</span>
          </p>
        )}
        <button onClick={onNavigate} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-3.5 text-base font-bold text-white shadow-sm">
          <Play className="h-5 w-5 fill-current" aria-hidden /> Iniciar navegación
        </button>
        <div className="mt-2 grid grid-cols-3 gap-2">
          <a
            href={wazeUrl(next.location)}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg bg-[#33ccff] py-3 text-center text-sm font-semibold text-[#0b2b3a]"
          >
            Waze
          </a>
          <a
            href={googleMapsUrl([next.location])}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg bg-[#1a73e8] py-3 text-center text-sm font-semibold text-white"
          >
            Google Maps
          </a>
          <button onClick={() => updateStop(next.id, { done: true, outcome: "delivered" })} className="flex items-center justify-center gap-1 rounded-lg bg-brand-soft py-3 text-sm font-semibold text-brand-dark">
            <Check className="h-4 w-4" aria-hidden /> Hecha
          </button>
        </div>
        {batch.length > 1 && (
          <a
            href={googleMapsUrl(batch.map((s) => s.location))}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 flex items-center justify-center gap-1 text-sm font-medium text-[#1a73e8]"
          >
            Abrir las próximas {batch.length} paradas en Google Maps <ChevronRight className="h-4 w-4" aria-hidden />
          </a>
        )}
      </div>
    </div>
  );
}
