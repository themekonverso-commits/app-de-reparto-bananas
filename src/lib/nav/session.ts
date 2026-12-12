/**
 * Una navegación en curso hacia un destino: pide la ruta, sigue el GPS, dice las indicaciones,
 * recalcula si uno se desvía y avisa al llegar. No sabe nada de la pantalla ni de la lista de paradas.
 */

import type { RoutePath } from "../graph/router.ts";
import type { LatLng } from "../types";
import { NavTracker, type Fix, type NavProgress } from "./engine.ts";
import { buildRoute, type NavRoute } from "./steps.ts";

export type RouteFn = (from: LatLng, heading: number | null, to: LatLng) => Promise<RoutePath | null>;

export interface NavTarget {
  /** Identifica el destino (para no recalcular si no cambia). */
  key: string;
  location: LatLng;
  /**
   * Otros puntos que también valen como destino (entregas de la misma calle): se va al que antes
   * se llega, para no pasar de largo por un portal y tener que volver andando.
   */
  alternatives?: LatLng[];
}

export type NavPhase = "waiting-gps" | "routing" | "driving" | "arrived" | "no-route" | "idle";

export interface NavState {
  phase: NavPhase;
  target: NavTarget | null;
  route: NavRoute | null;
  progress: NavProgress | null;
  fix: Fix | null;
  rerouting: boolean;
  error: string | null;
}

/** No se recalcula más a menudo que esto. */
const REROUTE_EVERY_MS = 5000;

export class NavSession {
  private state: NavState = { phase: "idle", target: null, route: null, progress: null, fix: null, rerouting: false, error: null };
  private tracker: NavTracker | null = null;
  private request = 0;
  private lastReroute = -Infinity;
  private listeners = new Set<() => void>();
  private readonly routeFn: RouteFn;
  private readonly say: (text: string, interrupt?: boolean) => void;

  constructor(routeFn: RouteFn, say: (text: string, interrupt?: boolean) => void) {
    this.routeFn = routeFn;
    this.say = say;
  }

  getState = (): NavState => this.state;

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  private set(patch: Partial<NavState>) {
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) fn();
  }

  /** Cambia el destino (o lo quita con null). Si ya se sabe dónde está uno, pide la ruta en seguida. */
  setTarget(target: NavTarget | null): void {
    this.request++;
    this.tracker = null;
    if (!target) return this.set({ phase: "idle", target: null, route: null, progress: null, rerouting: false, error: null });
    this.set({ target, route: null, progress: null, rerouting: false, error: null, phase: this.state.fix ? "routing" : "waiting-gps" });
    if (this.state.fix) void this.fetchRoute(this.state.fix, false);
  }

  /** Marca la llegada a mano ("ya estoy aquí"). */
  arrive(): void {
    if (this.state.target) this.set({ phase: "arrived" });
  }

  /** Vuelve a pedir la ruta desde donde se está (tras "no hay camino" o al cambiar de coche a bici o a pie). */
  retry(): void {
    if (this.state.target && this.state.fix) void this.fetchRoute(this.state.fix, false);
  }

  update(fix: Fix): void {
    const { target, phase } = this.state;
    if (!target) return this.set({ fix });
    if (phase === "waiting-gps") {
      this.set({ fix, phase: "routing" });
      void this.fetchRoute(fix, false);
      return;
    }
    if (!this.tracker || phase === "arrived") return this.set({ fix });

    const p = this.tracker.update(fix);
    if (p.speak) this.say(p.speak, true);
    const patch: Partial<NavState> = { fix, progress: p };
    if (p.arrived && phase === "driving") patch.phase = "arrived";
    this.set(patch);

    if (p.offRoute && !this.state.rerouting && fix.time - this.lastReroute >= REROUTE_EVERY_MS) {
      this.lastReroute = fix.time;
      this.set({ rerouting: true });
      this.say("Recalculando", true);
      void this.fetchRoute(fix, true);
    }
  }

  private async fetchRoute(fix: Fix, reroute: boolean): Promise<void> {
    const target = this.state.target;
    if (!target) return;
    const id = ++this.request;
    if (!reroute) this.set({ phase: "routing", error: null });
    let path: RoutePath | null = null;
    let goal = target.location;
    let error: string | null = null;
    const from = { lat: fix.lat, lng: fix.lng };
    const heading = fix.speed !== null && fix.speed > 2 ? fix.heading : null;
    for (const to of [target.location, ...(target.alternatives ?? [])]) {
      try {
        const p = await this.routeFn(from, heading, to);
        if (p && (!path || p.seconds < path.seconds)) {
          path = p;
          goal = to;
        }
      } catch (e) {
        error = e instanceof Error ? e.message : String(e);
      }
      if (id !== this.request) return;
    }
    if (id !== this.request) return; // el destino cambió mientras tanto
    if (!path) {
      if (reroute) return this.set({ rerouting: false }); // se sigue con la ruta anterior y se reintenta luego
      return this.set({ phase: "no-route", error: error ?? "No hay camino hasta esta parada." });
    }
    const route = buildRoute(path, goal);
    this.tracker = new NavTracker(route);
    const p = this.tracker.update(fix);
    if (p.speak) this.say(p.speak, reroute);
    this.set({ route, progress: p, rerouting: false, error: null, phase: p.arrived ? "arrived" : "driving" });
  }
}
