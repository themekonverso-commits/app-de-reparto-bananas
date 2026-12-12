/**
 * Índices guardados en el dispositivo para buscar sin conexión: las direcciones del Catastro
 * (~2,6 MB) y los negocios y lugares con nombre de OpenStreetMap (~0,4 MB).
 */

import { loadOfflineAsset, type OfflineAsset } from "../offlineAsset.ts";
import { decodeAddresses } from "./format.ts";
import { PlaceIndex, type PlaceData } from "./places.ts";
import { AddressIndex } from "./search.ts";

export const ADDRESS_ASSET: OfflineAsset = {
  url: "/maps/sevilla-addresses.bin.gz",
  // Fecha de actualización del servicio INSPIRE de Direcciones del Catastro.
  version: "20260821",
  cacheName: "rutavoz-addresses",
  description: "el buscador de direcciones",
};

let indexPromise: Promise<AddressIndex> | null = null;

/** Carga el índice una sola vez (y lo descarga la primera vez). */
export function loadAddressIndex(): Promise<AddressIndex> {
  indexPromise ??= loadOfflineAsset(ADDRESS_ASSET).then((bytes) => new AddressIndex(decodeAddresses(bytes)));
  indexPromise.catch(() => (indexPromise = null)); // si falla, se reintenta la próxima vez
  return indexPromise;
}

export const PLACES_ASSET: OfflineAsset = {
  url: "/maps/sevilla-places.json.gz",
  // Fecha de los datos de OpenStreetMap con los que se construyó.
  version: "20261211-v1",
  cacheName: "rutavoz-places",
  description: "el buscador de negocios y lugares",
};

let placesPromise: Promise<PlaceIndex> | null = null;

/** Carga los negocios y lugares una sola vez (y los descarga la primera vez). */
export function loadPlaceIndex(): Promise<PlaceIndex> {
  placesPromise ??= loadOfflineAsset(PLACES_ASSET).then((bytes) => new PlaceIndex(JSON.parse(new TextDecoder().decode(bytes)) as PlaceData));
  placesPromise.catch(() => (placesPromise = null));
  return placesPromise;
}
