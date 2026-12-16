"use client";

import { TriangleAlert } from "lucide-react";
import { catchError, type ErrorInfo } from "next/error";

/** Un fallo al cargar un trozo de la app (p. ej. tras publicar una versión nueva): se arregla recargando. */
export function isChunkError(error: unknown): boolean {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  return /ChunkLoadError|Loading chunk|dynamically imported module|Importing a module script failed|Failed to fetch/i.test(text);
}

export function errorText(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  return String(error);
}

/** Pantalla de error con el detalle (para poder contarlo) y las salidas posibles. */
export function ErrorCard({ error, onRetry, onBack }: { error: unknown; onRetry: () => void; onBack?: () => void }) {
  const chunk = isChunkError(error);
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-4xl" aria-hidden>
        <TriangleAlert className="h-8 w-8 text-amber-600" aria-hidden />
      </p>
      <h2 className="text-xl font-bold">{chunk ? "Hay una versión nueva de banana's Reparto" : "Algo ha fallado"}</h2>
      <p className="max-w-sm text-sm text-neutral-600">
        {chunk ? "Recarga para usarla. Tu ruta está guardada." : "Tu ruta está guardada. Si vuelve a pasar, haz una captura de este mensaje:"}
      </p>
      {!chunk && <pre className="max-w-full overflow-x-auto whitespace-pre-wrap rounded-lg bg-neutral-100 p-3 text-left text-xs text-red-800">{errorText(error)}</pre>}
      <div className="flex flex-wrap justify-center gap-2">
        <button onClick={() => window.location.reload()} className="rounded-xl bg-brand px-5 py-3 font-semibold text-white">
          Recargar
        </button>
        {!chunk && (
          <button onClick={onRetry} className="rounded-xl bg-neutral-100 px-5 py-3 font-semibold text-neutral-800">
            Reintentar
          </button>
        )}
        {onBack && (
          <button onClick={onBack} className="rounded-xl bg-neutral-100 px-5 py-3 font-semibold text-neutral-800">
            Volver a la ruta
          </button>
        )}
      </div>
    </div>
  );
}

/** Envuelve la navegación: si falla, se ve el motivo y se puede volver a la lista sin perder nada. */
export const NavErrorBoundary = catchError(function NavFallback(props: { onExit: () => void }, { error, retry }: ErrorInfo) {
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-white">
      <ErrorCard error={error} onRetry={retry} onBack={props.onExit} />
    </div>
  );
});
