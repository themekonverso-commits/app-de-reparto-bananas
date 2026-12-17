"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { reparto } from "./cliente";
import { guardarCopia, leerCopia } from "./copia";
import { resumir, type Ganancias } from "./ganancias";

/** Copia de las ganancias en el teléfono (la comparten la isla y la pantalla de Ganancias). */
export const COPIA_GANANCIAS = "reparto-ganancias-v1";

const CADA_MS = 60_000;

/**
 * Lo ganado hoy para la isla de arriba del mapa. Se lee al abrir, cada minuto con la app a la vista
 * y cada vez que cambia `refresco` (por ejemplo, al cerrarse una entrega). Sin señal, la última copia.
 */
export function useGananciasHoy(zona: string, refresco: unknown): { cents: number; entregas: number; moneda: string; /** Lo que se gana por domicilio entregado. */ fee: number } | null {
  const [datos, setDatos] = useState<Ganancias | null>(() => leerCopia<Ganancias>(COPIA_GANANCIAS)?.datos ?? null);
  const [ahora, setAhora] = useState(() => new Date());

  const cargar = useCallback(async () => {
    try {
      const d = await reparto<Ganancias>("GET", "ganancias?dias=30");
      setDatos(d);
      guardarCopia(COPIA_GANANCIAS, d);
    } catch {
      // Sin señal se queda lo último guardado.
    } finally {
      setAhora(new Date());
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- la respuesta llega de la red
    void cargar();
  }, [cargar, refresco]);

  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && void cargar(), CADA_MS);
    return () => clearInterval(t);
  }, [cargar]);

  return useMemo(() => {
    if (!datos) return null;
    const r = resumir(datos.deliveries, "hoy", ahora, zona);
    return { cents: r.total, entregas: r.entregas, moneda: datos.currency, fee: datos.fee_cents };
  }, [datos, ahora, zona]);
}
