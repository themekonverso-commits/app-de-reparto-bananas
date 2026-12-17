import { sinDatosCliente } from "./prever";
import type { Entrega } from "./tipos";

/**
 * Última copia de lo que se ve en la app, para abrirla sin conexión. Los datos del cliente duran poco en el
 * móvil: se quitan al cerrar el pedido y, pase lo que pase, a las 2 horas de la última vez que hubo señal.
 */
export const CADUCA_MS = 2 * 60 * 60 * 1000;
const CERRADA = new Set(["entregada", "fallida", "rechazada", "cancelada"]);

type Copia<T> = { en: number; datos: T };

export const limpiarEntrega = (e: Entrega) => (CERRADA.has(e.status) ? sinDatosCliente(e) : e);

/** Lo que se guarda: los pedidos cerrados, ya sin datos del cliente. */
export const paraGuardar = (entregas: Entrega[]) => entregas.map(limpiarEntrega);

/** Lo que se recupera: si la copia tiene más de 2 horas, ningún pedido conserva datos del cliente. */
export function alRecuperar(copia: Copia<Entrega[]>, ahora: number): Entrega[] {
  const vieja = ahora - copia.en > CADUCA_MS;
  return copia.datos.map((e) => (vieja ? sinDatosCliente(e) : limpiarEntrega(e)));
}

export function guardarCopia<T>(clave: string, datos: T, ahora = Date.now()) {
  try {
    localStorage.setItem(clave, JSON.stringify({ en: ahora, datos } satisfies Copia<T>));
  } catch {
    // sin espacio: sin copia
  }
}

export function leerCopia<T>(clave: string): Copia<T> | null {
  try {
    const c = JSON.parse(localStorage.getItem(clave) ?? "null") as Copia<T> | null;
    return c && typeof c.en === "number" ? c : null;
  } catch {
    return null;
  }
}

export const COPIA_ENTREGAS = "reparto-entregas-v1";
export const COPIA_RUTA = "reparto-ruta-v1";
export const COPIA_YO = "reparto-yo-v1";

/** Al salir de la cuenta: nada del reparto se queda en el móvil. */
export function borrarCopias() {
  try {
    for (const k of [COPIA_ENTREGAS, COPIA_RUTA, COPIA_YO, "reparto-geo-v1", "reparto-route", "reparto-orden-manual", "reparto-ganancias-v1"]) localStorage.removeItem(k);
  } catch {
    // nada que borrar
  }
}
