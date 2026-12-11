"use client";

import { Box, Compass, Map as MapIcon, Moon, Mountain, Navigation2, Satellite, Sun, SunMoon, TrafficCone, X } from "lucide-react";
import { useEffect } from "react";
import { useMapPrefs, type MapTheme, type MapType, type MapView } from "@/lib/mapPrefs";
import { NAV_ICON_COLORS, NAV_ICON_SIZES, NAV_ICONS, navIconSvg } from "@/lib/nav/navIcons";

/** Panel de capas: tipo de mapa, vista (3D, 2D, norte arriba), icono de tu posición, tráfico y modo noche. */
export default function MapLayersSheet({ onClose, navigation = false, offline = false }: { onClose(): void; navigation?: boolean; offline?: boolean }) {
  const prefs = useMapPrefs();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/30" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Capas del mapa"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white px-4 pt-3 pb-[max(env(safe-area-inset-bottom),1rem)] text-neutral-900 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Capas del mapa</h2>
          <button onClick={onClose} aria-label="Cerrar" className="rounded-full p-2 text-neutral-600 hover:bg-neutral-100">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        {offline && (
          <p className="mt-1 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Sin conexión se usa el mapa guardado de Sevilla: solo cambian la vista 2D/3D y el norte arriba.
          </p>
        )}

        <Section title="Tipo de mapa">
          {(
            [
              ["roadmap", "Predeterminado", <MapIcon key="m" className="h-6 w-6" aria-hidden />],
              ["hybrid", "Satélite", <Satellite key="s" className="h-6 w-6" aria-hidden />],
              ["terrain", "Relieve", <Mountain key="t" className="h-6 w-6" aria-hidden />],
            ] as [MapType, string, React.ReactNode][]
          ).map(([v, label, icon]) => (
            <Choice key={v} on={prefs.type === v} onClick={() => prefs.set({ type: v })} label={label} icon={icon} disabled={offline} />
          ))}
        </Section>
        {prefs.type !== "roadmap" && navigation && (
          <p className="mt-1 text-xs text-neutral-500">En satélite y relieve el mapa no se inclina ni gira (lo hace tu icono).</p>
        )}

        {navigation && (
          <Section title="Vista">
            {(
              [
                ["3d", "3D", <Box key="3" className="h-6 w-6" aria-hidden />],
                ["2d", "2D", <Navigation2 key="2" className="h-6 w-6" aria-hidden />],
                ["north", "Norte arriba", <Compass key="n" className="h-6 w-6" aria-hidden />],
              ] as [MapView, string, React.ReactNode][]
            ).map(([v, label, icon]) => (
              <Choice key={v} on={prefs.view === v} onClick={() => prefs.set({ view: v })} label={label} icon={icon} />
            ))}
          </Section>
        )}

        <h3 className="mt-4 text-sm font-semibold text-neutral-600">Icono de navegación</h3>
        <div className="mt-2 grid grid-cols-5 gap-1.5">
          {NAV_ICONS.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => prefs.set({ icon: id })}
              aria-pressed={prefs.icon === id}
              className={`flex flex-col items-center gap-1 rounded-2xl border-2 px-1 py-2 text-xs font-medium ${
                prefs.icon === id ? "border-[#1a73e8] bg-[#e8f0fe] text-[#1a73e8]" : "border-neutral-200 text-neutral-700"
              }`}
            >
              <span
                className="flex h-10 items-center justify-center drop-shadow-[0_1px_1px_rgba(0,0,0,.3)]"
                aria-hidden
                dangerouslySetInnerHTML={{ __html: navIconSvg({ icon: id, color: prefs.iconColor, size: "s" }, "") }}
              />
              {label}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Color del icono">
          {NAV_ICON_COLORS.map(({ color, label }) => (
            <button
              key={color}
              onClick={() => prefs.set({ iconColor: color })}
              aria-label={label}
              aria-pressed={prefs.iconColor === color}
              title={label}
              style={{ background: color }}
              className={`h-8 w-8 rounded-full border-2 border-white shadow ring-2 ${prefs.iconColor === color ? "ring-[#1a73e8]" : "ring-transparent"}`}
            />
          ))}
        </div>
        <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-neutral-100 p-1" role="group" aria-label="Tamaño del icono">
          {NAV_ICON_SIZES.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => prefs.set({ iconSize: id })}
              aria-pressed={prefs.iconSize === id}
              className={`rounded-lg py-1.5 text-sm font-medium ${prefs.iconSize === id ? "bg-white text-[#1a73e8] shadow" : "text-neutral-600"}`}
            >
              {label}
            </button>
          ))}
        </div>

        <Section title="Modo del mapa">
          {(
            [
              ["auto", "Automático", <SunMoon key="a" className="h-6 w-6" aria-hidden />],
              ["light", "Día", <Sun key="d" className="h-6 w-6" aria-hidden />],
              ["dark", "Noche", <Moon key="n" className="h-6 w-6" aria-hidden />],
            ] as [MapTheme, string, React.ReactNode][]
          ).map(([v, label, icon]) => (
            <Choice key={v} on={prefs.theme === v} onClick={() => prefs.set({ theme: v })} label={label} icon={icon} disabled={offline} />
          ))}
        </Section>

        <h3 className="mt-4 text-sm font-semibold text-neutral-600">Detalles</h3>
        <label className={`mt-2 flex items-center gap-3 rounded-xl border border-neutral-200 px-3 py-3 ${offline ? "opacity-50" : "cursor-pointer"}`}>
          <TrafficCone className="h-5 w-5 text-neutral-600" aria-hidden />
          <span className="flex-1 font-medium">Tráfico en tiempo real</span>
          <input
            type="checkbox"
            disabled={offline}
            checked={prefs.traffic}
            onChange={(e) => prefs.set({ traffic: e.target.checked })}
            className="h-5 w-5 accent-[var(--color-brand)]"
          />
        </label>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <h3 className="mt-4 text-sm font-semibold text-neutral-600">{title}</h3>
      <div className="mt-2 grid grid-cols-3 gap-2">{children}</div>
    </>
  );
}

function Choice({ on, onClick, label, icon, disabled = false }: { on: boolean; onClick(): void; label: string; icon: React.ReactNode; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-pressed={on}
      className={`flex flex-col items-center gap-1.5 rounded-2xl border-2 px-2 py-3 text-sm font-medium disabled:opacity-40 ${
        on ? "border-[#1a73e8] bg-[#e8f0fe] text-[#1a73e8]" : "border-neutral-200 text-neutral-700"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
