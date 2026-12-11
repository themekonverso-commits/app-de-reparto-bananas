/**
 * Lectura del texto de una foto (etiqueta de un paquete) dentro del propio teléfono.
 *
 * Usa Tesseract (tesseract.js) con los archivos servidos por la app en /ocr/: la foto no sale
 * del dispositivo. La primera vez descarga el lector y el idioma (~6 MB) y los guarda;
 * después funciona sin conexión.
 */

import type { Worker } from "tesseract.js";
import { binarize, removeNonText } from "./ocrImage.ts";

const OCR_DIR = "/ocr/";
/** Cambiar si se cambian los archivos de /ocr/, para no usar el idioma guardado antiguo. */
const CACHE_PATH = "rutavoz-ocr-v1";
/** Lado mayor de la foto que se lee: suficiente para la letra de una etiqueta y rápido en el móvil. */
const MAX_SIDE = 2200;

export type OcrMode = "clean" | "raw";
export type OcrProgress = { stage: "loading" | "reading"; progress: number };

let workerPromise: Promise<Worker> | null = null;
let onProgress: ((p: OcrProgress) => void) | null = null;

function getWorker(): Promise<Worker> {
  workerPromise ??= import("tesseract.js").then(async ({ createWorker, OEM, PSM }) => {
    const base = new URL(OCR_DIR, window.location.href).href;
    const worker = await createWorker("spa", OEM.LSTM_ONLY, {
      workerPath: `${base}worker.min.js`,
      workerBlobURL: false,
      corePath: base,
      langPath: base,
      cachePath: CACHE_PATH,
      gzip: true,
      logger: (m) => onProgress?.({ stage: m.status === "recognizing text" ? "reading" : "loading", progress: m.progress ?? 0 }),
      errorHandler: () => {},
    });
    // Las etiquetas tienen bloques sueltos (remitente, destinatario, códigos): análisis automático de la página.
    await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO, preserve_interword_spaces: "1" });
    return worker;
  });
  workerPromise.catch(() => (workerPromise = null));
  return workerPromise;
}

/** Empieza a cargar el lector (p. ej. al abrir la cámara) para que la primera foto vaya rápida. */
export function warmUpReader(): void {
  getWorker().catch(() => {});
}

/**
 * Reduce la foto de la cámara (12 MP o más) a un tamaño que el lector maneja bien.
 * "clean": además la pasa a blanco y negro y borra códigos de barras y bordes (ocrImage.ts).
 */
async function prepare(file: Blob, mode: OcrMode): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file); // respeta el giro de la foto (EXIF)
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  const w = (canvas.width = Math.round(bitmap.width * scale));
  const h = (canvas.height = Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: mode === "clean" });
  if (!ctx) throw new Error("El navegador no puede procesar la foto");
  ctx.filter = "grayscale(1)";
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  if (mode === "clean") {
    const img = ctx.getImageData(0, 0, w, h);
    const px = img.data;
    const gray = new Uint8Array(w * h);
    for (let i = 0; i < gray.length; i++) gray[i] = px[i * 4];
    const clean = removeNonText(binarize(gray, w, h), w, h);
    for (let i = 0; i < clean.length; i++) {
      px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = clean[i];
      px[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  return canvas;
}

/**
 * Texto de la foto, línea a línea. Conviene probar primero "clean" (aguanta códigos de
 * barras, sombras y fondo) y, si no sale la dirección, "raw" (letra blanca sobre color…).
 */
export async function readPhotoText(file: Blob, mode: OcrMode, progress?: (p: OcrProgress) => void): Promise<string> {
  onProgress = progress ?? null;
  try {
    const [worker, image] = await Promise.all([getWorker(), prepare(file, mode)]);
    const { data } = await worker.recognize(image);
    return data.text;
  } finally {
    onProgress = null;
  }
}
