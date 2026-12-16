import { create } from "zustand";
import { ErrorReparto, nuevaClave, reparto } from "./cliente";
import type { Entrega } from "./tipos";

type Estado = {
  entregas: Entrega[];
  /** null hasta la primera respuesta. */
  cargadoEn: number | null;
  /** Fallo de la última consulta (sin conexión, sesión caducada…). */
  error: ErrorReparto | null;
  /** Entregas con una acción en marcha (para bloquear sus botones). */
  ocupadas: Record<string, true>;

  cargar(): Promise<Entrega[] | null>;
  aceptar(id: string): Promise<void>;
  rechazar(id: string, motivo: string): Promise<void>;
};

async function accion(id: string, set: (f: (s: Estado) => Partial<Estado>) => void, fn: () => Promise<unknown>) {
  set((s) => ({ ocupadas: { ...s.ocupadas, [id]: true } }));
  try {
    await fn();
  } finally {
    set((s) => {
      const { [id]: _fuera, ...resto } = s.ocupadas;
      void _fuera;
      return { ocupadas: resto };
    });
  }
}

let cargando: Promise<Entrega[] | null> | null = null;

/** Las entregas del repartidor: por aceptar, en curso y cerradas hoy. Una sola fuente para toda la app. */
export const useEntregas = create<Estado>()((set, get) => ({
  entregas: [],
  cargadoEn: null,
  error: null,
  ocupadas: {},

  cargar() {
    cargando ??= reparto<{ deliveries: Entrega[] }>("GET", "entregas?estado=hoy")
      .then(({ deliveries }) => {
        set({ entregas: deliveries, cargadoEn: Date.now(), error: null });
        return deliveries;
      })
      .catch((e) => {
        set({ error: e instanceof ErrorReparto ? e : new ErrorReparto(0, "error", "Algo ha fallado.") });
        return null;
      })
      .finally(() => (cargando = null));
    return cargando;
  },

  async aceptar(id) {
    // La clave se crea una vez por intento: si la red corta la respuesta, repetirla no acepta dos veces.
    const idem = nuevaClave();
    await accion(id, set, async () => {
      try {
        const { delivery } = await reparto<{ delivery: Entrega }>("POST", `entregas/${id}/aceptar`, { idem });
        set((s) => ({ entregas: s.entregas.map((e) => (e.id === id ? delivery : e)) }));
      } finally {
        void get().cargar();
      }
    });
  },

  async rechazar(id, motivo) {
    const idem = nuevaClave();
    await accion(id, set, async () => {
      try {
        await reparto("POST", `entregas/${id}/rechazar`, { cuerpo: { motivo }, idem });
        set((s) => ({ entregas: s.entregas.filter((e) => e.id !== id) }));
      } finally {
        void get().cargar();
      }
    });
  },
}));

/** De una lista a la siguiente: los pedidos recién asignados que antes no estaban. */
export function nuevasAsignadas(antes: Set<string>, ahora: Entrega[]): Entrega[] {
  return ahora.filter((e) => e.status === "asignada" && !antes.has(e.id));
}
