"use client";

/** Píldora negra flotante con lo ganado hoy. Tocarla abre Ganancias. */
export default function IslaGanancias({ cents, moneda, onAbrir }: { cents: number | null; moneda: string; onAbrir?(): void }) {
  const partes = cents === null ? null : new Intl.NumberFormat("es-ES", { style: "currency", currency: moneda }).formatToParts(cents / 100);
  const importe = partes?.filter((p) => p.type !== "currency" && p.type !== "literal").map((p) => p.value).join("");
  const simbolo = partes?.find((p) => p.type === "currency")?.value ?? "€";

  return (
    <button
      type="button"
      onClick={onAbrir}
      aria-label={cents === null ? "Ganancias de hoy" : `Has ganado hoy ${importe} ${simbolo}. Ver ganancias`}
      className="pointer-events-auto flex h-12 min-w-28 items-center justify-center gap-1 rounded-full bg-[#101311] px-5 text-white shadow-[0_4px_14px_rgba(0,0,0,0.3)] transition-transform duration-150 ease-out active:scale-[0.96]"
    >
      {cents === null ? (
        <span className="h-4 w-16 animate-pulse rounded-full bg-white/25" />
      ) : (
        <>
          <span className="text-xl leading-none font-extrabold tabular-nums">{importe}</span>
          <span className="text-xl leading-none font-extrabold text-sol">{simbolo}</span>
        </>
      )}
    </button>
  );
}
