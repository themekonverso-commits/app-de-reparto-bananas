import { describe, expect, it } from "vitest";
import { annotateRoute, decodeSpeedFile, limitAt, nextRadar, radarWarning, type SpeedFile } from "./speedData";

// Calle recta hacia el este en Sevilla (37.4, -6.0), unos 880 m, de 50 km/h, y luego otra de 30.
const lat = 37.4;
const E = 1e5;
const file: SpeedFile = {
  radars: [
    [lat * E, -5.995 * E, 90, 50], // controla a los que van hacia el este
    [lat * E, -5.994 * E, 270, 50], // controla a los que van hacia el oeste: no nos afecta
    [(lat + 0.0001) * E, -5.993 * E, -1, 0], // sin sentido conocido, a ~11 m de la calle
  ],
  ways: [
    [50, lat * E, -6.0 * E, 0, 500, 0, 500],
    [30, lat * E, -5.99 * E, 0, 1000],
  ],
};

const coords: [number, number][] = [
  [lat, -6.0],
  [lat, -5.995],
  [lat, -5.99],
  [lat, -5.98],
];
const cum = [0, 442, 884, 1768];
const route = { coords, cum };

describe("speedData", () => {
  const data = decodeSpeedFile(file);
  const speed = annotateRoute(route, data);

  it("asigna a cada tramo el límite de su calle", () => {
    expect(speed.limits).toEqual([50, 50, 30]);
    expect(limitAt(route, speed, 100)).toBe(50);
    expect(limitAt(route, speed, 1000)).toBe(30);
  });

  it("apunta solo los radares de nuestro sentido, en orden", () => {
    expect(speed.radars.map((r) => Math.round(r.along))).toEqual([442, 619]);
    expect(speed.radars[0].max).toBe(50);
    expect(speed.radars[1].max).toBeNull();
  });

  it("avisa del próximo radar por delante", () => {
    expect(nextRadar(speed, 100)?.distance).toBeCloseTo(342, 0);
    expect(nextRadar(speed, 500)?.along).toBeCloseTo(619, 0);
    expect(nextRadar(speed, 700)).toBeNull();
    expect(nextRadar(speed, 0, 200)).toBeNull();
  });
});

describe("avisos de radar", () => {
  it("avisa a 500 m y otra vez a 200 m", () => {
    expect(radarWarning(800)).toBeNull();
    expect(radarWarning(501)).toBeNull();
    expect(radarWarning(500)).toBe(500);
    expect(radarWarning(201)).toBe(500);
    expect(radarWarning(200)).toBe(200);
    expect(radarWarning(10)).toBe(200);
  });
});
