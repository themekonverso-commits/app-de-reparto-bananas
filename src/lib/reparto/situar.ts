import { loadAddressIndex } from "../address/load";
import type { LatLng } from "../types";
import type { Entrega } from "./tipos";

/**
 * Los pedidos no traen coordenadas: la dirección se sitúa en el mapa con el índice del Catastro que la app
 * lleva guardado (funciona sin conexión). El resultado se recuerda en el teléfono.
 */
export type Situada = { location: LatLng; /** No existe ese portal: se usa el más cercano de la calle. */ aproximada: boolean };

const CLAVE = "reparto-geo-v1";
const MAX_GUARDADAS = 200;

/** Texto que se busca: calle y número, sin piso ni puerta, más el municipio. */
export function consultaDireccion(a: NonNullable<Entrega["address"]>): string {
  const calle = (a.address1 ?? "")
    .replace(/\b(piso|planta|puerta|pta|bloque|blq|portal|esc(alera)?|local|bajo|ático|atico)\b.*$/i, "")
    .replace(/[,;]+\s*$/, "")
    .trim();
  return [calle, a.city].filter(Boolean).join(", ");
}

function leer(): Record<string, Situada> {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? "{}") as Record<string, Situada>;
  } catch {
    return {};
  }
}

function guardar(clave: string, valor: Situada) {
  try {
    const todo = leer();
    todo[clave] = valor;
    const claves = Object.keys(todo);
    for (const vieja of claves.slice(0, Math.max(0, claves.length - MAX_GUARDADAS))) delete todo[vieja];
    localStorage.setItem(CLAVE, JSON.stringify(todo));
  } catch {
    // sin espacio: se vuelve a calcular la próxima vez
  }
}

/** Coordenadas de la dirección de una entrega, o null si no se encuentra en el mapa. */
export async function situar(e: Pick<Entrega, "address">): Promise<Situada | null> {
  if (!e.address?.address1) return null;
  const consulta = consultaDireccion(e.address);
  const clave = `${consulta}|${e.address.zip ?? ""}`.toLowerCase();
  const guardada = leer()[clave];
  if (guardada) return guardada;

  const indice = await loadAddressIndex();
  const candidatos = indice.search(consulta, { limit: 5 }).filter((r) => r.kind === "address" || r.kind === "street");
  // Entre calles con el mismo nombre en varios municipios, manda el código postal del pedido.
  const elegido = candidatos.find((r) => e.address?.zip && r.detail.startsWith(e.address.zip)) ?? candidatos[0];
  if (!elegido) return null;
  const situada: Situada = { location: elegido.location, aproximada: elegido.kind !== "address" || Boolean(elegido.approximate) };
  guardar(clave, situada);
  return situada;
}
