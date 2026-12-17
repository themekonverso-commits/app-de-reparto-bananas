/** La app de Android añade esta marca a su User-Agent (capacitor.config.ts › android.appendUserAgent). */
export const MARCA_APP = "BananasRepartoApp";

/** true dentro de la app instalada (Android); false en el navegador. */
export function enAppNativa(ua: string = typeof navigator === "undefined" ? "" : navigator.userAgent): boolean {
  return ua.includes(MARCA_APP);
}
