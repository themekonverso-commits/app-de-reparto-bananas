"use client";

import { Eye, EyeOff, PackageCheck } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";

/** Preferencia de cada móvil: ocultar lo ganado (como el ojo de las apps del banco). */
const CLAVE_OCULTAR = "bananas-reparto-ocultar-ganancias";
const avisos = new Set<() => void>();
function suscribir(cb: () => void) {
  avisos.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    avisos.delete(cb);
    window.removeEventListener("storage", cb);
  };
}
const leerOculto = () => {
  try {
    return localStorage.getItem(CLAVE_OCULTAR) === "1";
  } catch {
    return false;
  }
};
function guardarOculto(v: boolean) {
  try {
    if (v) localStorage.setItem(CLAVE_OCULTAR, "1");
    else localStorage.removeItem(CLAVE_OCULTAR);
  } catch {}
  avisos.forEach((cb) => cb());
}

const EASE = "cubic-bezier(0.32, 0.72, 0, 1)";
/** Se recoge sola pasado este tiempo. */
const ABIERTA_MS = 5000;

/**
 * Isla negra flotante. Recogida, lo ganado hoy; al tocarla crece como la isla del iPhone y cambia a los
 * pedidos entregados hoy. Otro toque (o 5 s) la recoge.
 */
export default function IslaGanancias({
  cents,
  entregas,
  moneda,
}: {
  cents: number | null;
  entregas: number | null;
  moneda: string;
}) {
  const [abierta, setAbierta] = useState(false);
  const oculto = useSyncExternalStore(suscribir, leerOculto, () => false);

  useEffect(() => {
    if (!abierta) return;
    const t = setTimeout(() => setAbierta(false), ABIERTA_MS);
    return () => clearTimeout(t);
  }, [abierta]);

  const partes =
    cents === null
      ? null
      : new Intl.NumberFormat("es-ES", {
          style: "currency",
          currency: moneda,
        }).formatToParts(cents / 100);
  const importe = partes
    ?.filter((p) => p.type !== "currency" && p.type !== "literal")
    .map((p) => p.value)
    .join("");
  const simbolo = partes?.find((p) => p.type === "currency")?.value ?? "€";
  const n = entregas ?? 0;
  const cargando = cents === null;

  return (
    <div className="pointer-events-auto relative">
      <button
        type="button"
        onClick={() => !cargando && setAbierta((a) => !a)}
        aria-expanded={abierta}
        aria-label={
          cargando
            ? "Ganancias de hoy"
            : abierta
              ? `${n} ${n === 1 ? "pedido entregado" : "pedidos entregados"} hoy. Toca para cerrar`
              : oculto
                ? "Ganancias de hoy ocultas. Toca para ver los pedidos entregados"
                : `Has ganado hoy ${importe} ${simbolo}. Toca para ver los pedidos entregados`
        }
        style={{
          // Crece hacia abajo, como la isla del iPhone: a lo ancho taparía el menú y la cuenta.
          // Recogida deja sitio a la derecha para el ojo.
          width: abierta ? "12.5rem" : "10.5rem",
          height: abierta ? "6.5rem" : "3rem",
          borderRadius: abierta ? "2rem" : "1.5rem",
          transition: `width 450ms ${EASE}, height 450ms ${EASE}, border-radius 450ms ${EASE}`,
        }}
        className="relative block overflow-hidden bg-[#101311] text-white shadow-[0_4px_14px_rgba(0,0,0,0.3)] active:brightness-125 motion-reduce:transition-none!"
      >
        {/* Recogida: lo ganado hoy. */}
        <span
          aria-hidden
          style={{
            opacity: abierta ? 0 : 1,
            transform: abierta ? "translateY(-0.75rem) scale(0.9)" : "none",
            transition: `opacity 200ms ease-out, transform 350ms ${EASE}`,
          }}
          className="absolute inset-y-0 right-11 left-0 flex items-center justify-center gap-1 pl-3"
        >
          {cargando ? (
            <span className="h-4 w-16 animate-pulse rounded-full bg-white/25" />
          ) : oculto ? (
            <>
              <span className="text-xl leading-none font-extrabold tracking-[0.12em]">
                ••••
              </span>
              <span className="text-xl leading-none font-extrabold text-sol">
                {simbolo}
              </span>
            </>
          ) : (
            <>
              <span className="text-xl leading-none font-extrabold tabular-nums">
                {importe}
              </span>
              <span className="text-xl leading-none font-extrabold text-sol">
                {simbolo}
              </span>
            </>
          )}
        </span>
        {/* Abierta: los entregados hoy. */}
        <span
          aria-hidden
          style={{
            opacity: abierta ? 1 : 0,
            transform: abierta ? "none" : "translateY(0.75rem) scale(0.9)",
            transition: `opacity 250ms ease-out ${abierta ? "120ms" : "0ms"}, transform 400ms ${EASE}`,
          }}
          className="absolute inset-0 flex flex-col items-center justify-center px-3"
        >
          <span className="flex items-center gap-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sol text-tinta">
              <PackageCheck className="h-5 w-5" aria-hidden />
            </span>
            <span className="text-4xl leading-none font-extrabold tabular-nums">
              {n}
            </span>
          </span>
          <span className="mt-1.5 text-sm leading-tight whitespace-nowrap text-white/80">
            {n === 1 ? "pedido entregado hoy" : "pedidos entregados hoy"}
          </span>
        </span>
      </button>
      {/* Ojo: ocultar o enseñar lo ganado. Va fuera del botón de la isla (un botón no puede ir dentro de otro). */}
      <button
        type="button"
        onClick={() => guardarOculto(!oculto)}
        aria-pressed={oculto}
        aria-label={oculto ? "Mostrar ganancias" : "Ocultar ganancias"}
        style={{
          opacity: abierta || cargando ? 0 : 1,
          transition: "opacity 200ms ease-out",
        }}
        tabIndex={abierta || cargando ? -1 : 0}
        className={`absolute top-0 right-0 flex h-12 w-12 items-center justify-center rounded-full text-white/70 active:text-white ${abierta || cargando ? "pointer-events-none" : ""}`}
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10">
          {oculto ? (
            <EyeOff className="h-[18px] w-[18px]" aria-hidden />
          ) : (
            <Eye className="h-[18px] w-[18px]" aria-hidden />
          )}
        </span>
      </button>
    </div>
  );
}
