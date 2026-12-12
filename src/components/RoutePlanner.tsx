"use client";

import { Check, LocateFixed, Menu, Search, Zap } from "lucide-react";
import { UserButton } from "@clerk/nextjs";
import dynamic from "next/dynamic";
import { use, useEffect, useState } from "react";
import { browser } from "react-dom";
import { atTime, computeEtas, windowStatus, type Eta } from "@/lib/eta";
import { demoProvider, localProvider } from "@/lib/providers";
import type { MatrixResult } from "@/lib/matrix";
import {
  START_ID,
  formatDuration,
  formatTime,
  matrixCovers,
  optimizeStops,
  pendingLegSeconds,
  pendingStops,
  returnLegSeconds,
} from "@/lib/route";
import { useRoute } from "@/lib/store";
import { startRouteSync } from "@/lib/routeActions";
import { useRoutes } from "@/lib/routes";
import { resultLabel, type AddressResult } from "@/lib/address/search";
import { biasSameStreet } from "@/lib/nav/group";
import { primeVoice } from "@/lib/nav/voice";
import AddressSearch from "./AddressSearch";
import { NavErrorBoundary } from "./ErrorPanel";
import MapPanel from "./MapPanel";
import NextStopBar from "./NextStopBar";
import CreateRouteSheet from "./CreateRouteSheet";
import RoutesDrawer from "./RoutesDrawer";
import StopDetailsSheet from "./StopDetailsSheet";
import StopList from "./StopList";

// La navegación usa el mapa y el GPS: solo en el navegador, y se carga al abrirla.
const NavigationView = dynamic(() => import("./NavigationView"), { ssr: false });

/** Motor de rutas propio (sin conexión). Si no puede cargarse, se usa la estimación en línea recta. */
const provider = localProvider;
/** A partir de esta distancia a la calle más cercana avisamos de que la parada puede estar mal ubicada. */
const FAR_FROM_ROAD_M = 250;

export default function RoutePlanner() {
  use(browser("La ruta se guarda en este dispositivo (localStorage)."));

  const st = useRoute();
  const [busy, setBusy] = useState<null | "matrix" | "optimize" | "locate">(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [searchingStart, setSearchingStart] = useState(false);
  const [navigating, setNavigating] = useState(false);
  /** Ficha de la parada abierta (al añadirla o al tocar «Detalles»). */
  const [details, setDetails] = useState<{ id: string; justAdded: boolean } | null>(null);
  const [drawer, setDrawer] = useState(false);
  /** «Crea una ruta» abierto; copyFrom = ruta de la que se proponen paradas. */
  const [creating, setCreating] = useState<{ copyFrom?: string } | null>(null);
  const routeName = useRoutes((s) => s.routes.find((r) => r.id === s.currentId)?.name);

  // Cada cambio de la ruta abierta queda guardado en la lista de rutas.
  useEffect(() => startRouteSync(), []);

  const pending = pendingStops(st.stops);
  // Para mostrar horas vale cualquier matriz; al optimizar solo se reutiliza la del motor de calles.
  const shown = st.matrix && matrixCovers(st.stops, st.matrix) ? st.matrix : null;
  const cached = shown && shown.source === provider.id ? shown : null;
  // Entre entregas de la misma calle se va andando: las horas se calculan igual que al optimizar.
  const walked = shown ? biasSameStreet(shown, st.stops) : null;
  const legs = pendingLegSeconds(st.stops, walked);
  const back = returnLegSeconds(st.stops, walked, st.endMode);

  let etas: Eta[] | null = null;
  if (pending.length > 0 && legs.every((l) => l !== null)) {
    etas = computeEtas(
      atTime(new Date(), st.startTime),
      legs as number[],
      pending.map((s) => s.serviceMinutes),
      pending.map((s) => s.timeWindow),
    );
  }
  const driveSeconds = etas ? (legs as number[]).reduce((a, b) => a + b, 0) + (back ?? 0) : null;
  const finish = etas ? new Date(etas[etas.length - 1].departure.getTime() + (back ?? 0) * 1000) : null;
  const lateCount = etas ? pending.filter((s, i) => windowStatus(etas![i].arrival, s.timeWindow) === "late").length : 0;

  async function optimize() {
    const state = useRoute.getState();
    if (!state.start) return setError("Primero elige el punto de salida.");
    const todo = pendingStops(state.stops);
    if (todo.length < 2) return setError("Añade al menos 2 paradas para optimizar.");
    setError(null);
    setNotice(null);
    try {
      let matrix = cached;
      if (!matrix) {
        setBusy("matrix");
        const points = [state.start.location, ...todo.map((s) => s.location)];
        const labels = [state.start.label, ...todo.map((s) => s.label)];
        const notices: string[] = [];
        let result: MatrixResult;
        let source = provider.id;
        try {
          result = await provider.getMatrix(points);
        } catch (e) {
          result = await demoProvider.getMatrix(points);
          source = demoProvider.id;
          notices.push(`No se pudo usar el mapa de calles (${e instanceof Error ? e.message : e}). Tiempos aproximados en línea recta.`);
        }
        const snap = result.snapMeters ?? [];
        const outside = labels.filter((_, i) => snap[i] === null);
        if (outside.length) throw new Error(`Fuera de la zona del mapa (provincia de Sevilla): ${outside.join(", ")}.`);
        const far = labels.flatMap((label, i) => ((snap[i] ?? 0) > FAR_FROM_ROAD_M ? [`${label} (a ${Math.round(snap[i]!)} m)`] : []));
        if (far.length) notices.push(`Lejos de cualquier calle, revisa su ubicación: ${far.join(", ")}.`);
        if (result.unreachablePairs > 0) notices.push(`Hay ${result.unreachablePairs} trayectos sin ruta por carretera.`);
        matrix = { ids: [START_ID, ...todo.map((s) => s.id)], seconds: result.matrix, source };
        state.setMatrix(matrix);
        if (notices.length) setNotice(notices.join(" "));
      }
      setBusy("optimize");
      await new Promise((r) => setTimeout(r, 30)); // deja que se pinte "Optimizando…"
      const fresh = useRoute.getState();
      // Las entregas de una misma calle se ponen seguidas (se aparca una vez y se va andando).
      fresh.setStops(optimizeStops(fresh.stops, biasSameStreet(matrix, fresh.stops), fresh.endMode), true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  function addFromSearch(r: AddressResult) {
    const res = st.addStop({ label: resultLabel(r), location: r.location, placeId: r.id });
    if (!res.ok) return setError(res.reason);
    setError(null);
    if (res.merged) return setNotice(`${r.label} ya estaba en la ruta: ahora son ${res.merged} paquetes para esa dirección.`);
    // Al añadir, se abre la ficha para apuntar color, empresa o notas (todo opcional).
    setDetails({ id: res.id, justAdded: true });
    setNotice(r.approximate ? `Ese número no aparece en el Catastro: se ha añadido el más cercano, ${r.label}.` : null);
  }

  function setStartFromSearch(r: AddressResult) {
    st.setStart({ label: resultLabel(r), location: r.location });
    setSearchingStart(false);
    setError(null);
  }

  function locateMe() {
    if (!("geolocation" in navigator)) return setError("Este navegador no permite obtener la ubicación.");
    setBusy("locate");
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        st.setStart({ label: "Mi ubicación", location: { lat: pos.coords.latitude, lng: pos.coords.longitude } });
        setBusy(null);
      },
      (err) => {
        setError(err.code === err.PERMISSION_DENIED ? "Permiso de ubicación denegado." : "No se pudo obtener la ubicación.");
        setBusy(null);
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
      <header className="sticky top-0 z-20 bg-brand px-4 pb-3 pt-4 text-white shadow-md">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <button onClick={() => setDrawer(true)} aria-label="Menú: rutas y cuenta" className="-ml-1.5 rounded-full p-1.5 hover:bg-white/15">
              <Menu className="h-6 w-6" aria-hidden />
            </button>
            <div className="min-w-0">
              <h1 className="text-xl font-bold leading-tight tracking-tight">RutaVoz</h1>
              {routeName && <p className="truncate text-xs font-medium text-white/80 first-letter:uppercase">{routeName}</p>}
            </div>
          </div>
          <div className="flex items-center gap-3">
            {pending.length > 0 && (
              <button onClick={() => confirm("¿Borrar todas las paradas?") && st.clearRoute()} className="text-sm text-white/80 underline-offset-2 hover:underline">
                Vaciar ruta
              </button>
            )}
            {/* Cuenta (cerrar sesión…). Sin conexión no aparece y la app sigue funcionando. */}
            <div className="flex h-8 min-w-8 items-center justify-center">
              <UserButton />
            </div>
          </div>
        </div>
        <p className="mt-1 text-sm text-white/90" aria-live="polite">
          {pending.length === 0
            ? "Añade paradas para empezar"
            : `${pending.length} ${pending.length === 1 ? "parada" : "paradas"}` +
              (driveSeconds !== null ? ` · ${formatDuration(driveSeconds)} conduciendo` : "") +
              (finish ? ` · fin ${formatTime(finish)}` : "")}
        </p>
      </header>

      <main className="flex flex-1 flex-col gap-3 px-4 pb-60 pt-3">
        <MapPanel />

        <section className="rounded-xl bg-white p-3 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">Salida</p>
              <p className="truncate font-medium">{st.start?.label ?? "Sin elegir"}</p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                onClick={() => setSearchingStart((v) => !v)}
                aria-expanded={searchingStart}
                className="flex items-center gap-1.5 rounded-lg bg-brand-soft px-3 py-2 text-sm font-medium text-brand-dark"
              >
                <Search className="h-4 w-4" aria-hidden /> Buscar
              </button>
              <button onClick={locateMe} disabled={busy !== null} className="flex items-center gap-1.5 rounded-lg bg-brand-soft px-3 py-2 text-sm font-medium text-brand-dark disabled:opacity-50">
                <LocateFixed className="h-4 w-4" aria-hidden /> {busy === "locate" ? "Buscando…" : "Mi ubicación"}
              </button>
            </div>
          </div>
          {searchingStart && (
            <div className="mt-3">
              <AddressSearch placeholder="Dirección de salida" onPick={setStartFromSearch} autoFocus />
            </div>
          )}
          <div className="mt-3 flex items-center gap-2 text-sm">
            <label className="flex items-center gap-1.5">
              <span className="text-neutral-600">Hora</span>
              <input
                type="time"
                value={st.startTime}
                onChange={(e) => e.target.value && st.setStartTime(e.target.value)}
                className="rounded-md border border-neutral-300 px-2 py-1"
              />
            </label>
            <div className="ml-auto flex overflow-hidden rounded-lg border border-neutral-300 text-xs" role="group" aria-label="Final de la ruta">
              {(
                [
                  ["open", "Acabar en última"],
                  ["return", "Volver al inicio"],
                ] as const
              ).map(([mode, text]) => (
                <button
                  key={mode}
                  onClick={() => st.setEndMode(mode)}
                  aria-pressed={st.endMode === mode}
                  className={`px-2.5 py-1.5 ${st.endMode === mode ? "bg-brand text-white" : "bg-white text-neutral-700"}`}
                >
                  {text}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="rounded-xl bg-white p-3 shadow-sm">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-neutral-500">Añadir parada</p>
          <AddressSearch placeholder="Calle y número, o el nombre del sitio" onPick={addFromSearch} near={st.start?.location} scan />
        </section>

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
            {error}
          </p>
        )}
        {notice && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{notice}</p>}
        {lateCount > 0 && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
            {lateCount === 1 ? "1 parada llega" : `${lateCount} paradas llegan`} fuera de su horario.
          </p>
        )}

        {pending.length >= 2 && (
          <button
            onClick={optimize}
            disabled={busy !== null}
            className={`flex items-center justify-center gap-2 rounded-xl py-3.5 text-base font-semibold shadow-sm transition disabled:opacity-60 ${
              st.optimized ? "bg-white text-brand-dark ring-1 ring-brand/30" : "bg-brand text-white"
            }`}
          >
            {busy === "matrix" ? (
              "Calculando tiempos…"
            ) : busy === "optimize" ? (
              "Optimizando…"
            ) : st.optimized ? (
              <>
                <Check className="h-5 w-5" aria-hidden /> Ruta optimizada
              </>
            ) : (
              <>
                <Zap className="h-5 w-5" aria-hidden /> Optimizar ruta
              </>
            )}
          </button>
        )}

        <StopList etas={etas} onDetails={(id) => setDetails({ id, justAdded: false })} onNewRoute={(copyFrom) => setCreating({ copyFrom })} />
      </main>

      <NextStopBar
        onNavigate={() => {
          primeVoice();
          setNavigating(true);
        }}
      />
      {drawer && (
        <RoutesDrawer
          onClose={() => setDrawer(false)}
          onCreate={() => {
            setDrawer(false);
            setCreating({});
          }}
        />
      )}
      {creating && <CreateRouteSheet copyFrom={creating.copyFrom} onClose={() => setCreating(null)} />}
      {details && <StopDetailsSheet stopId={details.id} justAdded={details.justAdded} onClose={() => setDetails(null)} />}
      {navigating && (
        <NavErrorBoundary onExit={() => setNavigating(false)}>
          <NavigationView onExit={() => setNavigating(false)} />
        </NavErrorBoundary>
      )}
    </div>
  );
}
