"use client";

import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowLeft, ArrowUp, Banknote, GripVertical, MapPinOff, Navigation, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useEntregas } from "@/lib/reparto/entregas";
import { cobro, direccion, zona } from "@/lib/reparto/formato";
import { MINUTOS_POR_PARADA, mover, useRuta } from "@/lib/reparto/ruta";
import { EN_CURSO, ETIQUETA_ESTADO, type Entrega } from "@/lib/reparto/tipos";
import { formatDuration, formatTime } from "@/lib/route";
import type { LatLng, StartPoint } from "@/lib/types";
import MapPanel from "../MapPanel";
import SlideToConfirm from "../SlideToConfirm";

const SEVILLA: StartPoint = { label: "Sevilla", location: { lat: 37.3891, lng: -5.9845 } };

type Tramo = { seconds: number; meters: number } | null;
type Props = { salidaTienda: StartPoint | null; onCerrar(): void; onAbrir(id: string): void; onNavegar(): void };

/** Posición actual, una sola lectura y con límite de espera: la ruta sale de donde estás o, si no, de la tienda. */
function useSalida(tienda: StartPoint | null): { salida: StartPoint | null; origen: "gps" | "tienda" | "centro" } {
  const [gps, setGps] = useState<LatLng | null | undefined>(undefined);
  useEffect(() => {
    if (!("geolocation" in navigator)) {
      queueMicrotask(() => setGps(null));
      return;
    }
    let vivo = true;
    navigator.geolocation.getCurrentPosition(
      (p) => vivo && setGps({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => vivo && setGps(null),
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 60_000 },
    );
    return () => {
      vivo = false;
    };
  }, []);
  return useMemo(() => {
    if (gps === undefined) return { salida: null, origen: "gps" as const };
    if (gps) return { salida: { label: "Tu posición", location: gps }, origen: "gps" as const };
    if (tienda) return { salida: tienda, origen: "tienda" as const };
    return { salida: SEVILLA, origen: "centro" as const };
  }, [gps, tienda]);
}

/** Tiempo y distancia de cada tramo por las calles (salida → 1.ª parada → 2.ª…). */
function useTramos(puntos: LatLng[]): { tramos: Tramo[]; calculadoEn: number } | null {
  const clave = puntos.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join("|");
  const [res, setRes] = useState<{ clave: string; tramos: Tramo[]; calculadoEn: number } | null>(null);
  useEffect(() => {
    if (!clave.includes("|")) return;
    const pts = clave.split("|").map((t) => {
      const [lat, lng] = t.split(",").map(Number);
      return { lat, lng };
    });
    let vivo = true;
    import("@/lib/graph/client")
      .then(({ routePaths }) => routePaths(pts))
      .then((legs) => vivo && setRes({ clave, calculadoEn: Date.now(), tramos: legs.map((l) => (l ? { seconds: l.seconds, meters: l.meters } : null)) }))
      .catch(() => vivo && setRes({ clave, calculadoEn: Date.now(), tramos: [] }));
    return () => {
      vivo = false;
    };
  }, [clave]);
  return res && res.clave === clave ? res : null;
}

const km = (m: number) => (m < 950 ? `${Math.round(m / 50) * 50} m` : `${(m / 1000).toLocaleString("es-ES", { maximumFractionDigits: 1 })} km`);

export default function Ruta({ salidaTienda, onCerrar, onAbrir, onNavegar }: Props) {
  const { paradas, sinSituar, aproximadas, manual, cargando, guardando, error, cargar, reordenar, optimizar, iniciar } = useRuta();
  const { salida, origen } = useSalida(salidaTienda);
  // Cambia cuando se acepta o se cierra un pedido: la ruta se vuelve a pedir.
  const enCurso = useEntregas((s) => s.entregas.filter((e) => EN_CURSO.includes(e.status)).map((e) => e.id).join(","));
  const recargarEntregas = useEntregas((s) => s.cargar);

  useEffect(() => {
    if (salida) void cargar(salida);
  }, [salida, enCurso, cargar]);

  const situadas = paradas.filter((e) => !sinSituar.includes(e.id));
  const puntos = useMemo(() => (salida ? [salida.location] : []), [salida]);
  const motorParadas = useRutaPuntos(situadas.map((e) => e.id));
  const calculo = useTramos([...puntos, ...motorParadas]);
  const tramos = calculo?.tramos ?? null;

  // Horas estimadas: ahora + conducción + unos minutos en cada puerta.
  const llegadas = useMemo(() => {
    if (!tramos || tramos.length !== situadas.length) return null;
    let t = calculo!.calculadoEn;
    return tramos.map((tr) => {
      if (!tr) return null;
      t += tr.seconds * 1000;
      const llegada = new Date(t);
      t += MINUTOS_POR_PARADA * 60_000;
      return llegada;
    });
  }, [tramos, calculo, situadas.length]);
  const total = tramos && tramos.every(Boolean) && tramos.length > 0 ? { metros: tramos.reduce((s, t) => s + t!.meters, 0), segundos: tramos.reduce((s, t) => s + t!.seconds, 0) + situadas.length * MINUTOS_POR_PARADA * 60 } : null;

  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const ids = paradas.map((e) => e.id);
  const alSoltar = (ev: DragEndEvent) => {
    if (!ev.over || ev.active.id === ev.over.id) return;
    void reordenar(mover(ids, String(ev.active.id), ids.indexOf(String(ev.over.id))));
  };

  const porSalir = paradas.some((e) => e.status === "aceptada");
  const enMarcha = paradas.some((e) => e.status === "en_camino" || e.status === "en_destino");

  return (
    <div className="fixed inset-0 z-40 flex justify-center bg-crema">
      <div className="flex w-full max-w-md flex-col">
        <header className="flex items-center gap-2 bg-brand-dark px-2 pt-[max(env(safe-area-inset-top),0.5rem)] pb-2 text-crema">
          <button onClick={onCerrar} aria-label="Volver a los pedidos" className="flex h-12 w-12 items-center justify-center rounded-full">
            <ArrowLeft className="h-6 w-6" aria-hidden />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="font-titulo text-xl leading-tight font-extrabold text-sol">Mi ruta</h1>
            <p className="text-sm text-crema/80" aria-live="polite">
              {paradas.length === 0 ? "Sin paradas" : `${paradas.length} ${paradas.length === 1 ? "parada" : "paradas"}`}
              {total && ` · ${km(total.metros)} · ${formatDuration(total.segundos)}`}
              {guardando && " · guardando…"}
            </p>
          </div>
        </header>

        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {error && (
            <p role="alert" className="rounded-2xl bg-red-100 px-3 py-2 text-sm text-red-900">
              {error}
            </p>
          )}

          {paradas.length > 0 && <MapPanel />}

          {paradas.length > 0 && (
            <p className="text-sm text-neutral-600">
              {origen === "gps" && salida ? "Sale de tu posición actual." : origen === "tienda" ? `Sin GPS: sale de ${salidaTienda?.label ?? "la tienda"}.` : origen === "centro" ? "Sin GPS ni punto de salida de la tienda: sale del centro de Sevilla." : "Buscando tu posición…"}
              {manual ? " Orden cambiado a mano." : paradas.length > 1 ? " Orden propuesto: el más corto." : ""}
            </p>
          )}

          {manual && paradas.length > 1 && (
            <button onClick={() => void optimizar()} disabled={guardando} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white text-base font-semibold text-brand-dark ring-1 ring-brand/30 disabled:opacity-50">
              <Sparkles className="h-5 w-5" aria-hidden />
              Volver al orden óptimo
            </button>
          )}

          {cargando && paradas.length === 0 && <div aria-busy="true" aria-label="Calculando la ruta" className="h-40 animate-pulse rounded-3xl bg-white/70" />}

          {!cargando && paradas.length === 0 && !error && <p className="rounded-3xl bg-white px-4 py-6 text-center text-base text-neutral-700">No tienes pedidos aceptados. Acepta uno en la bandeja y aparecerá aquí.</p>}

          <DndContext sensors={sensores} collisionDetection={closestCenter} onDragEnd={alSoltar}>
            <SortableContext items={ids} strategy={verticalListSortingStrategy}>
              <ol className="space-y-2" aria-label="Paradas en orden">
                {paradas.map((e, i) => {
                  const iSit = situadas.indexOf(e);
                  return (
                    <Parada
                      key={e.id}
                      entrega={e}
                      numero={i + 1}
                      llegada={iSit >= 0 ? (llegadas?.[iSit] ?? null) : null}
                      sinSitio={sinSituar.includes(e.id)}
                      aproximada={aproximadas.includes(e.id)}
                      bloqueada={guardando || e.status === "en_destino"}
                      primera={i === 0}
                      ultima={i === paradas.length - 1}
                      onSubir={() => void reordenar(mover(ids, e.id, i - 1))}
                      onBajar={() => void reordenar(mover(ids, e.id, i + 1))}
                      onAbrir={() => onAbrir(e.id)}
                    />
                  );
                })}
              </ol>
            </SortableContext>
          </DndContext>
        </div>

        {(porSalir || enMarcha) && (
          <footer className="space-y-2 border-t border-neutral-200 bg-white px-4 pt-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
            {porSalir ? (
              <SlideToConfirm
                tone="sol"
                label={enMarcha ? "Desliza para añadir a la ruta" : "Desliza para iniciar ruta"}
                busy={guardando}
                onConfirm={async () => {
                  if (await iniciar()) {
                    void recargarEntregas();
                    onNavegar();
                  }
                }}
              />
            ) : (
              <button onClick={onNavegar} className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-brand text-lg font-semibold text-white">
                <Navigation className="h-5 w-5" aria-hidden />
                Seguir la ruta
              </button>
            )}
          </footer>
        )}
      </div>
    </div>
  );
}

/** Coordenadas de las paradas situadas, en el orden dado (las lee del motor de rutas). */
function useRutaPuntos(ids: string[]): LatLng[] {
  const clave = ids.join(",");
  const [puntos, setPuntos] = useState<{ clave: string; pts: LatLng[] }>({ clave: "", pts: [] });
  useEffect(() => {
    let vivo = true;
    const leer = async () => {
      const { useRoute } = await import("@/lib/store");
      const calc = () => {
        const porId = new Map(useRoute.getState().stops.map((s) => [s.id, s.location]));
        const pts = clave ? clave.split(",").flatMap((id) => (porId.has(id) ? [porId.get(id)!] : [])) : [];
        if (vivo) setPuntos({ clave, pts });
      };
      calc();
      return useRoute.subscribe(calc);
    };
    const quitar = leer();
    return () => {
      vivo = false;
      void quitar.then((f) => f());
    };
  }, [clave]);
  return puntos.clave === clave ? puntos.pts : [];
}

type ParadaProps = {
  entrega: Entrega;
  numero: number;
  llegada: Date | null;
  sinSitio: boolean;
  aproximada: boolean;
  bloqueada: boolean;
  primera: boolean;
  ultima: boolean;
  onSubir(): void;
  onBajar(): void;
  onAbrir(): void;
};

function Parada({ entrega: e, numero, llegada, sinSitio, aproximada, bloqueada, primera, ultima, onSubir, onBajar, onAbrir }: ParadaProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: e.id, disabled: bloqueada });
  const aCobrar = cobro(e);
  const calle = direccion(e.address).calle || zona(e.area);

  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={`flex items-stretch gap-1 rounded-3xl bg-white p-2 shadow-sm ${isDragging ? "relative z-10 shadow-lg ring-2 ring-sol" : ""}`}>
      <button {...attributes} {...listeners} disabled={bloqueada} aria-label={`Arrastrar la parada ${numero}, ${calle}`} className="flex w-10 shrink-0 touch-none items-center justify-center rounded-2xl text-neutral-400 disabled:opacity-30">
        <GripVertical className="h-6 w-6" aria-hidden />
      </button>
      <span aria-hidden className="mt-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-base font-bold text-white">
        {numero}
      </span>
      <button onClick={onAbrir} className="min-w-0 flex-1 px-1 py-1 text-left" aria-label={`Parada ${numero}: abrir el pedido ${e.order.name}`}>
        <p className="text-lg leading-tight font-semibold">{calle}</p>
        <p className="text-sm text-neutral-600">
          {e.order.name}
          {e.status !== "aceptada" && ` · ${ETIQUETA_ESTADO[e.status]}`}
          {llegada && ` · llegada ${formatTime(llegada)}`}
        </p>
        {sinSitio && (
          <p className="mt-1 flex items-center gap-1 text-sm text-red-800">
            <MapPinOff className="h-4 w-4 shrink-0" aria-hidden />
            No encuentro esta dirección en el mapa. Va al final.
          </p>
        )}
        {aproximada && !sinSitio && <p className="mt-1 text-sm text-amber-800">Ese portal no está en el mapa: te llevo al más cercano de la calle.</p>}
        {aCobrar && (
          <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-sol px-2 py-0.5 text-sm font-bold text-tinta">
            <Banknote className="h-4 w-4" aria-hidden />
            {aCobrar}
          </p>
        )}
      </button>
      <div className="flex shrink-0 flex-col justify-center gap-1">
        <button onClick={onSubir} disabled={bloqueada || primera} aria-label={`Subir la parada ${numero}`} className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-brand-dark disabled:opacity-30">
          <ArrowUp className="h-5 w-5" aria-hidden />
        </button>
        <button onClick={onBajar} disabled={bloqueada || ultima} aria-label={`Bajar la parada ${numero}`} className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-brand-dark disabled:opacity-30">
          <ArrowDown className="h-5 w-5" aria-hidden />
        </button>
      </div>
    </li>
  );
}
