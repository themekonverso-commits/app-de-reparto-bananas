/**
 * El dictado devuelve varias lecturas de lo que se dijo ("calle feria 45", "calle ferias 45"…).
 * Nos quedamos con la que mejor encaja en el callejero: portal exacto antes que número
 * aproximado, y este antes que una calle sin número. A igualdad, la que el reconocedor
 * creía más probable (la primera).
 */

import type { LatLng } from "../types";
import type { AddressIndex } from "./search";

function fit(index: AddressIndex, text: string, near?: LatLng): number {
  const r = index.search(text, { limit: 1, near })[0];
  if (!r) return 0;
  if (r.kind === "address") return r.approximate ? 2 : 3;
  return 1;
}

export function bestHeard(index: AddressIndex, options: string[], near?: LatLng): string {
  let best = options[0] ?? "";
  let bestFit = best ? fit(index, best, near) : 0;
  for (const text of options.slice(1)) {
    const f = fit(index, text, near);
    if (f > bestFit) {
      best = text;
      bestFit = f;
    }
  }
  return best;
}
