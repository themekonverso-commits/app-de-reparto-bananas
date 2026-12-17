/**
 * Icono de tu posición en la navegación (a elegir en «Capas del mapa»): la flecha de Google
 * Maps o un vehículo visto desde arriba, del color y tamaño que quieras. Todos miran hacia
 * arriba (el rumbo) y su centro es el centro del dibujo. También la señal de radar del mapa.
 */

export type NavIcon = "mico" | "arrow" | "truck" | "van" | "car" | "moto";
export type NavIconSize = "s" | "m" | "l";
export type NavIconStyle = { icon: NavIcon; color: string; size: NavIconSize };

export const NAV_ICONS: { id: NavIcon; label: string }[] = [
  { id: "mico", label: "Mico en moto" },
  { id: "arrow", label: "Flecha" },
  { id: "truck", label: "Camión" },
  { id: "van", label: "Furgoneta" },
  { id: "car", label: "Coche" },
  { id: "moto", label: "Moto" },
];

export const NAV_ICON_COLORS: { color: string; label: string }[] = [
  { color: "#1a73e8", label: "Azul" },
  { color: "#0F6B4E", label: "Verde banana's" },
  { color: "#188038", label: "Verde" },
  { color: "#d93025", label: "Rojo" },
  { color: "#f29900", label: "Naranja" },
  { color: "#9334e6", label: "Morado" },
  { color: "#202124", label: "Negro" },
];

export const NAV_ICON_SIZES: { id: NavIconSize; label: string }[] = [
  { id: "s", label: "Pequeño" },
  { id: "m", label: "Mediano" },
  { id: "l", label: "Grande" },
];

// Por defecto, la flecha azul de las apps de navegación (el mico sigue en Capas del mapa).
export const DEFAULT_NAV_ICON: NavIconStyle = { icon: "arrow", color: "#1a73e8", size: "l" };

/** El mico de banana's en su moto, visto desde arriba (docs/icono/). Alto en px a tamaño mediano y proporción ancho/alto. */
const MICO = { alto: 60, proporcion: 107 / 192 };

const SCALE: Record<NavIconSize, number> = { s: 0.8, m: 1, l: 1.25 };
const LINE = "#1f2937";
const GLASS = "#cdeffa";
const LIGHT = "#fde68a";

/** [ancho en px a tamaño mediano, ancho del viewBox, alto del viewBox, contenido] */
const SHAPES: Record<Exclude<NavIcon, "mico">, (c: string) => [number, number, number, string]> = {
  // Flecha de navegación de Google Maps: punta azul con borde blanco.
  arrow: (c) => [32, 32, 32, `<path d="M16 2.5 27.5 28.5 16 22.6 4.5 28.5Z" fill="${c}" stroke="#fff" stroke-width="2.6" stroke-linejoin="round"/>`],
  truck: (c) => [
    24,
    36,
    56,
    `<rect x="5" y="17" width="26" height="36" rx="3.5" fill="#fff" stroke="${LINE}" stroke-width="1.6"/>
     <rect x="9" y="21" width="18" height="28" rx="2" fill="#e8edf2"/>
     <path d="M9 28h18M9 35h18M9 42h18" stroke="#cbd5e1" stroke-width="1"/>
     <rect x="3" y="10" width="3.5" height="5" rx="1.2" fill="${LINE}"/>
     <rect x="29.5" y="10" width="3.5" height="5" rx="1.2" fill="${LINE}"/>
     <rect x="6" y="2" width="24" height="17" rx="5.5" fill="${c}" stroke="${LINE}" stroke-width="1.6"/>
     <path d="M9.5 8.5Q18 4.5 26.5 8.5L25.5 13Q18 10 10.5 13Z" fill="${GLASS}"/>
     <rect x="9" y="2.8" width="4.5" height="2.2" rx="1.1" fill="${LIGHT}"/>
     <rect x="22.5" y="2.8" width="4.5" height="2.2" rx="1.1" fill="${LIGHT}"/>`,
  ],
  van: (c) => [
    21,
    30,
    52,
    `<rect x="1" y="12" width="3" height="4.5" rx="1.2" fill="${LINE}"/>
     <rect x="26" y="12" width="3" height="4.5" rx="1.2" fill="${LINE}"/>
     <rect x="3.5" y="2" width="23" height="48" rx="7" fill="${c}" stroke="${LINE}" stroke-width="1.5"/>
     <path d="M6.5 12.5Q15 8.5 23.5 12.5L22.5 18.5Q15 16 7.5 18.5Z" fill="${GLASS}"/>
     <rect x="7.5" y="21" width="15" height="25" rx="3" fill="#fff" fill-opacity=".2"/>
     <rect x="7" y="2.8" width="4" height="2" rx="1" fill="${LIGHT}"/>
     <rect x="19" y="2.8" width="4" height="2" rx="1" fill="${LIGHT}"/>`,
  ],
  car: (c) => [
    19,
    28,
    48,
    `<rect x="0.8" y="14" width="3" height="4" rx="1.2" fill="${LINE}"/>
     <rect x="24.2" y="14" width="3" height="4" rx="1.2" fill="${LINE}"/>
     <rect x="3.5" y="2" width="21" height="44" rx="9" fill="${c}" stroke="${LINE}" stroke-width="1.5"/>
     <path d="M6.5 15Q14 11 21.5 15L20 21Q14 19 8 21Z" fill="${GLASS}"/>
     <rect x="8" y="21.5" width="12" height="12" rx="2" fill="#000" fill-opacity=".13"/>
     <path d="M8 35.5Q14 37.5 20 35.5L21 40.5Q14 43 7 40.5Z" fill="${GLASS}"/>
     <rect x="7" y="3.2" width="4" height="2" rx="1" fill="${LIGHT}"/>
     <rect x="17" y="3.2" width="4" height="2" rx="1" fill="${LIGHT}"/>`,
  ],
  moto: (c) => [
    15,
    20,
    46,
    `<rect x="8" y="1" width="4" height="11" rx="2" fill="${LINE}"/>
     <rect x="8" y="34" width="4" height="11" rx="2" fill="${LINE}"/>
     <rect x="1.5" y="11" width="17" height="2.8" rx="1.4" fill="${LINE}"/>
     <ellipse cx="10" cy="24" rx="5.5" ry="13" fill="${c}" stroke="${LINE}" stroke-width="1.4"/>
     <ellipse cx="10" cy="28" rx="3" ry="6" fill="${LINE}" fill-opacity=".75"/>
     <circle cx="10" cy="11.5" r="1.6" fill="${LIGHT}"/>`,
  ],
};

/** SVG del icono, listo para meter en un elemento del mapa. */
export function navIconSvg(style: NavIconStyle, label = "Tu posición"): string {
  if (style.icon === "mico") {
    const alto = Math.round(MICO.alto * (SCALE[style.size] ?? 1));
    const ancho = Math.round(alto * MICO.proporcion);
    // La sombra va en el propio dibujo para que gire con él.
    return `<img src="/marca/mico-moto-96.webp" srcset="/marca/mico-moto-96.webp 1x, /marca/mico-moto-192.webp 2x" width="${ancho}" height="${alto}" alt="${label}" draggable="false" style="display:block;filter:drop-shadow(0 2px 3px rgba(0,0,0,.45))">`;
  }
  const shape = SHAPES[style.icon] ?? SHAPES.arrow;
  const [w, vw, vh, body] = shape(style.color);
  const width = Math.round(w * (SCALE[style.size] ?? 1));
  const height = Math.round((width * vh) / vw);
  return `<svg width="${width}" height="${height}" viewBox="0 0 ${vw} ${vh}" role="img" aria-label="${label}" style="display:block">${body}</svg>`;
}

/** Señal de radar para el mapa: cuadro rojo con una cámara y, si se sabe, el límite. */
export function radarElement(max: number | null): HTMLElement {
  const el = document.createElement("div");
  el.setAttribute("aria-label", max ? `Radar, límite ${max}` : "Radar");
  el.style.cssText = "display:flex;align-items:center;gap:3px;padding:3px 5px 3px 3px;border-radius:9px;background:#fff;border:2px solid #d93025;box-shadow:0 1px 3px rgba(0,0,0,.35);font:700 12px system-ui,sans-serif;color:#202124";
  el.innerHTML = `<span style="display:flex;width:20px;height:20px;border-radius:6px;background:#d93025;align-items:center;justify-content:center"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M16.75 12h3.63a1 1 0 0 1 .78 1.63L18 17.5"/><path d="M5 5l11.2 4.48a1 1 0 0 1 .56 1.3l-1.3 3.25a1 1 0 0 1-1.3.56L3 10.1"/><path d="M3 15v6"/><path d="M3 18h5"/></svg></span>${max ? String(max) : ""}`;
  return el;
}

/**
 * Otra parada de la ruta que queda cerca mientras se navega: círculo con su número de orden.
 * La elegida (la que se está viendo en el panel) va más grande y en oscuro; la ya hecha, en gris.
 */
export function stopPinElement(label: string, opts: { selected?: boolean; done?: boolean } = {}): HTMLElement {
  const el = document.createElement("button");
  el.type = "button";
  el.setAttribute("aria-label", `Parada ${label}`);
  const size = opts.selected ? 38 : 30;
  const bg = opts.selected ? "#0B2E22" : opts.done ? "#9aa0a6" : "#0F6B4E";
  // El botón es más grande que el círculo: así es fácil de tocar con el dedo.
  el.style.cssText = `display:flex;align-items:center;justify-content:center;width:${size + 14}px;height:${size + 14}px;padding:0;border:0;background:transparent;cursor:pointer`;
  const dot = document.createElement("span");
  dot.style.cssText = `display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:50%;background:${bg};border:${opts.selected ? 3 : 2}px solid #fff;color:#fff;font:700 ${opts.selected ? 15 : 13}px system-ui,sans-serif;box-shadow:0 1px 4px rgba(0,0,0,.4)`;
  dot.textContent = label;
  el.appendChild(dot);
  return el;
}
