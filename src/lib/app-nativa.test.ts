import { describe, expect, it } from "vitest";
import { enAppNativa } from "./app-nativa";

describe("enAppNativa", () => {
  it("reconoce la app de Android por su marca", () => {
    expect(enAppNativa("Mozilla/5.0 (Linux; Android 14; wv) Chrome/131 Mobile Safari/537.36 BananasRepartoApp")).toBe(true);
  });
  it("en el navegador normal es false", () => {
    expect(enAppNativa("Mozilla/5.0 (Linux; Android 14) Chrome/131 Mobile Safari/537.36")).toBe(false);
  });
});
