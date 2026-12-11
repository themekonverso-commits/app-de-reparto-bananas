import { describe, expect, it } from "vitest";
import { RoadRouter } from "../graph/router";
import { makeGraph } from "../graph/test-graph";
import type { LatLng } from "../types";
import { NavSession } from "./session";
import { simulatedFix } from "./simulate";

const O = { lat: 37.39, lng: -5.99 };
const at = (x: number, y: number): [number, number] => [O.lat + y / 111_000, O.lng + x / (111_000 * Math.cos((O.lat * Math.PI) / 180))];
const pt = (x: number, y: number) => ({ lat: at(x, y)[0], lng: at(x, y)[1] });
const router = new RoadRouter(
  makeGraph(
    [at(-500, 0), at(0, 0), at(500, 0), at(0, 600)],
    [
      [0, 1, 450, 450, [], "Calle Mayor"],
      [1, 2, 450, 450, [], "Calle Mayor"],
      [1, 3, 540, 540, [], "Calle Norte"],
    ],
  ),
);
const routeFn = async (from: LatLng, heading: number | null, to: LatLng) => {
  const a = (heading !== null ? router.snapMoving(from, heading) : null) ?? router.snap(from);
  const b = router.snap(to);
  return a && b ? router.path(a, b) : null;
};
const tick = () => new Promise((r) => setTimeout(r, 0));

/** Conduce con GPS simulado hasta llegar (o hasta `limit` segundos). */
async function driveToArrival(session: NavSession, limit = 300) {
  const route = session.getState().route!;
  for (let t = 0; t <= limit; t++) {
    session.update(simulatedFix(route, t, { startTime: 1_000_000 + t * 1000 }));
    if (session.getState().phase === "arrived") return t;
  }
  return null;
}

describe("sesión de navegación", () => {
  it("espera al GPS, calcula la ruta, llega y sigue a la siguiente parada", async () => {
    const said: string[] = [];
    const session = new NavSession(routeFn, (t) => said.push(t));
    session.setTarget({ key: "a", location: pt(500, 5) });
    expect(session.getState().phase).toBe("waiting-gps");

    session.update({ ...pt(-490, 0), accuracy: 5, heading: null, speed: null, time: 0 });
    expect(session.getState().phase).toBe("routing");
    await tick();
    expect(session.getState().phase).toBe("driving");
    expect(said[0]).toBe("Dirígete por Calle Mayor");

    expect(await driveToArrival(session)).not.toBeNull();
    expect(said.at(-1)).toMatch(/^Has llegado/);

    // "Entregado": siguiente destino desde donde está el coche, sin esperar al GPS.
    session.setTarget({ key: "b", location: pt(-10, 590) });
    expect(session.getState().phase).toBe("routing");
    await tick();
    expect(session.getState().phase).toBe("driving");
    expect(session.getState().route!.steps.some((s) => s.name === "Calle Norte")).toBe(true);
    expect(await driveToArrival(session)).not.toBeNull();
  });

  it("si se desvía, recalcula una vez y sigue", async () => {
    const said: string[] = [];
    const session = new NavSession(routeFn, (t) => said.push(t));
    session.setTarget({ key: "n", location: pt(10, 580) });
    session.update({ ...pt(-490, 0), accuracy: 5, heading: 90, speed: 11, time: 0 });
    await tick();
    // Sigue recto por Calle Mayor en vez de girar a Calle Norte.
    for (let t = 1; t < 80; t++) {
      session.update({ ...pt(-490 + t * 11, 0), accuracy: 5, heading: 90, speed: 11, time: t * 1000 });
      await tick();
    }
    expect(said.filter((s) => s === "Recalculando").length).toBeGreaterThanOrEqual(1);
    expect(session.getState().phase).toBe("driving");
    expect(session.getState().rerouting).toBe(false);
    // La nueva ruta sale de donde está ahora (pasado el cruce), no del principio.
    expect(session.getState().route!.coords[0][1]).toBeGreaterThan(pt(0, 0).lng);
  });

  it("sin camino lo dice y deja reintentar", async () => {
    const session = new NavSession(async () => null, () => {});
    session.setTarget({ key: "x", location: pt(0, 0) });
    session.update({ ...pt(-490, 0), accuracy: 5, heading: null, speed: null, time: 0 });
    await tick();
    expect(session.getState().phase).toBe("no-route");
    expect(session.getState().error).toMatch(/No hay camino/);
  });
});

describe("varias entregas en la misma calle", () => {
  it("va al portal al que antes se llega", async () => {
    const session = new NavSession(routeFn, () => {});
    // El destino "principal" está al fondo de Calle Mayor; el alternativo, antes, en el camino.
    session.setTarget({ key: "g", location: pt(450, 5), alternatives: [pt(-200, 5)] });
    session.update({ ...pt(-490, 0), accuracy: 5, heading: null, speed: null, time: 0 });
    await tick();
    await tick();
    const route = session.getState().route!;
    expect(route.meters).toBeLessThan(400);
  });
});
