/** Hay que llevar el tirador hasta el 85 % del recorrido: un toque o medio arrastre no confirman. */
export const UMBRAL = 0.85;

/** Posición del tirador (0..1) tras mover el dedo `dx` píxeles desde `p0`, en una pista de `recorrido` píxeles. */
export const avance = (p0: number, dx: number, recorrido: number) => Math.min(1, Math.max(0, p0 + dx / Math.max(1, recorrido)));

export const confirma = (p: number) => p >= UMBRAL;

/** Teclado: flechas de cuarto en cuarto, Inicio o Escape vuelven, Fin confirma, Intro solo al final. */
export function tecla(p: number, key: string): { p: number; confirmar: boolean } | null {
  if (key === "ArrowRight" || key === "ArrowUp") return { p: Math.min(1, p + 0.25), confirmar: false };
  if (key === "ArrowLeft" || key === "ArrowDown") return { p: Math.max(0, p - 0.25), confirmar: false };
  if (key === "Home" || key === "Escape") return { p: 0, confirmar: false };
  if (key === "End" || ((key === "Enter" || key === " ") && p >= 1)) return { p: 1, confirmar: true };
  return null;
}
