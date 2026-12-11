import { describe, expect, it } from "vitest";
import { mergeResults, parsePlaces } from "./online";
import type { AddressResult } from "./search";

// Forma real de la respuesta de CartoCiudad (recortada).
const sample = [
  { id: "410810000740", type: "callejero", provinceCode: "41", muni: "La Rinconada", address: "CALLE HOSPITAL (La Rinconada)", tip_via: "CALLE", lat: 0, lng: 0 },
  { id: "SEIG_C_141000547", type: "toponimo", provinceCode: "41", muni: "Sevilla", address: "HOSPITAL UNIVERSITARIO VIRGEN DEL ROCIO, Sevilla", tip_via: "Hospital general", lat: 37.35705069995055, lng: -5.979191200046676 },
  { id: "SEIG_C_141000550", type: "toponimo", provinceCode: "41", muni: "Sevilla", address: "HOSPITAL UNIVERSITARIO VIRGEN DEL ROCIO, Sevilla", tip_via: "Hospital general", lat: 37.35705069995055, lng: -5.979191200046676 },
  { id: "x1", type: "toponimo", provinceCode: "41", muni: "Castilleja de la Cuesta", address: "IKEA IBERICA, SA (Castilleja de la Cuesta)", tip_via: "Comercio", lat: 37.3822, lng: -6.0461 },
  { id: "x2", type: "toponimo", provinceCode: "21", muni: "Huelva", address: "Colegio, Huelva", tip_via: "Centro docente", lat: 37.26, lng: -6.95 },
  { id: "x3", type: "toponimo", provinceCode: "41", muni: "Sevilla", address: "Sin sitio, Sevilla", tip_via: "", lat: 0, lng: 0 },
  { id: "x4", type: "punto_recarga_electrica", provinceCode: "41", muni: "Sevilla", address: "Punto de recarga", lat: 37.4, lng: -5.95 },
];

describe("lugares de CartoCiudad", () => {
  it("se queda con topónimos de la provincia que tienen coordenadas", () => {
    const r = parsePlaces(sample);
    expect(r.map((p) => p.label)).toEqual(["Hospital Universitario Virgen del Rocio", "Ikea Iberica, Sa"]);
    expect(r[0]).toMatchObject({ kind: "place", municipality: "Sevilla", detail: "Hospital general · Sevilla", id: "cc:SEIG_C_141000547" });
    expect(r[0].location.lat).toBeCloseTo(37.35705, 5);
  });

  it("aguanta respuestas raras sin romperse", () => {
    expect(parsePlaces(null)).toEqual([]);
    expect(parsePlaces({ error: "x" })).toEqual([]);
    expect(parsePlaces([null, 3, "a", { type: "toponimo" }])).toEqual([]);
  });

  it("respeta el límite", () => {
    expect(parsePlaces(sample, 1)).toHaveLength(1);
  });
});

describe("mezcla de resultados", () => {
  const mk = (id: string): AddressResult => ({ id, label: id, detail: "", municipality: "", location: { lat: 0, lng: 0 }, kind: "address" });
  const local = [mk("l1"), mk("l2"), mk("l3")];
  const places = [mk("p1"), mk("p2")];

  it("con número de portal, primero el Catastro", () => {
    expect(mergeResults(local, places, true).map((r) => r.id)).toEqual(["l1", "l2", "l3", "p1", "p2"]);
  });

  it("sin número, el mejor local y después los lugares", () => {
    expect(mergeResults(local, places, false).map((r) => r.id)).toEqual(["l1", "p1", "p2", "l2", "l3"]);
    expect(mergeResults(local, places, false, 3).map((r) => r.id)).toEqual(["l1", "p1", "p2"]);
  });
});
