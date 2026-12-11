/**
 * Limpieza de la foto de una etiqueta antes de leerla.
 *
 * El lector (Tesseract) se pierde con fotos reales: sombras, fondo oscuro alrededor de la
 * etiqueta y, sobre todo, códigos de barras, que en una foto algo torcida y borrosa le hacen
 * no encontrar ningún texto. Aquí:
 * 1. blanco y negro adaptativo (Sauvola): cada píxel se compara con su entorno, así que las
 *    sombras y el fondo liso quedan en blanco y la letra en negro;
 * 2. se borran las manchas que no pueden ser letras: las mucho más altas que la letra típica
 *    (barras del código, bordes, logotipos grandes) y las líneas largas.
 */

/** Gris (0-255) a blanco y negro: 0 = tinta, 255 = papel. */
export function binarize(gray: Uint8Array, w: number, h: number, win = Math.max(15, Math.round(Math.min(w, h) / 40) | 1), k = 0.34): Uint8Array {
  const W = w + 1;
  const sum = new Float64Array(W * (h + 1));
  const sq = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y++) {
    let s = 0;
    let s2 = 0;
    for (let x = 0; x < w; x++) {
      const v = gray[y * w + x];
      s += v;
      s2 += v * v;
      sum[(y + 1) * W + x + 1] = sum[y * W + x + 1] + s;
      sq[(y + 1) * W + x + 1] = sq[y * W + x + 1] + s2;
    }
  }
  const out = new Uint8Array(w * h);
  const r = win >> 1;
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w, x + r + 1);
      const n = (y1 - y0) * (x1 - x0);
      const s = sum[y1 * W + x1] - sum[y0 * W + x1] - sum[y1 * W + x0] + sum[y0 * W + x0];
      const s2 = sq[y1 * W + x1] - sq[y0 * W + x1] - sq[y1 * W + x0] + sq[y0 * W + x0];
      const m = s / n;
      const sd = Math.sqrt(Math.max(0, s2 / n - m * m));
      // Zonas lisas (sd pequeña) quedan blancas; además se exige algo de contraste real.
      out[y * w + x] = gray[y * w + x] < m * (1 + k * (sd / 128 - 1)) && sd > 8 ? 0 : 255;
    }
  }
  return out;
}

interface Blob {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  pixels: number;
}

/** Manchas de tinta conectadas (8 vecinos). `label[i]` = índice de mancha + 1. */
function components(ink: Uint8Array, w: number, h: number): { label: Int32Array; blobs: Blob[] } {
  const label = new Int32Array(w * h);
  const blobs: Blob[] = [];
  const stack = new Int32Array(w * h);
  for (let start = 0; start < w * h; start++) {
    if (ink[start] !== 0 || label[start] !== 0) continue;
    const id = blobs.length + 1;
    const b: Blob = { x0: w, y0: h, x1: 0, y1: 0, pixels: 0 };
    let top = 0;
    stack[top++] = start;
    label[start] = id;
    while (top > 0) {
      const i = stack[--top];
      const x = i % w;
      const y = (i - x) / w;
      b.pixels++;
      if (x < b.x0) b.x0 = x;
      if (x > b.x1) b.x1 = x;
      if (y < b.y0) b.y0 = y;
      if (y > b.y1) b.y1 = y;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= w) continue;
          const j = ny * w + nx;
          if (ink[j] === 0 && label[j] === 0) {
            label[j] = id;
            stack[top++] = j;
          }
        }
      }
    }
    blobs.push(b);
  }
  return { label, blobs };
}

/** Borra lo que no puede ser letra. Devuelve una imagen nueva (0 = tinta, 255 = papel). */
export function removeNonText(ink: Uint8Array, w: number, h: number): Uint8Array {
  const { label, blobs } = components(ink, w, h);
  // Altura típica de una letra: mediana de las manchas de tamaño razonable.
  const heights = blobs
    .filter((b) => b.pixels >= 12 && b.y1 - b.y0 + 1 >= 6 && b.y1 - b.y0 + 1 < h * 0.08)
    .map((b) => b.y1 - b.y0 + 1)
    .sort((a, b) => a - b);
  const typical = heights.length ? heights[heights.length >> 1] : h * 0.02;
  const maxH = Math.max(typical * 3, 12);
  const remove = blobs.map((b) => {
    const bh = b.y1 - b.y0 + 1;
    const bw = b.x1 - b.x0 + 1;
    if (bh > maxH) return true; // barras, bordes verticales, logotipos
    if (bw > w * 0.35 && bh < typical * 0.6) return true; // líneas horizontales largas
    return b.pixels < 3; // motas
  });
  const out = new Uint8Array(w * h).fill(255);
  for (let i = 0; i < w * h; i++) {
    const id = label[i];
    if (id !== 0 && !remove[id - 1]) out[i] = 0;
  }
  return out;
}
