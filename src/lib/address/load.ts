/**
 * Índice guardado en el dispositivo para buscar sin conexión: las direcciones del Catastro (~2,6 MB).
 * En reparto sirve para situar en el mapa la dirección de cada pedido.
 */

import { loadOfflineAsset, type OfflineAsset } from "../offlineAsset.ts";
import { decodeAddresses } from "./format.ts";
import { AddressIndex } from "./search.ts";

export const ADDRESS_ASSET: OfflineAsset = {
  url: "/maps/sevilla-addresses.bin.gz",
  // Fecha de actualización del servicio INSPIRE de Direcciones del Catastro.
  version: "20260821",
  cacheName: "reparto-addresses",
  description: "el buscador de direcciones",
};

let indexPromise: Promise<AddressIndex> | null = null;

/** Carga el índice una sola vez (y lo descarga la primera vez). */
export function loadAddressIndex(): Promise<AddressIndex> {
  indexPromise ??= loadOfflineAsset(ADDRESS_ASSET).then((bytes) => new AddressIndex(decodeAddresses(bytes)));
  indexPromise.catch(() => (indexPromise = null)); // si falla, se reintenta la próxima vez
  return indexPromise;
}
