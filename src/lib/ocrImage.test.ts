import { describe, expect, it } from "vitest";
import { binarize, removeNonText } from "./ocrImage";

const W = 300;
const H = 200;

function canvas(bg: number) {
  const g = new Uint8Array(W * H).fill(bg);
  const rect = (x: number, y: number, w: number, h: number, v: number) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) g[j * W + i] = v;
  };
  return { g, rect };
}
const inkAt = (img: Uint8Array, x: number, y: number) => img[y * W + x] === 0;

describe("limpieza de la foto", () => {
  it("la sombra y el fondo liso quedan en blanco; la letra, en negro", () => {
    const { g, rect } = canvas(230);
    rect(0, 0, 150, H, 120); // media foto en sombra
    rect(20, 50, 4, 14, 40); // "letra" en la sombra
    rect(200, 50, 4, 14, 40); // "letra" al sol
    const bin = binarize(g, W, H);
    expect(inkAt(bin, 21, 55)).toBe(true);
    expect(inkAt(bin, 201, 55)).toBe(true);
    expect(inkAt(bin, 80, 150)).toBe(false); // sombra lisa
    expect(inkAt(bin, 250, 150)).toBe(false); // papel
  });

  it("borra las barras del código y deja las letras", () => {
    const { g, rect } = canvas(240);
    // una línea de "letras" de 14 px
    for (let i = 0; i < 12; i++) rect(20 + i * 10, 30, 5, 14, 30);
    // código de barras de 90 px de alto
    for (let i = 0; i < 15; i++) rect(150 + i * 7, 80, 3, 90, 30);
    const clean = removeNonText(binarize(g, W, H), W, H);
    expect(inkAt(clean, 22, 36)).toBe(true);
    expect(inkAt(clean, 151, 120)).toBe(false);
  });
});
