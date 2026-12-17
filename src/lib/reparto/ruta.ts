import { create } from "zustand";
import { demoProvider, localProvider } from "../providers";
import { optimizeStops, START_ID, type CachedMatrix } from "../route";
import { useRoute } from "../store";
import type { StartPoint, Stop } from "../types";
import { ErrorReparto, nuevaClave, reparto } from "./cliente";
import { alRecuperar, COPIA_RUTA, guardarCopia, leerCopia } from "./copia";
import { useEntregas } from "./entregas";
import { direccion } from "./formato";
import { situar, type Situada } from "./situar";
import type { Entrega } from "./tipos";

/** La ruta abierta del repartidor en Konpify: sus paradas pendientes, en orden. */
export type RutaKonpify = {
  id: string;
  status: "borrador" | "en_curso" | "terminada";
  started_at: string | null;
  stops: Entrega[];
  done: number;
  failed: number;
  collected: Record<string, number>;
};

/** Minutos que se pasan en cada puerta (aparcar, subir, cobrar), para las horas estimadas. */
export const MINUTOS_POR_PARADA = 3;

const CLAVE_MANUAL = "reparto-orden-manual";
const leerManual = (rutaId: string) => {
  try {
    return localStorage.getItem(CLAVE_MANUAL) === rutaId;
  } catch {
    return false;
  }
};
const guardarManual = (rutaId: string | null) => {
  try {
    if (rutaId) localStorage.setItem(CLAVE_MANUAL, rutaId);
    else localStorage.removeItem(CLAVE_MANUAL);
  } catch {
    // sin almacenamiento: el orden manual dura lo que dure la pantalla
  }
};

/** Una entrega situada → parada del motor de rutas de RutaVoz (el id de la parada es el de la entrega). */
export function aParada(e: Entrega, s: Situada): Stop {
  const d = direccion(e.address);
  // En la navegación: calle y número arriba; debajo, bloque, piso, puerta y código postal, y el pedido.
  return {
    id: e.id,
    label: d.calle || e.order.name,
    location: s.location,
    position: "auto",
    serviceMinutes: MINUTOS_POR_PARADA,
    done: false,
    notes: [d.resto, e.order.name].filter(Boolean).join(" · "),
  };
}

/** Orden propuesto por el optimizador, saliendo del punto de salida y sin volver. */
export function ordenOptimo(paradas: Stop[], matriz: CachedMatrix): string[] {
  return optimizeStops(paradas, matriz, "open").map((s) => s.id);
}

export const mismoOrden = (a: string[], b: string[]) =>
  a.length === b.length && a.every((x, i) => x === b[i]);

/** Mueve un id dentro de la lista (para arrastrar y para subir o bajar). */
export function mover(ids: string[], id: string, a: number): string[] {
  const de = ids.indexOf(id);
  if (de === -1) return ids;
  const sig = [...ids];
  sig.splice(de, 1);
  sig.splice(Math.max(0, Math.min(a, sig.length)), 0, id);
  return sig;
}

async function matrizDe(
  salida: StartPoint,
  paradas: Stop[],
): Promise<CachedMatrix> {
  const puntos = [salida.location, ...paradas.map((p) => p.location)];
  const ids = [START_ID, ...paradas.map((p) => p.id)];
  try {
    return {
      ids,
      seconds: (await localProvider.getMatrix(puntos)).matrix,
      source: "local",
    };
  } catch {
    // Sin el mapa de calles (primera vez sin conexión): estimación en línea recta.
    return {
      ids,
      seconds: (await demoProvider.getMatrix(puntos)).matrix,
      source: "demo",
    };
  }
}

type Estado = {
  ruta: RutaKonpify | null;
  /** Paradas en el orden actual (las que no se han podido situar van al final). */
  paradas: Entrega[];
  /** Entregas cuya dirección no está en el mapa: se reparten, pero sin ruta calculada. */
  sinSituar: string[];
  aproximadas: string[];
  /** El repartidor ha cambiado el orden a mano: no se vuelve a proponer otro hasta que lo pida. */
  manual: boolean;
  cargando: boolean;
  guardando: boolean;
  error: string | null;

  cargar(salida: StartPoint): Promise<void>;
  reordenar(ids: string[]): Promise<void>;
  optimizar(): Promise<void>;
  iniciar(): Promise<boolean>;
};

/** La ruta de Konpify; sin señal, la última guardada en el teléfono, sin las paradas que ya se han cerrado aquí. */
async function leerRuta(): Promise<RutaKonpify | null> {
  try {
    const { route } = await reparto<{ route: RutaKonpify | null }>(
      "GET",
      "ruta",
    );
    guardarCopia(COPIA_RUTA, route);
    return route;
  } catch (e) {
    const copia =
      e instanceof ErrorReparto && (e.estado === 0 || e.estado >= 500)
        ? leerCopia<RutaKonpify | null>(COPIA_RUTA)
        : null;
    if (!copia) throw e;
    if (!copia.datos) return null;
    const estado = new Map(
      useEntregas.getState().entregas.map((x) => [x.id, x.status]),
    );
    const abiertas = copia.datos.stops.filter(
      (x) => !["entregada", "fallida"].includes(estado.get(x.id) ?? x.status),
    );
    return {
      ...copia.datos,
      stops: alRecuperar({ en: copia.en, datos: abiertas }, Date.now()),
    };
  }
}

const mensaje = (e: unknown) =>
  e instanceof ErrorReparto
    ? e.message
    : "Algo ha fallado. Inténtalo de nuevo.";

export const useRuta = create<Estado>()((set, get) => {
  /** Guarda el orden en Konpify y deja el motor de rutas con las mismas paradas en el mismo orden. */
  async function aplicarOrden(ids: string[], optimizado: boolean) {
    const { ruta, paradas } = get();
    if (!ruta) return;
    const porId = new Map(paradas.map((e) => [e.id, e]));
    const ordenadas = ids.map((id) => porId.get(id)!).filter(Boolean);
    set({ paradas: ordenadas, guardando: true, error: null });
    const motor = useRoute.getState();
    const enMotor = new Map(motor.stops.map((s) => [s.id, s]));
    motor.setStops(
      ids.flatMap((id) => (enMotor.has(id) ? [enMotor.get(id)!] : [])),
      optimizado,
    );
    try {
      await reparto("PUT", "ruta/orden", {
        cuerpo: { route_id: ruta.id, delivery_ids: ids },
        idem: nuevaClave(),
      });
    } catch (e) {
      set({ error: `No se pudo guardar el orden. ${mensaje(e)}` });
    } finally {
      set({ guardando: false });
    }
  }

  return {
    ruta: null,
    paradas: [],
    sinSituar: [],
    aproximadas: [],
    manual: false,
    cargando: false,
    guardando: false,
    error: null,

    async cargar(salida) {
      set({ cargando: true, error: null });
      try {
        const route = await leerRuta();
        const motor = useRoute.getState();
        if (!route || route.stops.length === 0) {
          motor.setStops([], false);
          motor.setMatrix(null);
          set({
            ruta: route,
            paradas: [],
            sinSituar: [],
            aproximadas: [],
            manual: false,
          });
          return;
        }
        const situadas = await Promise.all(
          route.stops.map((e) => situar(e).catch(() => null)),
        );
        const conSitio = route.stops.filter((_, i) => situadas[i]);
        const sinSitio = route.stops.filter((_, i) => !situadas[i]);
        const paradasMotor = route.stops.flatMap((e, i) =>
          situadas[i] ? [aParada(e, situadas[i]!)] : [],
        );
        const matriz = await matrizDe(salida, paradasMotor);
        motor.setStart(salida);
        motor.setEndMode("open");
        motor.setStops(paradasMotor, false);
        motor.setMatrix(matriz);

        const manual = leerManual(route.id);
        set({
          ruta: route,
          paradas: [...conSitio, ...sinSitio],
          sinSituar: sinSitio.map((e) => e.id),
          aproximadas: route.stops
            .filter((_, i) => situadas[i]?.aproximada)
            .map((e) => e.id),
          manual,
        });
        // Mientras no lo cambie a mano (y antes de salir), se propone el mejor orden cada vez que entra un pedido.
        if (!manual && route.status === "borrador" && paradasMotor.length > 1) {
          const propuesto = [
            ...ordenOptimo(paradasMotor, matriz),
            ...sinSitio.map((e) => e.id),
          ];
          if (
            !mismoOrden(
              propuesto,
              route.stops.map((e) => e.id),
            )
          )
            await aplicarOrden(propuesto, true);
          else motor.setStops(paradasMotor, true);
        }
      } catch (e) {
        set({ error: mensaje(e) });
      } finally {
        set({ cargando: false });
      }
    },

    async reordenar(ids) {
      const { ruta } = get();
      if (!ruta) return;
      guardarManual(ruta.id);
      set({ manual: true });
      await aplicarOrden(ids, false);
    },

    async optimizar() {
      const { ruta, sinSituar } = get();
      const motor = useRoute.getState();
      if (!ruta || !motor.matrix) return;
      guardarManual(null);
      set({ manual: false });
      await aplicarOrden(
        [...ordenOptimo(motor.stops, motor.matrix), ...sinSituar],
        true,
      );
    },

    async iniciar() {
      const { ruta } = get();
      if (!ruta) return false;
      set({ guardando: true, error: null });
      try {
        const { route } = await reparto<{
          started: number;
          route: RutaKonpify | null;
        }>("POST", "ruta/iniciar", {
          cuerpo: { route_id: ruta.id },
          idem: nuevaClave(),
        });
        if (route) {
          const porId = new Map(route.stops.map((e) => [e.id, e]));
          set((s) => ({
            ruta: route,
            paradas: s.paradas.map((e) => porId.get(e.id) ?? e),
          }));
        }
        return true;
      } catch (e) {
        set({ error: mensaje(e) });
        return false;
      } finally {
        set({ guardando: false });
      }
    },
  };
});

const ABIERTAS = new Set(["aceptada", "en_camino", "en_destino"]);

/**
 * Paradas de la ruta cuya entrega ya está cerrada (entregada, fallida, cancelada o quitada): se marcan como
 * hechas en el motor para que el mapa deje de pintar el camino hacia ellas sin esperar a recargar «Mi ruta».
 */
export function paradasCerradas(stops: Stop[], entregas: Entrega[]): string[] {
  const abiertas = new Set(
    entregas.filter((e) => ABIERTAS.has(e.status)).map((e) => e.id),
  );
  return stops
    .filter((s) => !s.done && s.id !== START_ID && !abiertas.has(s.id))
    .map((s) => s.id);
}

if (typeof window !== "undefined") {
  useEntregas.subscribe((s) => {
    if (s.cargadoEn === null) return; // Sin la lista no se sabe qué está cerrado.
    const motor = useRoute.getState();
    for (const id of paradasCerradas(motor.stops, s.entregas))
      motor.updateStop(id, { done: true });
  });
}
