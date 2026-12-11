import { describe, expect, it } from "vitest";
import { hasArrow, maneuverArrow, pointAt, slice, splitRoute } from "./routeArt";
import type { NavStep } from "./steps";

// Ruta en L: 100 m hacia el norte y luego 100 m hacia el este (en grados "de juguete").
const route = {
  coords: [
    [0, 0],
    [1, 0],
    [1, 1],
  ] as [number, number][],
  cum: [0, 100, 200],
};

const step = (over: Partial<NavStep>): NavStep => ({ type: "turn", modifier: "right", name: "", at: 100, index: 1, ...over });

describe("routeArt", () => {
  it("interpola puntos a lo largo de la ruta", () => {
    expect(pointAt(route, 50)).toEqual([0.5, 0]);
    expect(pointAt(route, 150)).toEqual([1, 0.5]);
    expect(pointAt(route, -5)).toEqual([0, 0]);
    expect(pointAt(route, 999)).toEqual([1, 1]);
  });

  it("recorta tramos incluyendo las esquinas de dentro", () => {
    expect(slice(route, 50, 150)).toEqual([
      [0.5, 0],
      [1, 0],
      [1, 0.5],
    ]);
  });

  it("parte la ruta en lo recorrido y lo que queda", () => {
    const { done, ahead } = splitRoute(route, 150);
    expect(done.at(-1)).toEqual([1, 0.5]);
    expect(ahead[0]).toEqual([1, 0.5]);
    expect(ahead.at(-1)).toEqual([1, 1]);
    expect(splitRoute(route, 0).done).toEqual([]);
  });

  it("pone la flecha alrededor del giro y solo en giros", () => {
    const arrow = maneuverArrow(route, step({}), 30, 20)!;
    expect(arrow[0]).toEqual([0.7, 0]);
    expect(arrow).toContainEqual([1, 0]);
    expect(arrow.at(-1)).toEqual([1, 0.2]);
    expect(hasArrow(step({ type: "arrive" }))).toBe(false);
    expect(hasArrow(step({ modifier: "straight", type: "continue" }))).toBe(false);
    expect(maneuverArrow(route, step({ type: "depart" }))).toBeNull();
  });
});
