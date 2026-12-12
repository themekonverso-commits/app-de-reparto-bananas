/** Web Worker: carga el grafo una vez y calcula rutas sin bloquear la pantalla. */

import { decodeGraph } from "./format.ts";
import { loadGraphBytes } from "./load.ts";
import type { MatrixResponse, PathsResponse, RouterRequest, RouterResponse, StreetsResponse } from "./protocol.ts";
import { RoadRouter, type Snap } from "./router.ts";
import type { TravelMode } from "../types";

// Tipo mínimo del ámbito del worker (la librería "webworker" de TypeScript choca con "dom").
const ctx = self as unknown as {
  onmessage: ((event: MessageEvent<RouterRequest>) => void) | null;
  postMessage(message: RouterResponse): void;
};

/** Un motor por forma de ir; cada uno se carga la primera vez que hace falta. */
const routers: Partial<Record<TravelMode, Promise<RoadRouter>>> = {};

function getRouter(mode: TravelMode = "car"): Promise<RoadRouter> {
  const promise = (routers[mode] ??= loadGraphBytes(mode).then((bytes) => new RoadRouter(decodeGraph(bytes))));
  // Si falla (p. ej. sin conexión), se reintenta en la siguiente petición.
  promise.catch(() => {
    if (routers[mode] === promise) delete routers[mode];
  });
  return promise;
}

ctx.onmessage = async (event) => {
  const req = event.data;
  let reply: RouterResponse;
  try {
    // Planificar (tiempos, recorrido, lado de la calle) va siempre con el de coche; navegar, con el del modo elegido.
    const router = await getRouter(req.type === "route" || req.type === "load" ? req.mode : "car");
    let result: unknown = null;
    if (req.type === "matrix") {
      const snaps = req.points.map((p) => router.snap(p));
      const valid = snaps.filter((s): s is Snap => s !== null);
      const sub = router.matrix(valid);
      // Reconstruye la matriz completa: los puntos fuera del mapa no tienen ruta.
      const pos: number[] = [];
      let k = 0;
      for (const s of snaps) pos.push(s ? k++ : -1);
      const seconds = snaps.map((_, i) => snaps.map((__, j) => (i === j ? 0 : pos[i] < 0 || pos[j] < 0 ? null : sub[pos[i]][pos[j]])));
      result = { seconds, snapMeters: snaps.map((s) => (s ? s.distance : null)) } satisfies MatrixResponse;
    } else if (req.type === "paths") {
      const snaps = req.points.map((p) => router.snap(p));
      const legs: PathsResponse = [];
      for (let i = 0; i + 1 < snaps.length; i++) {
        const a = snaps[i];
        const b = snaps[i + 1];
        legs.push(a && b ? router.path(a, b) : null);
      }
      result = legs;
    } else if (req.type === "route") {
      const to = router.snap(req.to);
      let path = null;
      if (to) {
        // Primero en el sentido de la marcha; si así no hay camino (calle cortada…), sin esa condición.
        const moving = req.heading !== null ? router.snapMoving(req.from, req.heading) : null;
        if (moving) path = router.path(moving, to);
        if (!path) {
          const from = router.snap(req.from);
          if (from) path = router.path(from, to);
        }
      }
      result = path;
    } else if (req.type === "streets") {
      result = req.points.map((p) => router.nearestStreet(p)) satisfies StreetsResponse;
    }
    reply = { id: req.id, ok: true, result };
  } catch (e) {
    reply = { id: req.id, ok: false, error: e instanceof Error ? e.message : String(e) };
  }
  ctx.postMessage(reply);
};
