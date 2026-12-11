import { UNREACHABLE_SECONDS, type LatLng, type Matrix } from "./types";

/**
 * Construcción de la matriz de tiempos troceada en bloques de orígenes × destinos.
 *
 * Sirve para proveedores que calculan por partes (p. ej. un servicio en línea con límite
 * de elementos por petición). El motor propio (graph/) calcula la matriz entera de una vez.
 */
export const MATRIX_BLOCK = 25;

export type MatrixBlock = { origins: number[]; destinations: number[] };

export type MatrixElement = {
  /** Índices relativos al bloque. */
  originIndex: number;
  destinationIndex: number;
  /** null si no hay ruta. */
  durationSeconds: number | null;
};

export type FetchBlock = (origins: LatLng[], destinations: LatLng[]) => Promise<MatrixElement[]>;

export function planMatrixBlocks(n: number, block = MATRIX_BLOCK): MatrixBlock[] {
  const ranges: number[][] = [];
  for (let i = 0; i < n; i += block) {
    ranges.push(Array.from({ length: Math.min(block, n - i) }, (_, k) => i + k));
  }
  const blocks: MatrixBlock[] = [];
  for (const origins of ranges) for (const destinations of ranges) blocks.push({ origins, destinations });
  return blocks;
}

export type MatrixResult = {
  matrix: Matrix;
  unreachablePairs: number;
  /** Metros de cada punto a la calle más cercana (null = fuera de la zona del mapa), si el proveedor lo sabe. */
  snapMeters?: (number | null)[];
};

export async function buildMatrix(points: LatLng[], fetchBlock: FetchBlock): Promise<MatrixResult> {
  const n = points.length;
  const matrix: Matrix = Array.from({ length: n }, () => Array<number>(n).fill(Number.NaN));

  // En secuencia, no en paralelo, para no disparar el límite por minuto de golpe.
  for (const { origins, destinations } of planMatrixBlocks(n)) {
    const elements = await fetchBlock(
      origins.map((i) => points[i]),
      destinations.map((i) => points[i]),
    );
    for (const el of elements) {
      const o = origins[el.originIndex];
      const d = destinations[el.destinationIndex];
      if (o === undefined || d === undefined) continue;
      matrix[o][d] = el.durationSeconds ?? UNREACHABLE_SECONDS;
    }
  }

  let unreachablePairs = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) {
        matrix[i][j] = 0;
      } else if (Number.isNaN(matrix[i][j]) || matrix[i][j] >= UNREACHABLE_SECONDS) {
        matrix[i][j] = UNREACHABLE_SECONDS;
        unreachablePairs++;
      }
    }
  }
  return { matrix, unreachablePairs };
}
