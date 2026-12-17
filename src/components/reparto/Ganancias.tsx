"use client";

import { Bike, CloudOff, RefreshCw } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ErrorReparto, reparto } from "@/lib/reparto/cliente";
import { guardarCopia, leerCopia } from "@/lib/reparto/copia";
import { euros, zona } from "@/lib/reparto/formato";
import { diaEn, nombreDia, PERIODOS, resumir, type Ganancias as Datos, type Periodo } from "@/lib/reparto/ganancias";
import { COPIA_GANANCIAS as COPIA } from "@/lib/reparto/useGananciasHoy";

/** Escala «redonda» para el eje: 3, 5, 10, 15, 20, 30, 50… euros. */
function tope(maxCents: number): number {
  const pasos = [300, 500, 1000, 1500, 2000, 3000, 5000, 7500, 10000, 15000, 20000, 30000, 50000];
  return pasos.find((p) => p >= maxCents) ?? Math.ceil(maxCents / 10000) * 10000;
}

/** Ganancias del repartidor: hoy, 7, 15 y 30 días, con gráfica y la lista de domicilios. */
export default function Ganancias({ zonaHoraria }: { zonaHoraria: string }) {
  const [datos, setDatos] = useState<Datos | null>(() => leerCopia<Datos>(COPIA)?.datos ?? null);
  const [periodo, setPeriodo] = useState<Periodo>("hoy");
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [elegida, setElegida] = useState<string | null>(null);
  const [ahora, setAhora] = useState(() => new Date());

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const d = await reparto<Datos>("GET", "ganancias?dias=30");
      setDatos(d);
      setError(null);
      guardarCopia(COPIA, d);
    } catch (e) {
      setError(e instanceof ErrorReparto ? e.message : "No se pudieron cargar las ganancias.");
    } finally {
      setAhora(new Date());
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- la respuesta llega de la red
    void cargar();
  }, [cargar]);

  const r = useMemo(() => (datos ? resumir(datos.deliveries, periodo, ahora, zonaHoraria) : null), [datos, periodo, ahora, zonaHoraria]);
  const moneda = datos?.currency ?? "EUR";
  const p = PERIODOS.find((x) => x.id === periodo)!;
  const max = r ? tope(Math.max(...r.barras.map((b) => b.cents), 1)) : 300;
  const barra = r?.barras.find((b) => b.clave === elegida) ?? null;
  // En 15 y 30 días no caben todas las etiquetas: una de cada 3 o 5, y siempre la última (hoy).
  const cada = periodo === "30" ? 5 : periodo === "15" ? 3 : 1;

  const grupos = useMemo(() => {
    if (!r) return [];
    const m = new Map<string, typeof r.lista>();
    for (const e of r.lista) {
      const dia = diaEn(new Date(e.delivered_at), zonaHoraria);
      m.set(dia, [...(m.get(dia) ?? []), e]);
    }
    return [...m.entries()];
  }, [r, zonaHoraria]);

  const horaDe = (iso: string) => new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: zonaHoraria }).format(new Date(iso));

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 py-4 pb-[max(env(safe-area-inset-bottom),1rem)]">
      <div role="tablist" aria-label="Periodo" className="grid grid-cols-4 gap-1 rounded-2xl bg-white p-1 shadow-sm">
        {PERIODOS.map((x) => (
          <button
            key={x.id}
            role="tab"
            aria-selected={periodo === x.id}
            onClick={() => {
              setPeriodo(x.id);
              setElegida(null);
            }}
            className={`min-h-12 rounded-xl text-base font-semibold ${periodo === x.id ? "bg-brand text-white" : "text-tinta"}`}
          >
            {x.corto}
          </button>
        ))}
      </div>

      {error && (
        <p role="status" className="flex items-center gap-2 rounded-2xl bg-red-100 px-3 py-2 text-sm text-red-900">
          <CloudOff className="h-4 w-4 shrink-0" aria-hidden />
          {datos ? `${error} Ves lo último guardado en el teléfono.` : error}
        </p>
      )}

      {!r ? (
        <div aria-busy="true" aria-label="Cargando ganancias" className="space-y-3">
          <div className="h-32 animate-pulse rounded-3xl bg-white/70" />
          <div className="h-52 animate-pulse rounded-3xl bg-white/70" />
        </div>
      ) : (
        <>
          <section aria-labelledby="g-total" className="rounded-3xl bg-brand-dark px-5 py-5 text-crema">
            <p id="g-total" className="text-base text-crema/85">Has ganado {p.largo}</p>
            <p className="mt-1 font-titulo text-5xl leading-none font-extrabold text-sol tabular-nums">{euros(r.total, moneda)}</p>
            <p className="mt-3 flex items-center gap-2 text-base">
              <Bike className="h-5 w-5 shrink-0" aria-hidden />
              {r.entregas === 1 ? "1 domicilio" : `${r.entregas} domicilios`}
              {r.entregas > 0 && <span className="text-crema/80">· {euros(r.media, moneda)} de media</span>}
            </p>
          </section>

          <section aria-labelledby="g-grafica" className="rounded-3xl bg-white p-4 shadow-sm">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="g-grafica" className="font-titulo text-lg font-extrabold text-brand-dark">
                {periodo === "hoy" ? "Por horas" : "Por días"}
              </h2>
              <p aria-live="polite" className="min-h-6 text-right text-sm text-neutral-700">
                {barra ? (
                  <>
                    <span className="first-letter:uppercase">{barra.detalle}</span> · <strong className="tabular-nums">{euros(barra.cents, moneda)}</strong> ({barra.entregas})
                  </>
                ) : (
                  "Toca una barra"
                )}
              </p>
            </div>

            <div className="relative mt-3 h-44">
              {/* Líneas de referencia: 0, mitad y tope. */}
              {[1, 0.5, 0].map((f) => (
                <div key={f} className="pointer-events-none absolute inset-x-0 flex items-center gap-2" style={{ bottom: `${f * 100}%`, transform: "translateY(50%)" }}>
                  <span className="w-12 shrink-0 text-right text-xs text-neutral-600 tabular-nums">{euros(max * f, moneda).replace(",00", "")}</span>
                  <span className={`h-px flex-1 ${f === 0 ? "bg-neutral-400" : "bg-neutral-200"}`} />
                </div>
              ))}
              <div className="absolute inset-y-0 right-0 left-14 flex items-end gap-0.5">
                {r.barras.map((b) => (
                  <button
                    key={b.clave}
                    type="button"
                    onClick={() => setElegida(elegida === b.clave ? null : b.clave)}
                    aria-label={`${b.detalle}: ${euros(b.cents, moneda)}, ${b.entregas} ${b.entregas === 1 ? "domicilio" : "domicilios"}`}
                    aria-pressed={elegida === b.clave}
                    className="group flex h-full min-w-0 flex-1 items-end"
                  >
                    <span
                      className={`block w-full rounded-t-[4px] ${elegida === b.clave ? "bg-sol" : "bg-brand group-hover:bg-brand-dark"}`}
                      style={{ height: b.cents ? `max(4px, ${(b.cents / max) * 100}%)` : "0" }}
                    />
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-1 ml-14 flex gap-0.5" aria-hidden>
              {r.barras.map((b, i) => (
                <span key={b.clave} className="min-w-0 flex-1 overflow-visible text-center text-xs whitespace-nowrap text-neutral-600">
                  {i % cada === (r.barras.length - 1) % cada ? b.etiqueta : ""}
                </span>
              ))}
            </div>
          </section>

          <section aria-labelledby="g-lista" className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 id="g-lista" className="font-titulo text-lg font-extrabold text-brand-dark">
                Domicilios
              </h2>
              <button onClick={() => void cargar()} disabled={cargando} className="flex min-h-12 items-center gap-2 rounded-full px-3 text-sm text-neutral-700 disabled:opacity-50">
                <RefreshCw className={`h-4 w-4 ${cargando ? "animate-spin" : ""}`} aria-hidden />
                Actualizar
              </button>
            </div>

            {grupos.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-3xl bg-white px-4 py-8 text-center shadow-sm">
                <Image src="/marca/mico.webp" alt="" width={96} height={96} className="h-20 w-20 rounded-2xl" />
                <p className="text-base text-tinta/80">Aún no hay domicilios entregados {p.largo}.</p>
              </div>
            ) : (
              grupos.map(([dia, lista]) => (
                <div key={dia} className="overflow-hidden rounded-3xl bg-white shadow-sm">
                  <p className="flex items-center justify-between bg-brand-soft px-4 py-2 text-sm font-semibold text-brand-dark">
                    <span className="first-letter:uppercase">{nombreDia(dia, ahora, zonaHoraria)}</span>
                    <span className="tabular-nums">{euros(lista.reduce((s, e) => s + e.fee_cents, 0), moneda)}</span>
                  </p>
                  <ul className="divide-y divide-neutral-100">
                    {lista.map((e) => (
                      <li key={e.id} className="flex min-h-14 items-center gap-3 px-4 py-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-base font-semibold">
                            {e.order} <span className="font-normal text-neutral-600">· {horaDe(e.delivered_at)}</span>
                          </p>
                          <p className="truncate text-sm text-neutral-600">{zona(e.area)}</p>
                        </div>
                        <p className="text-lg font-bold text-brand tabular-nums">+{euros(e.fee_cents, moneda)}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </section>

          {datos && (
            <p className="text-center text-sm text-neutral-600">
              Ahora ganas {euros(datos.fee_cents, moneda)} por domicilio entregado. Lo fija banana&apos;s; los «No entregado» no cuentan.
            </p>
          )}
        </>
      )}
    </div>
  );
}
