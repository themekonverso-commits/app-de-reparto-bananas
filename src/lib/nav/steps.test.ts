import { describe, expect, it } from "vitest";
import { FLAG_ROUNDABOUT, NO_ACCESS } from "../graph/format";
import { RoadRouter } from "../graph/router";
import { makeGraph } from "../graph/test-graph";
import { buildRoute, formatDistance, spokenStep, stepText, type NavStep } from "./steps";

const X = NO_ACCESS;
const RES = 11; // residential
const RB = RES | FLAG_ROUNDABOUT;
const PRIMARY = 4;
const MOTORWAY = 0;
const MOTORWAY_LINK = 1;

// Cuadrícula en metros alrededor de un punto de Sevilla: (x hacia el este, y hacia el norte).
const O = { lat: 37.39, lng: -5.99 };
const at = (x: number, y: number): [number, number] => [O.lat + y / 111_000, O.lng + x / (111_000 * Math.cos((O.lat * Math.PI) / 180))];
const pt = (x: number, y: number) => {
  const [lat, lng] = at(x, y);
  return { lat, lng };
};

function route(router: RoadRouter, from: { lat: number; lng: number }, to: { lat: number; lng: number }) {
  const path = router.path(router.snap(from)!, router.snap(to)!);
  expect(path).not.toBeNull();
  return buildRoute(path!, to);
}
const kinds = (steps: NavStep[]) => steps.map((s) => `${s.type}:${s.modifier}${s.exit ? `#${s.exit}` : ""}:${s.name}`);

describe("indicaciones en un cruce", () => {
  //            N (0,200)
  //            │ Calle Norte
  // W ──────── C ──────── E      Calle Mayor (sigue con el mismo nombre)
  // (-200,0)   │ Calle Sur  (200,0)
  //            S (0,-200)
  const cross = new RoadRouter(
    makeGraph(
      [at(-200, 0), at(0, 0), at(200, 0), at(0, 200), at(0, -200)],
      [
        [0, 1, 200, 200, [], "Calle Mayor"],
        [1, 2, 200, 200, [], "Calle Mayor"],
        [1, 3, 200, 200, [], "Calle Norte"],
        [1, 4, 200, 200, [], "Calle Sur"],
      ],
    ),
  );

  it("seguir recto por la misma calle no necesita indicación", () => {
    const r = route(cross, pt(-190, 0), pt(190, 0));
    expect(kinds(r.steps)).toEqual(["depart:straight:Calle Mayor", "arrive:straight:"]);
    expect(r.meters).toBeCloseTo(380, -1);
  });

  it("gira a la izquierda yendo hacia el este y subiendo al norte", () => {
    const r = route(cross, pt(-190, 0), pt(0, 190));
    expect(kinds(r.steps)).toEqual(["depart:straight:Calle Mayor", "turn:left:Calle Norte", "arrive:straight:"]);
    expect(r.steps[1].at).toBeCloseTo(190, -1);
    expect(stepText(r.steps[1])).toBe("Gira a la izquierda por Calle Norte");
  });

  it("gira a la derecha hacia el sur", () => {
    const r = route(cross, pt(-190, 0), pt(0, -190));
    expect(r.steps[1]).toMatchObject({ type: "turn", modifier: "right", name: "Calle Sur" });
  });

  it("dice en qué lado está el destino", () => {
    // El portal está 15 m al sur de Calle Mayor: yendo hacia el este, queda a la derecha.
    const r = route(cross, pt(-190, 0), pt(100, -15));
    expect(r.steps.at(-1)).toMatchObject({ type: "arrive", side: "right" });
    expect(stepText(r.steps.at(-1)!)).toBe("Has llegado. El destino está a tu derecha");
    const l = route(cross, pt(-190, 0), pt(100, 15));
    expect(l.steps.at(-1)?.side).toBe("left");
  });

  it("el tiempo acumulado crece hasta el total", () => {
    const r = route(cross, pt(-190, 0), pt(0, 190));
    expect(r.time[0]).toBe(0);
    expect(r.time.at(-1)).toBeCloseTo(r.seconds, 5);
    for (let i = 1; i < r.time.length; i++) expect(r.time[i]).toBeGreaterThanOrEqual(r.time[i - 1]);
  });
});

describe("rotondas", () => {
  // Rotonda de 30 m de radio con cuatro brazos; se circula en sentido antihorario (S→E→N→O).
  const R = 30;
  const L = 200;
  const roundabout = new RoadRouter(
    makeGraph(
      [at(0, -R), at(R, 0), at(0, R), at(-R, 0), at(0, -L), at(L, 0), at(0, L), at(-L, 0)],
      [
        [0, 1, 50, X, [at(R * 0.7, -R * 0.7)], "", RB],
        [1, 2, 50, X, [at(R * 0.7, R * 0.7)], "", RB],
        [2, 3, 50, X, [at(-R * 0.7, R * 0.7)], "", RB],
        [3, 0, 50, X, [at(-R * 0.7, -R * 0.7)], "", RB],
        [4, 0, 200, 200, [], "Avenida Sur", PRIMARY],
        [1, 5, 200, 200, [], "Avenida Este", PRIMARY],
        [2, 6, 200, 200, [], "Avenida Norte", PRIMARY],
        [3, 7, 200, 200, [], "Avenida Oeste", PRIMARY],
      ],
    ),
  );

  it("cuenta las salidas: entrando por el sur, el oeste es la tercera", () => {
    const r = route(roundabout, pt(0, -L + 10), pt(-L + 10, 0));
    expect(kinds(r.steps)).toEqual(["depart:straight:Avenida Sur", "roundabout:straight#3:Avenida Oeste", "arrive:straight:"]);
    expect(spokenStep(r.steps[1], 200)).toBe("En 200 metros, en la rotonda, toma la tercera salida hacia Avenida Oeste");
    expect(stepText(r.steps[1])).toBe("En la rotonda, toma la 3.ª salida hacia Avenida Oeste");
  });

  it("la primera salida a la derecha", () => {
    const r = route(roundabout, pt(0, -L + 10), pt(L - 10, 0));
    expect(r.steps[1]).toMatchObject({ type: "roundabout", exit: 1, name: "Avenida Este" });
  });
});

describe("bifurcaciones y autovías", () => {
  // La autovía sigue al noreste; la salida se separa hacia el este.
  //              ↗ A-4 (300, 400)
  // (0,0) ── J ─┤
  //              ↘ salida (300, 100)
  const highway = new RoadRouter(
    makeGraph(
      [at(0, 0), at(0, 200), at(150, 450), at(250, 300), at(400, 300)],
      [
        [0, 1, 100, X, [], "A-4", MOTORWAY],
        [1, 2, 100, X, [], "A-4", MOTORWAY],
        [1, 3, 100, X, [], "", MOTORWAY_LINK],
        [3, 4, 100, 100, [], "Calle Industria", RES],
      ],
    ),
  );

  it("seguir por la autovía no se anuncia; la salida sí", () => {
    const stay = route(highway, pt(0, 10), pt(140, 430));
    expect(kinds(stay.steps)).toEqual(["depart:straight:A-4", "arrive:straight:"]);
    const exit = route(highway, pt(0, 10), pt(390, 300));
    expect(exit.steps[1]).toMatchObject({ type: "exit", modifier: "keep-right" });
    expect(stepText(exit.steps[1])).toBe("Toma la salida");
  });
});

describe("distancias", () => {
  it("redondea como un navegador", () => {
    expect(formatDistance(37)).toBe("40 m");
    expect(formatDistance(4)).toBe("10 m");
    expect(formatDistance(312)).toBe("300 m");
    expect(formatDistance(1540)).toBe("1,5 km");
    expect(formatDistance(23_400)).toBe("23 km");
  });
});
