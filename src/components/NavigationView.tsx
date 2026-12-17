"use client";

import {
  Check,
  CornerUpLeft,
  FlaskConical,
  Layers,
  Package,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import FailReasonSheet from "./FailReasonSheet";
import MapLayersSheet from "./MapLayersSheet";
import IncidentSheet, { type Incident } from "./nav/IncidentSheet";
import ManeuverBanner from "./nav/ManeuverBanner";
import {
  RadarAlert,
  RecenterButton,
  RoundButton,
  SpeedLimit,
} from "./nav/MapControls";
import NavMap, { NO_RADARS, type MapStop } from "./nav/NavMap";
import NavSheet from "./nav/NavSheet";
import {
  BrowseRow,
  Finished,
  GroupList,
  Menu,
  ViewedStop,
} from "./nav/StopPanels";
import {
  ArrivedSummary,
  DestinationCard,
  DestinationLine,
  IncidentButton,
  StopList,
  TripSummary,
} from "./nav/TripPanels";
import { useGoogleMaps } from "@/lib/googleMaps";
import { useMapPrefs } from "@/lib/mapPrefs";
import { nearestStreets, routeFrom } from "@/lib/graph/client";
import { metersBetween } from "@/lib/graph/router";
import {
  groupStops,
  groupSummary,
  houseNumber,
  placeItems,
  type GroupItem,
} from "@/lib/nav/group";
import { NavSession, type NavState } from "@/lib/nav/session";
import { simulatedFix, timeAtDistance } from "@/lib/nav/simulate";
import { formatDistance, type NavRoute } from "@/lib/nav/steps";
import { say, setMuted, stopSpeaking } from "@/lib/nav/voice";
import {
  annotateRoute,
  limitAt,
  loadSpeedData,
  nextRadar,
  radarWarning,
  type RouteSpeed,
} from "@/lib/nav/speedData";
import { pendingStops } from "@/lib/route";
import { useRoute } from "@/lib/store";
import { type LatLng, type Stop } from "@/lib/types";

/** En el modo simulado, segundos de ruta que avanza cada tic de 250 ms (×4 la velocidad real). */
const SIM_STEP_S = 1;
const MUTE_KEY = "reparto-muted";
/** Las demás paradas pendientes a menos de esto de ti salen en el mapa mientras navegas. */
const NEARBY_M = 500;

type Target = {
  key: string;
  location: LatLng;
  label: string;
  stops: Stop[];
  street: string;
  home: boolean;
};

const shortLabel = (label: string) => label.split(",")[0];

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

/** Navegación giro a giro dentro de la app, de parada en parada. */
/** Modo reparto: los pasos de cada parada (llegar, cobrar, entregar) los pone la app y se guardan en Konpify. */
export type RepartoNav = {
  /** Botones de la parada de destino. */
  actions(
    stop: Stop,
    ctx: { arrived: boolean; delivered(): void; failed(): void },
  ): React.ReactNode;
  /** Guarda «No entregado» en Konpify; false si no se pudo (la parada sigue pendiente). */
  onFail(stop: Stop, reason: string): Promise<boolean>;
  /** Panel de «Ruta terminada». */
  finished: React.ReactNode;
  /** Píldora que flota arriba, bajo el banner (lo ganado hoy). */
  isla?: React.ReactNode;
};

export default function NavigationView({
  onExit,
  reparto,
}: {
  onExit: () => void;
  reparto?: RepartoNav;
}) {
  const stops = useRoute((s) => s.stops);
  const start = useRoute((s) => s.start);
  const endMode = useRoute((s) => s.endMode);
  const updateStop = useRoute((s) => s.updateStop);
  const moveStop = useRoute((s) => s.moveStop);

  // La ruta se pide para el modo elegido en ese momento (coche o moto, bici o patín, a pie).
  const [session] = useState(
    () =>
      new NavSession(
        (from, heading, to) =>
          routeFrom(from, heading, to, useMapPrefs.getState().mode),
        say,
      ),
  );
  const mode = useMapPrefs((s) => s.mode);
  const driving = mode === "car";
  const nav = useSyncExternalStore(
    session.subscribe,
    session.getState,
    session.getState,
  );

  const [simulate, setSimulate] = useState(false);
  const [muted, setMutedState] = useState(() => readMuted());
  const [follow, setFollow] = useState(true);
  const [layers, setLayers] = useState(false);
  const gmaps = useGoogleMaps();
  const [gpsError, setGpsError] = useState<string | null>(null);
  /** Entregas fijadas al llegar a una calle (no cambian aunque se vayan marcando). */
  const [locked, setLocked] = useState<{
    key: string;
    ids: string[];
    street: string;
  } | null>(null);
  const [items, setItems] = useState<{ key: string; list: GroupItem[] } | null>(
    null,
  );
  const [homeReached, setHomeReached] = useState(false);
  /** Parada que se está mirando con las flechas (o tocando su punto en el mapa), distinta del destino. */
  const [viewId, setViewId] = useState<string | null>(null);
  /** Paradas de las que se está apuntando por qué no se entregaron. */
  const [failing, setFailing] = useState<Stop[] | null>(null);
  /** Aviso de lo último que se marcó, con «Deshacer». */
  const [toast, setToast] = useState<{ ids: string[]; text: string } | null>(
    null,
  );
  /** Alto del panel recogido: lo que flota sobre el mapa (límite de velocidad, «Centrar») va justo encima. */
  const [panelH, setPanelH] = useState(210);
  /** Panel inferior subido (lista de paradas y detalles) o recogido. */
  const [sheetOpen, setSheetOpen] = useState(false);
  const [incident, setIncident] = useState(false);

  // ---- Destino actual: el grupo fijado si le quedan entregas; si no, la siguiente calle; al final, volver.
  const pending = pendingStops(stops);
  const lockedLeft = locked
    ? pending.filter((s) => locked.ids.includes(s.id))
    : [];
  let target: Target | null = null;
  if (locked && lockedLeft.length > 0) {
    target = {
      key: locked.key,
      location: lockedLeft[0].location,
      label: lockedLeft[0].label,
      stops: lockedLeft,
      street: locked.street,
      home: false,
    };
  } else {
    // En reparto cada parada es un pedido con su cobro: se atienden de una en una, aunque compartan calle.
    const g = reparto
      ? pending[0]
        ? { stops: [pending[0]], street: "" }
        : undefined
      : groupStops(pending)[0];
    if (g)
      target = {
        key: g.stops[0].id,
        location: g.stops[0].location,
        label: g.stops[0].label,
        stops: g.stops,
        street: g.street,
        home: false,
      };
    else if (endMode === "return" && start && !homeReached) {
      target = {
        key: "home",
        location: start.location,
        label: start.label,
        stops: [],
        street: "",
        home: true,
      };
    }
  }
  const finished = target === null;

  // ---- Las demás paradas: con las flechas se repasan todas en orden, y las que quedan a menos
  // de 500 m de ti salen en el mapa, para marcarlas sin cambiar de destino.
  const targetIds = new Set(target?.stops.map((s) => s.id));
  const viewing =
    (viewId !== null &&
      !targetIds.has(viewId) &&
      stops.find((s) => s.id === viewId)) ||
    null;
  /** Orden de repaso: cada parada por su id, y null donde va el destino actual. */
  const order: (string | null)[] = [];
  for (const s of stops) {
    if (!targetIds.has(s.id)) order.push(s.id);
    else if (!order.includes(null)) order.push(null);
  }
  if (!order.includes(null)) order.push(null);
  const orderPos = order.indexOf(viewing ? viewing.id : null);
  const numberOf = (s: Stop) => stops.findIndex((x) => x.id === s.id) + 1;
  const here: LatLng | null = nav.fix
    ? { lat: nav.fix.lat, lng: nav.fix.lng }
    : null;
  const metersTo = (s: Stop) =>
    here
      ? metersBetween(here.lat, here.lng, s.location.lat, s.location.lng)
      : null;
  const nearby = here
    ? pending.filter(
        (s) => !targetIds.has(s.id) && (metersTo(s) ?? Infinity) <= NEARBY_M,
      )
    : [];
  const mapStops: MapStop[] = [
    ...nearby,
    ...(viewing && !nearby.some((s) => s.id === viewing.id) ? [viewing] : []),
  ].map((s) => ({
    id: s.id,
    location: s.location,
    label: String(numberOf(s)),
    done: s.done,
  }));

  // ---- Límites de velocidad y radares de la ruta (datos propios de OpenStreetMap).
  const [routeSpeed, setRouteSpeed] = useState<{
    route: NavRoute;
    speed: RouteSpeed;
  } | null>(null);
  useEffect(() => {
    const r = nav.route;
    if (!r || !driving) return; // límites y radares solo cuentan en coche
    let cancelled = false;
    loadSpeedData().then(
      (d) =>
        !cancelled &&
        d &&
        setRouteSpeed({ route: r, speed: annotateRoute(r, d) }),
    );
    return () => {
      cancelled = true;
    };
  }, [nav.route, driving]);
  const speedInfo =
    driving && routeSpeed && routeSpeed.route === nav.route
      ? routeSpeed.speed
      : null;
  const along =
    nav.route && nav.progress && nav.progress.distanceFromRoute < 30
      ? nav.progress.along
      : null;
  const limit =
    speedInfo && along !== null ? limitAt(nav.route!, speedInfo, along) : null;
  const radar =
    speedInfo && along !== null && nav.phase === "driving"
      ? nextRadar(speedInfo, along)
      : null;
  const announced = useRef(new Set<string>());
  const radarKey = radar ? `${radar.lat},${radar.lng}` : null;
  const radarDistance = radar?.distance ?? null;
  const radarMax = radar?.max ?? null;
  useEffect(() => {
    if (!radarKey || radarDistance === null) return;
    // Dos avisos por radar: uno lejos (500 m) y otro ya encima (200 m).
    const tramo = radarWarning(radarDistance);
    if (!tramo || announced.current.has(`${radarKey}:${tramo}`)) return;
    announced.current.add(`${radarKey}:${tramo}`);
    if (tramo === 200) announced.current.add(`${radarKey}:500`); // si se entra ya cerca, no se repite el lejano
    say(
      tramo === 200
        ? `Radar a ${Math.max(50, Math.round(radarDistance / 50) * 50)} metros${radarMax ? `, limitado a ${radarMax}` : ""}`
        : `Radar de velocidad a ${Math.round(radarDistance / 50) * 50} metros${radarMax ? `. Limitado a ${radarMax}` : ""}`,
    );
    try {
      navigator.vibrate?.(tramo === 200 ? [120, 60, 120] : 120);
    } catch {
      // sin vibración
    }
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
    session.setTarget({
      key: t.key,
      location: { lat: tLat, lng: tLng },
      alternatives: t.stops.slice(1).map((x) => x.location),
    });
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
          setLocked({
            key: t.key,
            ids: t.stops.map((x) => x.id),
            street: t.street,
          });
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
        .catch(() =>
          setItems({
            key: t.key,
            list: t.stops.map((stop) => ({
              stop,
              number: houseNumber(stop.label),
              side: null,
              ahead: 0,
            })),
          }),
        );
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
          heading:
            c.heading !== null && !Number.isNaN(c.heading) ? c.heading : null,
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
      if (from)
        session.update({
          ...from,
          accuracy: 5,
          heading: null,
          speed: null,
          time: Date.now(),
        });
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
      if (!("wakeLock" in navigator) || document.visibilityState !== "visible")
        return;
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

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(id);
  }, [toast]);

  // ---- Acciones.
  /** Pasa a mirar otra parada (null = volver al destino actual); el mapa deja de seguirte para enseñarla. */
  function view(id: string | null) {
    setViewId(id);
    setFollow(id === null);
  }
  const browse = (dir: 1 | -1) => {
    const next = order[orderPos + dir];
    if (next !== undefined) view(next);
  };
  function mark(
    list: Stop[],
    outcome: "delivered" | "failed",
    reason?: string,
  ) {
    for (const s of list)
      updateStop(s.id, {
        done: true,
        outcome,
        failReason: outcome === "failed" && reason ? reason : undefined,
      });
    const many = list.length > 1;
    const what = many
      ? `${list.length} paradas`
      : `Parada ${numberOf(list[0])}`;
    // En reparto no hay «Deshacer»: lo hecho ya está apuntado en Konpify.
    if (!reparto)
      setToast({
        ids: list.map((s) => s.id),
        text: `${what}: ${outcome === "delivered" ? "entregada" : "no entregada"}${many ? "s" : ""}`,
      });
    if (viewId !== null && list.some((s) => s.id === viewId)) view(null);
  }
  /** «No entregado»: antes de marcarla se pregunta el motivo. */
  const fail = (list: Stop[]) => setFailing(list);
  function undo(ids: string[]) {
    for (const id of ids)
      updateStop(id, {
        done: false,
        outcome: undefined,
        failReason: undefined,
      });
    setToast(null);
  }
  /** Una parada ya hecha vuelve a estar pendiente: queda la siguiente, sin cortar el trayecto actual. */
  function reopen(stop: Stop) {
    const all = useRoute.getState().stops;
    const from = all.findIndex((s) => s.id === stop.id);
    const lastTarget = target
      ? all.findLastIndex((s) => targetIds.has(s.id))
      : -1;
    updateStop(stop.id, {
      done: false,
      outcome: undefined,
      failReason: undefined,
    });
    if (lastTarget >= 0 && from >= 0)
      moveStop(stop.id, from < lastTarget ? lastTarget : lastTarget + 1);
    setToast(null);
    view(null);
  }
  /** Cambia el destino a la parada que se está mirando: pasa a ser la primera pendiente. */
  function navigateTo(stop: Stop) {
    setLocked(null);
    const firstPending = useRoute.getState().stops.findIndex((s) => !s.done);
    moveStop(stop.id, Math.max(0, firstPending));
    view(null);
  }
  function skip() {
    if (!target || target.home) return;
    setLocked(null);
    const last = useRoute.getState().stops.length - 1;
    for (const s of target.stops) moveStop(s.id, last);
    say(
      pending.length > target.stops.length
        ? "Parada dejada para el final"
        : "Es la última parada",
      true,
    );
  }
  function exit() {
    stopSpeaking();
    onExit();
  }
  /** Cambia cómo se va y recalcula la ruta desde donde estás. */
  const arrived = nav.phase === "arrived";
  const gpsProblem =
    !simulate && !("geolocation" in navigator)
      ? "Este navegador no da la ubicación. Prueba el modo simulado."
      : gpsError;
  // La lista se calculó al llegar: se cruza con las paradas de ahora (las ya marcadas desaparecen).
  const groupItems =
    target && items?.key === target.key
      ? items.list.flatMap((it) => {
          const now = target.stops.find((x) => x.id === it.stop.id);
          return now ? [{ ...it, stop: now }] : [];
        })
      : null;

  function onIncident(i: Incident) {
    setIncident(false);
    setSheetOpen(false);
    if (i === "no-entrega" && target && !target.home)
      fail(reparto ? [target.stops[0]] : target.stops);
    else if (i === "saltar") skip();
    else if (i === "recalcular") {
      say("Recalculando", true);
      session.retry();
    } else if (i === "salir") exit();
  }
  const closeSheet = useCallback((open: boolean) => setSheetOpen(open), []);

  // ---- Cabecera del panel (lo que se arrastra): tiempo, distancia y hora de llegada.
  const position =
    target && !target.home && target.stops[0]
      ? target.stops.length > 1
        ? `Paradas ${numberOf(target.stops[0])}–${numberOf(target.stops[0]) + target.stops.length - 1} de ${stops.length}`
        : `Parada ${numberOf(target.stops[0])} de ${stops.length}`
      : undefined;
  let header: React.ReactNode = null;
  if (!viewing && !finished && target)
    header =
      arrived && !target.home ? (
        <ArrivedSummary position={position} />
      ) : (
        <TripSummary
          progress={nav.progress}
          now={nav.fix?.time ?? null}
          position={position}
        />
      );

  // ---- Lo que se ve con el panel recogido: el destino y el botón principal.
  let peek: React.ReactNode = null;
  if (viewing) {
    peek = (
      <>
        <BrowseRow
          label={`Parada ${numberOf(viewing)} de ${stops.length}`}
          onPrev={orderPos > 0 ? () => browse(-1) : null}
          onNext={orderPos < order.length - 1 ? () => browse(1) : null}
        />
        <ViewedStop
          stop={viewing}
          meters={metersTo(viewing)}
          onDelivered={() => mark([viewing], "delivered")}
          onFailed={() => fail([viewing])}
          onReopen={() => reopen(viewing)}
          onNavigate={() => navigateTo(viewing)}
          onBack={() => view(null)}
          readOnly={Boolean(reparto)}
        />
      </>
    );
  } else if (finished) {
    peek = reparto ? (
      reparto.finished
    ) : (
      <Finished stops={stops} onExit={exit} />
    );
  } else if (target?.home) {
    peek = (
      <>
        <p className="mb-3 flex items-center gap-1.5 border-t border-neutral-100 pt-2 text-lg font-semibold">
          <CornerUpLeft className="h-5 w-5 shrink-0" aria-hidden />
          <span className="truncate">{target.label}</span>
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => setHomeReached(true)}
            className="min-h-14 rounded-2xl bg-brand text-lg font-bold text-white"
          >
            Terminar
          </button>
          <button
            onClick={exit}
            className="min-h-14 rounded-2xl bg-neutral-100 font-semibold text-neutral-700"
          >
            Salir
          </button>
        </div>
      </>
    );
  } else if (target) {
    peek = (
      <>
        {target.stops.length > 1 && arrived ? (
          <GroupList
            street={target.street}
            items={
              groupItems ??
              target.stops.map((stop) => ({
                stop,
                number: houseNumber(stop.label),
                side: null,
                ahead: 0,
              }))
            }
            onMark={(stop, outcome) =>
              outcome === "failed" ? fail([stop]) : mark([stop], outcome)
            }
          />
        ) : target.stops.length > 1 ? (
          <p className="mb-3 truncate border-t border-neutral-100 pt-2 text-lg font-semibold">
            {target.street} ·{" "}
            {target.stops.map((s) => houseNumber(s.label) ?? "s/n").join(", ")}
          </p>
        ) : (
          <DestinationLine stop={target.stops[0]} />
        )}

        {reparto && target.stops[0] ? (
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              {reparto.actions(target.stops[0], {
                arrived,
                delivered: () => mark([target.stops[0]], "delivered"),
                failed: () => fail([target.stops[0]]),
              })}
            </div>
            <Menu
              onSkip={skip}
              onExit={exit}
              onFail={() => fail([target.stops[0]])}
            />
          </div>
        ) : (
          <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
            {target.stops.length > 1 && !arrived ? (
              <button
                onClick={() => session.arrive()}
                className="col-span-2 flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-brand font-semibold text-white"
              >
                <Package className="h-5 w-5" aria-hidden /> Ya estoy: ver
                entregas
              </button>
            ) : target.stops.length > 1 ? (
              <button
                onClick={() => mark(target.stops, "delivered")}
                className="col-span-2 flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-brand font-semibold text-white"
              >
                <Check className="h-5 w-5" aria-hidden /> Todas entregadas
              </button>
            ) : (
              <>
                <button
                  onClick={() => mark([target.stops[0]], "delivered")}
                  className="flex min-h-14 items-center justify-center gap-1.5 rounded-2xl bg-brand text-lg font-bold text-white"
                >
                  <Check className="h-5 w-5" strokeWidth={3} aria-hidden />{" "}
                  Entregado
                </button>
                <button
                  onClick={() => fail([target.stops[0]])}
                  className="flex min-h-14 items-center justify-center gap-1.5 rounded-2xl bg-red-50 font-semibold text-red-800"
                >
                  <X className="h-5 w-5" aria-hidden /> No entregado
                </button>
              </>
            )}
            <Menu onSkip={skip} onExit={exit} />
          </div>
        )}
      </>
    );
  }

  // ---- Lo que aparece al subir el panel: destino actual, paradas cerca, orden de la ruta e incidencias.
  const destino =
    !viewing && target && !target.home && target.stops.length === 1
      ? target.stops[0]
      : null;
  const body =
    stops.length > 0 ? (
      <div className="pt-1">
        {destino && (
          <DestinationCard
            stop={destino}
            number={numberOf(destino)}
            total={stops.length}
            meters={
              arrived ? 0 : (nav.progress?.remainingMeters ?? metersTo(destino))
            }
          />
        )}
        {nearby.length > 0 && !viewing && (
          <div
            className="mt-4"
            aria-label="Otras paradas a menos de 500 metros"
          >
            <p className="text-sm font-semibold text-neutral-600">
              Cerca de ti
            </p>
            <div className="-mx-4 mt-1.5 flex gap-1.5 overflow-x-auto px-4 pb-1">
              {nearby.map((s) => (
                <button
                  key={s.id}
                  onClick={() => (setSheetOpen(false), view(s.id))}
                  className="flex min-h-12 shrink-0 items-center gap-1.5 rounded-full bg-brand-soft py-1 pr-3 pl-1.5 text-sm font-semibold text-brand-dark"
                >
                  <span className="flex h-7 min-w-7 items-center justify-center rounded-full bg-brand px-1 text-xs text-white">
                    {numberOf(s)}
                  </span>
                  <span className="max-w-32 truncate">
                    {shortLabel(s.label)}
                  </span>
                  <span className="font-medium text-brand-dark/70">
                    {formatDistance(metersTo(s) ?? 0)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
        <StopList
          stops={stops}
          currentIds={targetIds}
          onPick={(id) => {
            setSheetOpen(false);
            view(targetIds.has(id) ? null : id);
          }}
        />
        {target && !target.home && !finished && (
          <IncidentButton onClick={() => setIncident(true)} />
        )}
      </div>
    ) : undefined;

  const floatBottom = panelH + 12;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#e8ece9] text-neutral-900">
      <NavMap
        route={finished ? null : nav.route}
        progress={nav.progress}
        fix={nav.fix}
        targets={
          target?.stops ??
          (target ? [{ location: target.location, label: target.label }] : [])
        }
        radars={speedInfo?.radars ?? NO_RADARS}
        stops={mapStops}
        selectedId={viewing?.id ?? null}
        onPickStop={view}
        focus={viewing?.location ?? null}
        bottomInset={panelH}
        follow={follow}
        onUserMove={() => setFollow(false)}
      />

      {/* Banner de la próxima maniobra y botones del mapa. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 px-3 pt-[max(env(safe-area-inset-top),0.75rem)]">
        <div className="pointer-events-auto mx-auto max-w-md">
          <ManeuverBanner
            state={nav}
            finished={finished}
            gpsError={gpsProblem}
            home={Boolean(target?.home)}
          />
        </div>
        <div className="pointer-events-auto mx-auto mt-2 flex max-w-md flex-col items-end gap-2">
          <RoundButton
            label={muted ? "Activar voz" : "Silenciar voz"}
            onClick={() => setMutedState((m) => !m)}
          >
            {muted ? (
              <VolumeX className="h-5 w-5" aria-hidden />
            ) : (
              <Volume2 className="h-5 w-5" aria-hidden />
            )}
          </RoundButton>
          <RoundButton label="Capas del mapa" onClick={() => setLayers(true)}>
            <Layers className="h-5 w-5" aria-hidden />
          </RoundButton>
          <RoundButton
            label={simulate ? "Usar GPS real" : "Simular el trayecto"}
            onClick={() => setSimulate((v) => !v)}
            active={simulate}
          >
            <FlaskConical className="h-5 w-5" aria-hidden />
          </RoundButton>
        </div>
      </div>

      {/* Límite de la vía y tu velocidad, abajo a la izquierda (solo en coche o moto). */}
      {nav.fix && !finished && driving && (
        <div
          style={{ bottom: floatBottom }}
          className="pointer-events-none absolute left-3 z-10 flex flex-col items-start gap-2"
        >
          {radar && <RadarAlert distance={radar.distance} max={radar.max} />}
          <SpeedLimit speed={nav.fix.speed} limit={limit} />
        </div>
      )}

      {!follow && (
        <RecenterButton bottom={floatBottom} onClick={() => view(null)} />
      )}

      {layers && (
        <MapLayersSheet
          navigation
          offline={gmaps.status !== "ready"}
          onClose={() => setLayers(false)}
        />
      )}

      <NavSheet
        open={sheetOpen}
        onOpenChange={closeSheet}
        onPeekHeight={setPanelH}
        header={header}
        peek={
          <>
            {toast && (
              <p
                role="status"
                className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-neutral-900 px-3 py-2 text-sm text-white"
              >
                <span className="truncate">{toast.text}</span>
                <button
                  onClick={() => undo(toast.ids)}
                  className="flex min-h-10 shrink-0 items-center gap-1 font-semibold text-sol"
                >
                  <Undo2 className="h-4 w-4" aria-hidden /> Deshacer
                </button>
              </p>
            )}
            {peek}
          </>
        }
      >
        {body}
      </NavSheet>

      {incident && (
        <IncidentSheet
          canFail={Boolean(target && !target.home)}
          onPick={onIncident}
          onCancel={() => setIncident(false)}
        />
      )}

      {failing && (
        <FailReasonSheet
          title={
            failing.length > 1 ? `${failing.length} entregas` : failing[0].label
          }
          onConfirm={(reason) => {
            if (!reparto) {
              mark(failing, "failed", reason);
              setFailing(null);
              return;
            }
            void reparto.onFail(failing[0], reason).then((ok) => {
              if (ok) mark(failing, "failed", reason);
              setFailing(null);
            });
          }}
          onCancel={() => setFailing(null)}
        />
      )}
    </div>
  );
}
