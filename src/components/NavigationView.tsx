"use client";

import { Car, Cctv, Check, Layers, CornerUpLeft, Crosshair, Ellipsis, Flag, Hourglass, LogOut, MapPin, NotebookPen, Package, SatelliteDish, SkipForward, TriangleAlert, Volume2, VolumeX, X } from "lucide-react";
import { Map as MapLibreMap, Marker, type GeoJSONSource } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import MapLayersSheet from "./MapLayersSheet";
import { useGoogleMaps } from "@/lib/googleMaps";
import { tiltFor, useMapPrefs, useNavIconStyle } from "@/lib/mapPrefs";
import { nearestStreets, routeFrom } from "@/lib/graph/client";
import { buildStyle, openArchive } from "@/lib/mapStyle";
import type { Fix, NavProgress } from "@/lib/nav/engine";
import { groupStops, groupSummary, houseNumber, placeItems, type GroupItem } from "@/lib/nav/group";
import { NavSession, type NavState } from "@/lib/nav/session";
import { simulatedFix, timeAtDistance } from "@/lib/nav/simulate";
import { formatDistance, stepText, type NavRoute, type NavStep } from "@/lib/nav/steps";
import { say, setMuted, stopSpeaking } from "@/lib/nav/voice";
import { maneuverArrow, NAV_COLORS, splitRoute } from "@/lib/nav/routeArt";
import { annotateRoute, limitAt, loadSpeedData, nextRadar, type RouteRadar, type RouteSpeed } from "@/lib/nav/speedData";
import { navIconSvg, radarElement } from "@/lib/nav/navIcons";
import { getStoredMap } from "@/lib/offlineMap";
import { formatDuration, formatTime, pendingStops } from "@/lib/route";
import { useRoute } from "@/lib/store";
import { stopDetails } from "@/lib/stopInfo";
import type { LatLng, Stop } from "@/lib/types";

const GoogleNavMap = dynamic(() => import("./GoogleNavMap"), { ssr: false });

/** En el modo simulado, segundos de ruta que avanza cada tic de 250 ms (×4 la velocidad real). */
const SIM_STEP_S = 1;
const MUTE_KEY = "rutavoz-muted";

type Target = { key: string; location: LatLng; label: string; stops: Stop[]; street: string; home: boolean };

const shortLabel = (label: string) => label.split(",")[0];

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

/** Navegación giro a giro dentro de la app, de parada en parada. */
export default function NavigationView({ onExit }: { onExit: () => void }) {
  const stops = useRoute((s) => s.stops);
  const start = useRoute((s) => s.start);
  const endMode = useRoute((s) => s.endMode);
  const updateStop = useRoute((s) => s.updateStop);
  const moveStop = useRoute((s) => s.moveStop);

  const [session] = useState(() => new NavSession(routeFrom, say));
  const nav = useSyncExternalStore(session.subscribe, session.getState, session.getState);

  const [simulate, setSimulate] = useState(false);
  const [muted, setMutedState] = useState(() => readMuted());
  const [follow, setFollow] = useState(true);
  const [layers, setLayers] = useState(false);
  const gmaps = useGoogleMaps();
  const [gpsError, setGpsError] = useState<string | null>(null);
  /** Entregas fijadas al llegar a una calle (no cambian aunque se vayan marcando). */
  const [locked, setLocked] = useState<{ key: string; ids: string[]; street: string } | null>(null);
  const [items, setItems] = useState<{ key: string; list: GroupItem[] } | null>(null);
  const [homeReached, setHomeReached] = useState(false);

  // ---- Destino actual: el grupo fijado si le quedan entregas; si no, la siguiente calle; al final, volver.
  const pending = pendingStops(stops);
  const lockedLeft = locked ? pending.filter((s) => locked.ids.includes(s.id)) : [];
  let target: Target | null = null;
  if (locked && lockedLeft.length > 0) {
    target = { key: locked.key, location: lockedLeft[0].location, label: lockedLeft[0].label, stops: lockedLeft, street: locked.street, home: false };
  } else {
    const g = groupStops(pending)[0];
    if (g) target = { key: g.stops[0].id, location: g.stops[0].location, label: g.stops[0].label, stops: g.stops, street: g.street, home: false };
    else if (endMode === "return" && start && !homeReached) {
      target = { key: "home", location: start.location, label: start.label, stops: [], street: "", home: true };
    }
  }
  const finished = target === null;

  // ---- Límites de velocidad y radares de la ruta (datos propios de OpenStreetMap).
  const [routeSpeed, setRouteSpeed] = useState<{ route: NavRoute; speed: RouteSpeed } | null>(null);
  useEffect(() => {
    const r = nav.route;
    if (!r) return;
    let cancelled = false;
    loadSpeedData().then((d) => !cancelled && d && setRouteSpeed({ route: r, speed: annotateRoute(r, d) }));
    return () => {
      cancelled = true;
    };
  }, [nav.route]);
  const speedInfo = routeSpeed && routeSpeed.route === nav.route ? routeSpeed.speed : null;
  const along = nav.route && nav.progress && nav.progress.distanceFromRoute < 30 ? nav.progress.along : null;
  const limit = speedInfo && along !== null ? limitAt(nav.route!, speedInfo, along) : null;
  const radar = speedInfo && along !== null && nav.phase === "driving" ? nextRadar(speedInfo, along) : null;
  const announced = useRef(new Set<string>());
  const radarKey = radar ? `${radar.lat},${radar.lng}` : null;
  const radarDistance = radar?.distance ?? null;
  const radarMax = radar?.max ?? null;
  useEffect(() => {
    if (!radarKey || radarDistance === null || radarDistance > 400 || announced.current.has(radarKey)) return;
    announced.current.add(radarKey);
    say(`Radar de velocidad a ${Math.max(50, Math.round(radarDistance / 50) * 50)} metros${radarMax ? `. Limitado a ${radarMax}` : ""}`);
  }, [radarKey, radarDistance, radarMax]);

  const targetRef = useRef(target);
  useEffect(() => {
    targetRef.current = target;
  });

  // ---- Al cambiar de destino: avisar y pedir la ruta.
  const lastKey = useRef<string | null>(null);
  const tKey = target?.key ?? null;
  const tLat = target?.location.lat;
  const tLng = target?.location.lng;
  useEffect(() => {
    if (lastKey.current === tKey) return;
    const first = lastKey.current === null;
    lastKey.current = tKey;
    const t = targetRef.current;
    if (!t || tLat === undefined || tLng === undefined) {
      session.setTarget(null);
      if (!first) say("Has terminado la ruta. ¡Buen trabajo!");
      return;
    }
    const what = t.home
      ? "Volviendo al punto de salida"
      : t.stops.length > 1
        ? `${first ? "Vamos a" : "Siguiente parada:"} ${t.street}, ${t.stops.length} entregas`
        : `${first ? "Vamos a" : "Siguiente parada:"} ${shortLabel(t.label)}`;
    say(what, true);
    session.setTarget({ key: t.key, location: { lat: tLat, lng: tLng }, alternatives: t.stops.slice(1).map((x) => x.location) });
  }, [session, tKey, tLat, tLng]);

  // ---- Al llegar: fijar las entregas de la calle y decir de qué lado está cada una.
  useEffect(() => {
    let prev: NavState["phase"] = session.getState().phase;
    return session.subscribe(() => {
      const s = session.getState();
      if (s.phase === "arrived" && prev !== "arrived") {
        const t = targetRef.current;
        if (t?.home) setHomeReached(true);
        else if (t) {
          setLocked({ key: t.key, ids: t.stops.map((x) => x.id), street: t.street });
          if (t.stops.length > 1) describeGroup(t, s);
        }
      }
      prev = s.phase;
    });

    function describeGroup(t: Target, s: NavState) {
      const from = s.fix ?? t.location;
      const heading = s.progress?.bearing ?? s.fix?.heading ?? 0;
      nearestStreets(t.stops.map((x) => x.location))
        .then((streets) => {
          const list = placeItems(t.stops, streets, from, heading);
          setItems({ key: t.key, list });
          say(groupSummary(t.street, list));
        })
        .catch(() => setItems({ key: t.key, list: t.stops.map((stop) => ({ stop, number: houseNumber(stop.label), side: null, ahead: 0 })) }));
    }
  }, [session]);

  // ---- GPS real.
  useEffect(() => {
    if (simulate || !("geolocation" in navigator)) return;
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsError(null);
        const c = pos.coords;
        session.update({
          lat: c.latitude,
          lng: c.longitude,
          accuracy: c.accuracy,
          heading: c.heading !== null && !Number.isNaN(c.heading) ? c.heading : null,
          speed: c.speed !== null && !Number.isNaN(c.speed) ? c.speed : null,
          time: pos.timestamp,
        });
      },
      (err) =>
        setGpsError(
          err.code === err.PERMISSION_DENIED
            ? "Sin permiso de ubicación: actívalo para navegar (o usa el modo simulado)."
            : "Buscando señal GPS…",
        ),
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [simulate, session]);

  // ---- Conducción simulada (para probar sin moverse).
  useEffect(() => {
    if (!simulate) return;
    const sim = { route: null as NavRoute | null, t: 0 };
    if (!session.getState().fix) {
      const from = useRoute.getState().start?.location;
      if (from) session.update({ ...from, accuracy: 5, heading: null, speed: null, time: Date.now() });
    }
    const id = setInterval(() => {
      const s = session.getState();
      if (!s.route || s.phase !== "driving") return;
      if (sim.route !== s.route) {
        // Ruta nueva: desde el principio; al reanudar la simulación, desde donde iba.
        sim.route = s.route;
        sim.t = timeAtDistance(s.route, s.progress?.along ?? 0);
      }
      sim.t += SIM_STEP_S;
      session.update({ ...simulatedFix(s.route, sim.t), time: Date.now() });
    }, 250);
    return () => clearInterval(id);
  }, [simulate, session]);

  // ---- Pantalla siempre encendida mientras se navega.
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const acquire = () => {
      if (!("wakeLock" in navigator) || document.visibilityState !== "visible") return;
      try {
        navigator.wakeLock
          .request("screen")
          .then((l) => (lock = l))
          .catch(() => {});
      } catch {
        // sin bloqueo de pantalla: la navegación funciona igual
      }
    };
    acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      document.removeEventListener("visibilitychange", acquire);
      lock?.release().catch(() => {});
    };
  }, []);

  useEffect(() => {
    setMuted(muted);
    try {
      localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
    } catch {
      // almacenamiento no disponible
    }
  }, [muted]);

  useEffect(() => () => stopSpeaking(), []);

  // ---- Acciones.
  function mark(stop: Stop, outcome: "delivered" | "failed") {
    updateStop(stop.id, { done: true, outcome });
  }
  function markAll(list: Stop[], outcome: "delivered" | "failed") {
    for (const s of list) mark(s, outcome);
  }
  function skip() {
    if (!target || target.home) return;
    setLocked(null);
    const last = useRoute.getState().stops.length - 1;
    for (const s of target.stops) moveStop(s.id, last);
    say(pending.length > target.stops.length ? "Parada dejada para el final" : "Es la última parada", true);
  }
  function exit() {
    stopSpeaking();
    onExit();
  }

  const arrived = nav.phase === "arrived";
  const gpsProblem = !simulate && !("geolocation" in navigator) ? "Este navegador no da la ubicación. Prueba el modo simulado." : gpsError;
  const doneCount = stops.filter((s) => s.done).length;
  // La lista se calculó al llegar: se cruza con las paradas de ahora (las ya marcadas desaparecen).
  const groupItems =
    target && items?.key === target.key
      ? items.list.flatMap((it) => {
          const now = target.stops.find((x) => x.id === it.stop.id);
          return now ? [{ ...it, stop: now }] : [];
        })
      : null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#e8ece9] text-neutral-900">
      <NavMap
        route={nav.route}
        progress={nav.progress}
        fix={nav.fix}
        targets={target?.stops ?? (target ? [{ location: target.location, label: target.label }] : [])}
        radars={speedInfo?.radars ?? NO_RADARS}
        follow={follow}
        onUserMove={() => setFollow(false)}
      />

      {/* Banner de la próxima maniobra. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 p-3">
        <div className="pointer-events-auto mx-auto max-w-md">
          <Banner state={nav} finished={finished} gpsError={gpsProblem} target={target} />
          <div className="mt-2 flex justify-end gap-2">
            <RoundButton label={muted ? "Activar voz" : "Silenciar voz"} onClick={() => setMutedState((m) => !m)}>
              {muted ? <VolumeX className="h-5 w-5" aria-hidden /> : <Volume2 className="h-5 w-5" aria-hidden />}
            </RoundButton>
            <RoundButton label={simulate ? "Usar GPS real" : "Simular conducción"} onClick={() => setSimulate((v) => !v)} active={simulate}>
              <Car className="h-5 w-5" aria-hidden />
            </RoundButton>
          </div>
          <div className="mt-2 flex justify-end">
            <RoundButton label="Capas del mapa" onClick={() => setLayers(true)}>
              <Layers className="h-5 w-5" aria-hidden />
            </RoundButton>
          </div>
        </div>
      </div>

      {!follow && (
        <button
          onClick={() => setFollow(true)}
          className="absolute bottom-[calc(13rem+env(safe-area-inset-bottom))] left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-[#1a73e8] shadow-lg"
        >
          <Crosshair className="h-4 w-4" aria-hidden /> Volver a centrar
        </button>
      )}

      {/* Velocímetro y límite de la calle, abajo a la izquierda como en Google Maps. */}
      {nav.fix && !finished && (
        <div className="pointer-events-none absolute left-3 bottom-[calc(13rem+env(safe-area-inset-bottom))] z-10 flex flex-col items-start gap-2">
          {radar && <RadarAlert distance={radar.distance} max={radar.max} />}
          <Speedometer speed={nav.fix.speed} limit={limit} />
        </div>
      )}

      {layers && <MapLayersSheet navigation offline={gmaps.status !== "ready"} onClose={() => setLayers(false)} />}

      {/* Panel de abajo. */}
      <div className="absolute inset-x-0 bottom-0 z-10">
        <div className="mx-auto max-w-md rounded-t-2xl bg-white px-4 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-3 shadow-[0_-6px_24px_rgba(0,0,0,0.15)]">
          {finished ? (
            <Finished stops={stops} onExit={exit} />
          ) : target?.home ? (
            <>
              <Trip progress={nav.progress} now={nav.fix?.time ?? null} />
              <p className="mt-1 flex items-center gap-1.5 text-lg font-semibold">
                <CornerUpLeft className="h-5 w-5 shrink-0" aria-hidden />
                <span className="truncate">{target.label}</span>
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button onClick={() => setHomeReached(true)} className="rounded-xl bg-brand py-3.5 font-semibold text-white">
                  Terminar
                </button>
                <button onClick={exit} className="rounded-xl bg-neutral-100 py-3.5 font-semibold text-neutral-700">
                  Salir
                </button>
              </div>
            </>
          ) : target ? (
            <>
              {!arrived && <Trip progress={nav.progress} now={nav.fix?.time ?? null} />}
              <div className="mt-1 flex items-baseline justify-between gap-2">
                <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">
                  {target.stops.length > 1
                    ? `Paradas ${doneCount + 1}–${doneCount + target.stops.length} de ${stops.length}`
                    : `Parada ${doneCount + 1} de ${stops.length}`}
                </p>
                {target.stops.length > 1 && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                    {target.stops.length} entregas en esta calle
                  </span>
                )}
              </div>

              {target.stops.length > 1 && arrived ? (
                <GroupList
                  street={target.street}
                  items={groupItems ?? target.stops.map((stop) => ({ stop, number: houseNumber(stop.label), side: null, ahead: 0 }))}
                  onMark={mark}
                />
              ) : target.stops.length > 1 ? (
                <p className="truncate text-lg font-semibold">
                  {target.street} · {target.stops.map((s) => houseNumber(s.label) ?? "s/n").join(", ")}
                </p>
              ) : (
                <>
                  <p className="truncate text-lg font-semibold">
                    {target.label}
                    {(target.stops[0]?.packages ?? 1) > 1 && <span className="ml-2 inline-flex items-center gap-0.5 text-sm font-medium text-amber-700"><Package className="h-4 w-4" aria-hidden />×{target.stops[0].packages}</span>}
                  </p>
                  {target.stops[0] && stopDetails(target.stops[0]) && <p className="flex items-center gap-1 text-sm font-medium text-neutral-700"><NotebookPen className="h-4 w-4 shrink-0" aria-hidden /><span className="truncate">{stopDetails(target.stops[0])}</span></p>}
                </>
              )}

              <div className="mt-3 grid grid-cols-[1fr_1fr_auto] gap-2">
                {target.stops.length > 1 && !arrived ? (
                  <button onClick={() => session.arrive()} className="col-span-2 flex items-center justify-center gap-2 rounded-xl bg-brand py-3.5 font-semibold text-white">
                    <Package className="h-5 w-5" aria-hidden /> Ya estoy: ver entregas
                  </button>
                ) : target.stops.length > 1 ? (
                  <button onClick={() => markAll(target.stops, "delivered")} className="col-span-2 flex items-center justify-center gap-2 rounded-xl bg-brand py-3.5 font-semibold text-white">
                    <Check className="h-5 w-5" aria-hidden /> Todas entregadas
                  </button>
                ) : (
                  <>
                    <button onClick={() => mark(target.stops[0], "delivered")} className="flex items-center justify-center gap-1.5 rounded-xl bg-brand py-3.5 text-lg font-bold text-white">
                      <Check className="h-5 w-5" strokeWidth={3} aria-hidden /> Entregado
                    </button>
                    <button onClick={() => mark(target.stops[0], "failed")} className="flex items-center justify-center gap-1.5 rounded-xl bg-red-50 py-3.5 font-semibold text-red-800">
                      <X className="h-5 w-5" aria-hidden /> No entregado
                    </button>
                  </>
                )}
                <Menu onSkip={skip} onExit={exit} />
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------

function Banner({ state, finished, gpsError, target }: { state: NavState; finished: boolean; gpsError: string | null; target: Target | null }) {
  const { phase, progress, rerouting } = state;
  let main: React.ReactNode;
  if (finished) main = <BannerText icon={<Flag className="h-8 w-8" aria-hidden />} title="Ruta terminada" />;
  else if (gpsError && !state.fix) main = <BannerText icon={<SatelliteDish className="h-8 w-8" aria-hidden />} title={gpsError} />;
  else if (phase === "waiting-gps") main = <BannerText icon={<SatelliteDish className="h-8 w-8" aria-hidden />} title="Buscando señal GPS…" />;
  else if (phase === "routing") main = <BannerText icon={<Hourglass className="h-8 w-8" aria-hidden />} title="Calculando ruta…" />;
  else if (phase === "no-route") main = <BannerText icon={<TriangleAlert className="h-8 w-8" aria-hidden />} title={state.error ?? "No hay ruta"} />;
  else if (phase === "arrived")
    main = (
      <BannerText
        icon={<MapPin className="h-8 w-8" aria-hidden />}
        title={target?.home ? "Has vuelto al punto de salida" : "Has llegado"}
        sub={state.route?.steps.at(-1)?.side ? `El destino está a tu ${state.route.steps.at(-1)!.side === "right" ? "derecha" : "izquierda"}` : undefined}
      />
    );
  else if (progress) {
    main = (
      <div className="flex items-center gap-3">
        <ManeuverIcon step={progress.step} />
        <div className="min-w-0 flex-1">
          <p className="text-3xl font-bold leading-none tabular-nums">{formatDistance(progress.distanceToStep)}</p>
          <p className="mt-1 line-clamp-2 text-base font-medium leading-snug">{bannerText(progress.step)}</p>
        </div>
      </div>
    );
  }
  return (
    <div className="overflow-hidden rounded-2xl bg-[#137333] text-white shadow-xl">
      <div className="px-4 py-3">{main}</div>
      {progress && phase === "driving" && progress.then && (
        <div className="flex items-center gap-2 bg-[#0d5c28] px-4 py-1.5 text-sm">
          <span className="text-white/70">Después</span>
          <ManeuverIcon step={progress.then} small />
          <span className="truncate">{bannerText(progress.then)}</span>
        </div>
      )}
      {phase === "driving" && progress?.street && !progress.then && (
        <div className="truncate bg-[#0d5c28] px-4 py-1.5 text-sm text-white/85">Por {progress.street}</div>
      )}
      {rerouting && <div className="bg-amber-400 px-4 py-1 text-sm font-semibold text-amber-950">Recalculando…</div>}
    </div>
  );
}

/** Texto de la maniobra que viene (la llegada se anuncia como destino, no como "has llegado"). */
function bannerText(step: NavStep): string {
  if (step.type !== "arrive") return stepText(step);
  return step.side ? `Destino a tu ${step.side === "right" ? "derecha" : "izquierda"}` : "Destino";
}

function BannerText({ icon, title, sub }: { icon: React.ReactNode; title: string; sub?: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="shrink-0" aria-hidden>
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-lg font-semibold leading-snug">{title}</p>
        {sub && <p className="text-sm text-white/80">{sub}</p>}
      </div>
    </div>
  );
}

const TURN_ANGLE: Record<string, number> = {
  straight: 0,
  "slight-right": 40,
  right: 90,
  "sharp-right": 135,
  "slight-left": -40,
  left: -90,
  "sharp-left": -135,
  "keep-right": 25,
  "keep-left": -25,
};

/** Flecha de la maniobra (dibujada, para que se vea igual en todos los teléfonos). */
function ManeuverIcon({ step, small = false }: { step: NavStep; small?: boolean }) {
  const size = small ? 20 : 52;
  if (step.type === "arrive") return <Flag width={size * 0.8} height={size * 0.8} aria-hidden />;
  if (step.type === "roundabout") {
    return (
      <span className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round">
          <circle cx="12" cy="12" r="6" />
          <path d="M12 18v5M17 7l3-3M20 4h-3.5M20 4v3.5" />
        </svg>
        {!small && step.exit && <span className="absolute text-sm font-bold">{step.exit}</span>}
      </span>
    );
  }
  if (step.modifier === "uturn") {
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
        <path d="M8 21V9a5 5 0 0 1 10 0v4" />
        <path d="M14.5 10.5 18 14l3.5-3.5" />
      </svg>
    );
  }
  const angle = TURN_ANGLE[step.modifier] ?? 0;
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
      {/* Tramo de llegada fijo y salida girada según la maniobra. */}
      <path d="M12 22v-8" />
      <g transform={`rotate(${angle} 12 14)`}>
        <path d="M12 14V4" />
        <path d="M7.5 8.5 12 4l4.5 4.5" />
      </g>
    </svg>
  );
}

/** Lo que queda hasta la parada. `now` es la hora de la última posición (el GPS la da en milisegundos). */
function Trip({ progress, now }: { progress: NavProgress | null; now: number | null }) {
  if (!progress || now === null) return <p className="text-sm text-neutral-500">—</p>;
  const eta = new Date(now + progress.remainingSeconds * 1000);
  return (
    <p className="text-sm">
      <span className="text-xl font-bold text-[#188038]">{formatDuration(Math.max(60, progress.remainingSeconds))}</span>
      <span className="text-neutral-600">
        {" "}
        · {formatDistance(progress.remainingMeters)} · llegada {formatTime(eta)}
      </span>
    </p>
  );
}

function GroupList({ street, items, onMark }: { street: string; items: GroupItem[]; onMark: (s: Stop, o: "delivered" | "failed") => void }) {
  if (items.length === 0) return null;
  return (
    <div className="mt-1">
      <p className="truncate text-lg font-semibold">{street}</p>
      <ul className="mt-2 flex max-h-[38vh] flex-col gap-1.5 overflow-y-auto">
        {items.map((it) => (
          <li key={it.stop.id} className="flex items-center gap-2 rounded-xl bg-neutral-50 p-2">
            <span
              className={`w-14 shrink-0 text-center text-xs font-bold ${it.side ? "text-brand-dark" : "text-neutral-400"}`}
              title={it.side ? `A tu ${it.side === "right" ? "derecha" : "izquierda"}` : "Lado desconocido"}
            >
              {it.side === "left" ? "‹ izq." : it.side === "right" ? "der. ›" : "—"}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">
                Nº {it.number ?? "s/n"}
                {(it.stop.packages ?? 1) > 1 && <span className="ml-1.5 inline-flex items-center gap-0.5 text-xs font-medium text-amber-700"><Package className="h-3 w-3" aria-hidden />×{it.stop.packages}</span>}
              </p>
              <p className="truncate text-xs text-neutral-500">
                {Math.abs(it.ahead) < 15 ? "aquí" : it.ahead > 0 ? `${Math.round(it.ahead / 5) * 5} m adelante` : `${Math.round(-it.ahead / 5) * 5} m atrás`}
                {stopDetails(it.stop) ? ` · ${stopDetails(it.stop)}` : ""}
              </p>
            </div>
            <button onClick={() => onMark(it.stop, "delivered")} aria-label={`Entregado ${it.stop.label}`} className="rounded-lg bg-brand px-3 py-2 text-sm font-bold text-white">
              <Check className="h-4 w-4" strokeWidth={3} aria-hidden />
            </button>
            <button onClick={() => onMark(it.stop, "failed")} aria-label={`No entregado ${it.stop.label}`} className="rounded-lg bg-red-50 px-3 py-2 text-sm font-bold text-red-800">
              <X className="h-4 w-4" strokeWidth={3} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Menu({ onSkip, onExit }: { onSkip: () => void; onExit: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Más opciones" className="h-full rounded-xl bg-neutral-100 px-4 text-xl font-bold text-neutral-700">
        <Ellipsis className="h-5 w-5" aria-hidden />
      </button>
      {open && (
        <div className="absolute bottom-full right-0 mb-2 w-48 overflow-hidden rounded-xl bg-white shadow-xl ring-1 ring-black/10">
          <button
            onClick={() => {
              setOpen(false);
              onSkip();
            }}
            className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-medium hover:bg-neutral-50"
          >
            <SkipForward className="h-4 w-4" aria-hidden /> Saltar (dejar para el final)
          </button>
          <button onClick={onExit} className="flex w-full items-center gap-2 border-t border-neutral-100 px-4 py-3 text-left text-sm font-medium text-red-700 hover:bg-neutral-50">
            <LogOut className="h-4 w-4" aria-hidden /> Salir de la navegación
          </button>
        </div>
      )}
    </div>
  );
}

function Finished({ stops, onExit }: { stops: Stop[]; onExit: () => void }) {
  const ok = stops.filter((s) => s.outcome === "delivered" || (s.done && !s.outcome)).length;
  const failed = stops.filter((s) => s.outcome === "failed").length;
  return (
    <div className="py-2 text-center">
      <Flag className="mx-auto h-8 w-8 text-brand" aria-hidden />
      <p className="mt-1 text-2xl font-bold">¡Ruta terminada!</p>
      <p className="mt-1 text-neutral-600">
        {ok} {ok === 1 ? "entregada" : "entregadas"}
        {failed > 0 ? ` · ${failed} sin entregar` : ""}
      </p>
      <button onClick={onExit} className="mt-3 w-full rounded-xl bg-brand py-3.5 font-semibold text-white">
        Volver a la ruta
      </button>
    </div>
  );
}

/** Aviso de radar por delante, como en Google Maps. */
function RadarAlert({ distance, max }: { distance: number; max: number | null }) {
  return (
    <div role="status" className="flex items-center gap-2 rounded-2xl bg-white py-2 pr-3 pl-2 shadow-lg ring-2 ring-[#d93025]">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#d93025] text-white">
        <Cctv className="h-5 w-5" aria-hidden />
      </span>
      <div className="leading-tight">
        <p className="text-xs font-semibold text-[#d93025]">Radar{max ? ` · ${max}` : ""}</p>
        <p className="text-base font-bold tabular-nums">{formatDistance(distance)}</p>
      </div>
    </div>
  );
}

/** Velocidad actual (km/h) y, si se conoce, la señal del límite; en rojo si se pasa. */
function Speedometer({ speed, limit }: { speed: number | null; limit: number | null }) {
  const kmh = speed !== null && speed >= 0 ? Math.round(speed * 3.6) : null;
  const over = kmh !== null && limit !== null && kmh > limit + 2;
  return (
    <div className="flex flex-col items-center overflow-hidden rounded-2xl bg-white shadow-lg ring-1 ring-black/10" aria-live="off">
      {limit !== null && (
        <div className="px-2 pt-2" aria-label={`Límite ${limit} kilómetros por hora`}>
          <span className="flex h-11 w-11 items-center justify-center rounded-full border-[5px] border-[#d93025] bg-white text-base font-bold text-neutral-900">{limit}</span>
        </div>
      )}
      <div className={`flex w-full flex-col items-center px-2 py-1.5 ${over ? "bg-[#d93025] text-white" : "text-neutral-900"}`} aria-label={kmh === null ? "Velocidad desconocida" : `${kmh} kilómetros por hora`}>
        <span className="text-xl font-bold leading-none tabular-nums">{kmh ?? "–"}</span>
        <span className={`text-[10px] font-medium ${over ? "text-white/90" : "text-neutral-500"}`}>km/h</span>
      </div>
    </div>
  );
}

function RoundButton({ children, label, onClick, active = false }: { children: React.ReactNode; label: string; onClick: () => void; active?: boolean }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={`flex h-11 w-11 items-center justify-center rounded-full text-xl shadow-lg ${active ? "bg-amber-400" : "bg-white"}`}
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------------------------

type MapTarget = { location: LatLng; label: string };

const NO_RADARS: RouteRadar[] = [];

type NavMapProps = {
  radars: RouteRadar[];
  route: NavRoute | null;
  progress: NavProgress | null;
  fix: Fix | null;
  targets: MapTarget[];
  follow: boolean;
  onUserMove: () => void;
};

/** Mapa de la navegación: el de Google si se puede; si no (sin conexión), el propio. */
function NavMap(props: NavMapProps) {
  const gmaps = useGoogleMaps();
  if (gmaps.status === "ready" && gmaps.libs) return <GoogleNavMap libs={gmaps.libs} {...props} />;
  if (gmaps.status === "loading") return null;
  return <OfflineNavMap {...props} />;
}

/** Mapa propio (MapLibre, sin conexión) que sigue al vehículo, girado en el sentido de la marcha. */
function OfflineNavMap({ route, progress, fix, targets, radars, follow, onUserMove }: NavMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const view = useMapPrefs((s) => s.view);
  const iconStyle = useNavIconStyle();
  const iconRef = useRef(iconStyle);
  useEffect(() => {
    iconRef.current = iconStyle;
    const el = markerRef.current?.getElement();
    if (el) el.innerHTML = navIconSvg(iconStyle);
  }, [iconStyle]);
  const lastHeading = useRef(0);
  /** Punta de la flecha blanca del giro. */
  const headRef = useRef<Marker | null>(null);
  const [ready, setReady] = useState(false);
  const onUserMoveRef = useRef(onUserMove);
  useEffect(() => {
    onUserMoveRef.current = onUserMove;
  });

  useEffect(() => {
    let map: MapLibreMap | null = null;
    let cancelled = false;
    getStoredMap()
      .catch(() => null)
      .then((file) => {
        if (cancelled || !container.current) return;
        const first = useRoute.getState().start?.location ?? { lat: 37.389, lng: -5.9956 };
        map = new MapLibreMap({
          container: container.current,
          style: buildStyle(openArchive(file)),
          center: [first.lng, first.lat],
          zoom: 16,
          pitch: 50,
          maxZoom: 19,
          attributionControl: { compact: true },
        });
        map.on("dragstart", () => onUserMoveRef.current());
        map.on("load", () => {
          const m = map!;
          m.addSource("nav-done", { type: "geojson", data: empty() });
          m.addSource("nav-route", { type: "geojson", data: empty() });
          m.addSource("nav-arrow", { type: "geojson", data: empty() });
          m.addSource("nav-targets", { type: "geojson", data: empty() });
          const round = { "line-join": "round", "line-cap": "round" } as const;
          // Como en Google Maps: gris lo recorrido, azul lo que queda y flecha blanca en el giro.
          m.addLayer({ id: "nav-done-casing", type: "line", source: "nav-done", layout: round, paint: { "line-color": NAV_COLORS.doneCasing, "line-width": 12 } });
          m.addLayer({ id: "nav-done-line", type: "line", source: "nav-done", layout: round, paint: { "line-color": NAV_COLORS.done, "line-width": 8 } });
          m.addLayer({ id: "nav-route-casing", type: "line", source: "nav-route", layout: round, paint: { "line-color": NAV_COLORS.routeCasing, "line-width": 13 } });
          m.addLayer({ id: "nav-route-line", type: "line", source: "nav-route", layout: round, paint: { "line-color": NAV_COLORS.route, "line-width": 9 } });
          m.addLayer({ id: "nav-arrow-casing", type: "line", source: "nav-arrow", layout: round, paint: { "line-color": NAV_COLORS.arrowCasing, "line-width": 15 } });
          m.addLayer({ id: "nav-arrow-line", type: "line", source: "nav-arrow", layout: round, paint: { "line-color": NAV_COLORS.arrow, "line-width": 10 } });
          m.addLayer({
            id: "nav-targets-circle",
            type: "circle",
            source: "nav-targets",
            paint: { "circle-radius": 9, "circle-color": "#ea4335", "circle-stroke-color": "#fff", "circle-stroke-width": 3 },
          });
          m.addLayer({
            id: "nav-targets-label",
            type: "symbol",
            source: "nav-targets",
            layout: {
              "text-field": ["get", "label"],
              "text-font": ["Noto Sans Medium"],
              "text-size": 13,
              "text-offset": [0, 1.4],
              "text-allow-overlap": true,
            },
            paint: { "text-color": "#202124", "text-halo-color": "#fff", "text-halo-width": 2 },
          });
          const el = document.createElement("div");
          el.innerHTML = navIconSvg(iconRef.current);
          el.style.filter = "drop-shadow(0 1px 2px rgba(0,0,0,.35))";
          const head = document.createElement("div");
          head.innerHTML = `<svg width="34" height="29" viewBox="0 0 26 22" aria-hidden="true"><path d="M13 1 25 21H1Z" fill="${NAV_COLORS.arrow}" stroke="${NAV_COLORS.arrowCasing}" stroke-width="2" stroke-linejoin="round"/></svg>`;
          headRef.current = new Marker({ element: head, rotationAlignment: "map", pitchAlignment: "map" }).setLngLat([first.lng, first.lat]);
          markerRef.current = new Marker({ element: el, rotationAlignment: "map", pitchAlignment: "map" }).setLngLat([first.lng, first.lat]);
          mapRef.current = m;
          setReady(true);
        });
      });
    return () => {
      cancelled = true;
      mapRef.current = null;
      markerRef.current = null;
      headRef.current = null;
      setReady(false);
      map?.remove();
    };
  }, []);

  const along = progress && progress.distanceFromRoute < 30 ? Math.round(progress.along) : 0;
  const step = progress?.step ?? null;
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !ready) return;
    const set = (id: string, pts: [number, number][] | null) =>
      (m.getSource(id) as GeoJSONSource | undefined)?.setData(
        pts && pts.length >= 2
          ? { type: "FeatureCollection", features: [{ type: "Feature", geometry: { type: "LineString", coordinates: pts.map(([lat, lng]) => [lng, lat]) }, properties: {} }] }
          : empty(),
      );
    const { done, ahead } = route ? splitRoute(route, along) : { done: null, ahead: null };
    const arrow = route && step ? maneuverArrow(route, step) : null;
    set("nav-done", done);
    set("nav-route", ahead);
    set("nav-arrow", arrow);
    const head = headRef.current;
    if (!head) return;
    if (arrow) {
      const [a, b] = [arrow[arrow.length - 2], arrow[arrow.length - 1]];
      head.setLngLat([b[1], b[0]]).setRotation(bearingDeg(a, b));
      if (!head.getElement().isConnected) head.addTo(m);
    } else head.remove();
  }, [route, along, step, ready]);

  const targetsKey = targets.map((t) => `${t.location.lat},${t.location.lng},${t.label}`).join("|");
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !ready) return;
    (m.getSource("nav-targets") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: targetsKey
        ? targetsKey.split("|").map((t) => {
            const [lat, lng, ...rest] = t.split(",");
            const label = rest.join(",");
            const num = houseNumber(label);
            return {
              type: "Feature",
              geometry: { type: "Point", coordinates: [Number(lng), Number(lat)] },
              properties: { label: num !== null ? String(num) : "" },
            };
          })
        : [],
    });
  }, [targetsKey, ready]);

  useEffect(() => {
    const m = mapRef.current;
    if (!m || !ready || radars.length === 0) return;
    const markers = radars.map((r) => new Marker({ element: radarElement(r.max) }).setLngLat([r.lng, r.lat]).addTo(m));
    return () => markers.forEach((mk) => mk.remove());
  }, [radars, ready]);

  // Posición y cámara.
  useEffect(() => {
    const m = mapRef.current;
    const marker = markerRef.current;
    if (!m || !ready || !marker || !fix) return;
    const onRoute = progress && progress.distanceFromRoute < 30;
    const [lat, lng] = onRoute ? progress.point : [fix.lat, fix.lng];
    const moving = fix.speed !== null && fix.speed > 2 && fix.heading !== null;
    const heading = onRoute ? progress.bearing : moving ? fix.heading! : lastHeading.current;
    lastHeading.current = heading;
    marker.setLngLat([lng, lat]).setRotation(heading);
    if (!marker.getElement().isConnected) marker.addTo(m);
    if (!follow) return;
    const speed = fix.speed ?? 0;
    const zoom = speed > 22 ? 15 : speed > 14 ? 16 : 17;
    const h = m.getContainer().clientHeight;
    const north = view === "north";
    m.easeTo({
      center: [lng, lat],
      bearing: north ? 0 : heading,
      pitch: tiltFor(view),
      zoom,
      padding: { top: north ? 0 : h * 0.35, bottom: 0, left: 0, right: 0 },
      duration: 900,
      essential: true,
    });
  }, [fix, progress, follow, ready, view]);

  // MapLibre pone position: relative a su contenedor: el que ocupa la pantalla es el de fuera.
  return (
    <div className="absolute inset-0">
      <div ref={container} className="h-full w-full" />
    </div>
  );
}

/** Rumbo (grados) de a a b, ambos [lat, lng]. */
function bearingDeg(a: [number, number], b: [number, number]): number {
  const r = Math.PI / 180;
  const y = Math.sin((b[1] - a[1]) * r) * Math.cos(b[0] * r);
  const x = Math.cos(a[0] * r) * Math.sin(b[0] * r) - Math.sin(a[0] * r) * Math.cos(b[0] * r) * Math.cos((b[1] - a[1]) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}

function empty(): GeoJSON.FeatureCollection {
  return { type: "FeatureCollection", features: [] };
}
