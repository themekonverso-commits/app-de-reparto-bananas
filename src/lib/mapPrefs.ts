/**
 * Cómo se ve el mapa (como el botón de capas de Google Maps): tipo de mapa, vista 2D/3D,
 * tráfico y modo noche. Se guarda en el teléfono.
 */

import { useEffect, useMemo, useState } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { DEFAULT_NAV_ICON, type NavIcon, type NavIconSize, type NavIconStyle } from "./nav/navIcons";
import type { TravelMode } from "./types";

export type MapType = "roadmap" | "hybrid" | "terrain";
/** 3d: inclinado con edificios y girando con la marcha; 2d: plano girando; north: plano con el norte arriba. */
export type MapView = "3d" | "2d" | "north";
export type MapTheme = "auto" | "light" | "dark";

type Prefs = {
  type: MapType;
  view: MapView;
  traffic: boolean;
  theme: MapTheme;
  /** Icono de tu posición al navegar (flecha o vehículo), su color y tamaño. */
  icon: NavIcon;
  iconColor: string;
  iconSize: NavIconSize;
  /** Cómo se va al navegar: en coche o moto, en bici o patín, o a pie. */
  mode: TravelMode;
  set(p: Partial<Pick<Prefs, "type" | "view" | "traffic" | "theme" | "icon" | "iconColor" | "iconSize" | "mode">>): void;
};

export const useMapPrefs = create<Prefs>()(
  persist(
    (set) => ({
      type: "roadmap",
      view: "3d",
      traffic: false,
      theme: "auto",
      icon: DEFAULT_NAV_ICON.icon,
      iconColor: DEFAULT_NAV_ICON.color,
      iconSize: DEFAULT_NAV_ICON.size,
      mode: "car",
      set: (p) => set(p),
    }),
    {
      name: "reparto-map",
      version: 3,
      storage: createJSONStorage(() => localStorage),
      // v3: el mico de banana's en su moto pasa a ser el marcador por defecto, también en los móviles que
      // tenían guardada la flecha de antes (se puede volver a cambiar en «Capas del mapa»).
      migrate: (guardado, version) => {
        const p = (guardado ?? {}) as Partial<Prefs>;
        return (version < 3 ? { ...p, icon: "mico" } : p) as Prefs;
      },
    },
  ),
);

/** Modo noche efectivo: en «auto», de 20:30 a 7:30. */
export function isDark(theme: MapTheme, now = new Date()): boolean {
  if (theme !== "auto") return theme === "dark";
  const m = now.getHours() * 60 + now.getMinutes();
  return m >= 20 * 60 + 30 || m < 7 * 60 + 30;
}

/** Inclinación de la cámara para cada vista. */
export const tiltFor = (view: MapView) => (view === "3d" ? 55 : 0);

/** Modo noche efectivo, revisado cada minuto (para el automático). */
export function useIsDark(): boolean {
  const theme = useMapPrefs((s) => s.theme);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (theme !== "auto") return;
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, [theme]);
  return isDark(theme, now);
}

/** Estilo elegido para el icono de tu posición (el mismo objeto mientras no cambie). */
export function useNavIconStyle(): NavIconStyle {
  const icon = useMapPrefs((s) => s.icon);
  const color = useMapPrefs((s) => s.iconColor);
  const size = useMapPrefs((s) => s.iconSize);
  return useMemo(() => ({ icon, color, size }), [icon, color, size]);
}
