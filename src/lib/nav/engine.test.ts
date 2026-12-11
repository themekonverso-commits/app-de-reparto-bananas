import { describe, expect, it } from "vitest";
import { RoadRouter } from "../graph/router";
import { makeGraph } from "../graph/test-graph";
import { NavTracker, type NavProgress } from "./engine";
import { seededRandom, simulatedFix } from "./simulate";
import { buildRoute } from "./steps";

// Calle Mayor de oeste a este (1 km) y Calle Norte que sube 600 m desde la mitad; otra al sur.
const O = { lat: 37.39, lng: -5.99 };
const at = (x: number, y: number): [number, number] => [O.lat + y / 111_000, O.lng + x / (111_000 * Math.cos((O.lat * Math.PI) / 180))];
const pt = (x: number, y: number) => ({ lat: at(x, y)[0], lng: at(x, y)[1] });
const router = new RoadRouter(
  makeGraph(
    [at(-500, 0), at(0, 0), at(500, 0), at(0, 600), at(0, -500)],
    [
      [0, 1, 450, 450, [], "Calle Mayor"], // 45 s para 500 m (40 km/h)
      [1, 2, 450, 450, [], "Calle Mayor"],
      [1, 3, 540, 540, [], "Calle Norte"],
      [1, 4, 450, 450, [], "Calle Sur"],
    ],
  ),
);
const dest = pt(10, 580); // portal a la derecha de Calle Norte, casi al final
const route = buildRoute(router.path(router.snap(pt(-490, 0))!, router.snap(dest)!)!, dest);

/** Conduce la ruta entera con un GPS que se equivoca hasta `noise` metros. */
function drive(noise: number) {
  const tracker = new NavTracker(route);
  const random = seededRandom(7);
  const log: { t: number; p: NavProgress }[] = [];
  for (let t = 0; t <= route.seconds + 10; t++) {
    log.push({ t, p: tracker.update(simulatedFix(route, t, { noiseM: noise, random })) });
  }
  return log;
}

describe("seguimiento de la ruta", () => {
  it("la ruta tiene un giro a la izquierda y la llegada", () => {
    expect(route.steps.map((s) => s.type)).toEqual(["depart", "turn", "arrive"]);
    expect(route.steps[1]).toMatchObject({ modifier: "left", name: "Calle Norte" });
  });

  it("anuncia en orden: salida, aviso previo, giro y llegada", () => {
    const said = drive(0)
      .filter((x) => x.p.speak)
      .map((x) => x.p.speak);
    expect(said).toEqual([
      "Dirígete por Calle Mayor",
      "En 300 metros, gira a la izquierda por Calle Norte",
      "Gira a la izquierda por Calle Norte",
      "Tu destino está a 300 metros, a tu derecha",
      "Has llegado. El destino está a tu derecha",
    ]);
  });

  it("con un GPS que se desvía 12 m no se cree fuera de ruta y llega", () => {
    const log = drive(12);
    expect(log.some((x) => x.p.offRoute)).toBe(false);
    expect(log.at(-1)!.p.arrived).toBe(true);
    // Lo recorrido nunca va hacia atrás más de lo que se tolera.
    for (let i = 1; i < log.length; i++) expect(log[i].p.along).toBeGreaterThanOrEqual(log[i - 1].p.along - 30);
  });

  it("tiempo y distancia restantes bajan hasta cero", () => {
    const log = drive(0);
    expect(log[0].p.remainingMeters).toBeCloseTo(route.meters, -1);
    expect(log[0].p.remainingSeconds).toBeCloseTo(route.seconds, 0);
    expect(log.at(-1)!.p.remainingMeters).toBeLessThan(1);
    expect(log.at(-1)!.p.street).toBe("Calle Norte");
  });

  it("si sigue recto en vez de girar, pide recalcular", () => {
    const tracker = new NavTracker(route);
    // Llega al cruce (x=0) a los ~44 s y sigue hacia el este por Calle Mayor.
    let off: number | null = null;
    for (let t = 0; t < 120 && off === null; t++) {
      const x = -490 + t * 11.1; // 40 km/h
      const p = pt(x, 0);
      const r = tracker.update({ ...p, accuracy: 8, heading: 90, speed: 11.1, time: t * 1000 });
      if (r.offRoute) off = x;
    }
    expect(off).not.toBeNull();
    expect(off!).toBeGreaterThan(30); // no antes de pasarse del cruce
    expect(off!).toBeLessThan(120); // pero enseguida
  });

  it("una posición imprecisa (150 m) no provoca recalcular", () => {
    const tracker = new NavTracker(route);
    tracker.update({ ...pt(-490, 0), accuracy: 8, heading: 90, speed: 10, time: 0 });
    for (let t = 1; t < 6; t++) {
      const r = tracker.update({ ...pt(-400, 120), accuracy: 150, heading: null, speed: null, time: t * 1000 });
      expect(r.offRoute).toBe(false);
    }
  });
});

describe("reanudar la simulación", () => {
  it("el tiempo a una distancia y la posición a ese tiempo coinciden", async () => {
    const { timeAtDistance } = await import("./simulate");
    for (const along of [0, 100, 499, 700, route.meters]) {
      const t = timeAtDistance(route, along);
      const fix = simulatedFix(route, t);
      const p = new NavTracker(route).update(fix);
      expect(Math.abs(p.along - along)).toBeLessThan(15); // junto a un cruce puede encajar en el tramo de al lado
    }
  });
});
