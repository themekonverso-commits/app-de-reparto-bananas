import { create } from "zustand";
import { useRoute } from "../store";
import { ErrorReparto, nuevaClave, reparto } from "./cliente";
import { almacenIndexedDB, crearCola, type AccionCola, type Resultado, type TipoAccion } from "./cola";
import { alRecuperar, COPIA_ENTREGAS, guardarCopia, leerCopia, paraGuardar } from "./copia";
import { conPendientes, prever } from "./prever";
import { olvidarSitio } from "./situar";
import { EN_CURSO, type Entrega } from "./tipos";

type Estado = {
  entregas: Entrega[];
  /** null hasta la primera respuesta (o la primera copia guardada). */
  cargadoEn: number | null;
  /** Lo que se ve viene de la copia del teléfono, no de Konpify. */
  deCopia: boolean;
  /** Fallo de la última consulta (sin conexión, sesión caducada…). */
  error: ErrorReparto | null;
  /** Entregas con una acción en marcha (para bloquear sus botones). */
  ocupadas: Record<string, true>;
  /** Entregas con un paso guardado en el teléfono que Konpify aún no ha confirmado. */
  pendientes: Record<string, TipoAccion>;
  /** Un paso que salió de la cola y Konpify rechazó (p. ej. «Este pedido ya no es tuyo»). */
  avisoCola: string | null;

  cargar(): Promise<Entrega[] | null>;
  aceptar(id: string): Promise<Resultado>;
  rechazar(id: string, motivo: string): Promise<Resultado>;
  /** «He llegado»: en camino → en la puerta. */
  llegar(id: string): Promise<Resultado>;
  /** Apunta en Konpify un cobro que el repartidor ya ha hecho en mano o con el datáfono. No mueve dinero. */
  cobrar(id: string, metodo: "efectivo" | "datafono"): Promise<Resultado>;
  entregar(id: string): Promise<Resultado>;
  /** «No entregado», con el motivo. */
  fallar(id: string, motivo: string): Promise<Resultado>;
  /** Vuelve la señal: se envía lo que haya en cola. */
  enviarPendientes(): Promise<void>;
  cerrarAvisoCola(): void;
};

export const NOMBRE_ACCION: Record<TipoAccion, string> = {
  aceptar: "Aceptar",
  rechazar: "Rechazar",
  llegar: "He llegado",
  cobrar: "Cobro",
  entregar: "Entrega",
  fallar: "No entregado",
};

let cargando: Promise<Entrega[] | null> | null = null;

/** Las entregas del repartidor: por aceptar, en curso y cerradas hoy. Una sola fuente para toda la app. */
export const useEntregas = create<Estado>()((set, get) => {
  /** Al cerrar un pedido, su dirección deja de estar en el móvil (lista, caché de mapa y motor de rutas). */
  function olvidar(e: Entrega | undefined) {
    if (!e) return;
    olvidarSitio(e);
    const motor = useRoute.getState();
    if (motor.stops.some((s) => s.id === e.id)) motor.updateStop(e.id, { label: `Pedido ${e.order.name}`, notes: "" });
  }

  const poner = (lista: Entrega[]) => {
    // Los pedidos cerrados se quedan sin nombre, teléfono ni dirección, también en pantalla.
    const entregas = paraGuardar(lista);
    set({ entregas });
    guardarCopia(COPIA_ENTREGAS, entregas);
    // El motor de rutas guarda sus paradas en el teléfono: las que ya no están en reparto se quedan sin dirección.
    const abiertas = new Set(entregas.filter((e) => EN_CURSO.includes(e.status)).map((e) => e.id));
    const motor = useRoute.getState();
    for (const s of motor.stops) {
      if (!abiertas.has(s.id) && !s.label.startsWith("Pedido")) motor.updateStop(s.id, { label: `Pedido ${s.notes ?? ""}`.trim(), notes: "" });
    }
  };

  const cola = crearCola<{ delivery?: Entrega }>({
    almacen: almacenIndexedDB(),
    enviar: (a) => reparto<{ delivery?: Entrega }>("POST", `entregas/${a.entregaId}/${a.accion}`, { cuerpo: a.cuerpo, idem: a.clave }),
    alConfirmar(a, r) {
      const lista = get().entregas;
      if (a.accion === "rechazar") poner(lista.filter((e) => e.id !== a.entregaId));
      else if (r?.delivery) poner(lista.map((e) => (e.id === a.entregaId ? r.delivery! : e)));
    },
    alRechazar(a, error) {
      const nombre = get().entregas.find((e) => e.id === a.entregaId)?.order.name ?? "";
      set({ avisoCola: `${NOMBRE_ACCION[a.accion]} del pedido ${nombre} no se pudo enviar: ${error.message}`.replace("  ", " ") });
      void get().cargar();
    },
    alCambiar(p) {
      set({ pendientes: Object.fromEntries(p.map((a) => [a.entregaId, a.accion])) });
    },
  });

  /** Un paso de la entrega: se guarda, se intenta enviar y, si no hay señal, se queda en cola y se ve ya hecho. */
  async function paso(id: string, accion: TipoAccion, cuerpo?: unknown): Promise<Resultado> {
    const antes = get().entregas.find((e) => e.id === id);
    const a: Omit<AccionCola, "orden"> = { clave: nuevaClave(), entregaId: id, accion, cuerpo };
    set((s) => ({ ocupadas: { ...s.ocupadas, [id]: true } }));
    try {
      const resultado = await cola.encolar(a);
      if (resultado === "en_cola" && antes) {
        const previsto = prever(antes, a);
        poner(get().entregas.flatMap((e) => (e.id === id ? (previsto ? [previsto] : []) : [e])));
      }
      if (accion === "entregar" || accion === "fallar") olvidar(antes);
      if (resultado === "enviada" && (accion === "aceptar" || accion === "rechazar")) void get().cargar();
      return resultado;
    } catch (e) {
      // Konpify dijo que no: lo que haya en pantalla está viejo.
      if (!(e instanceof ErrorReparto) || e.codigo !== "pendiente_de_enviar") void get().cargar();
      throw e;
    } finally {
      set((s) => {
        const { [id]: _fuera, ...resto } = s.ocupadas;
        void _fuera;
        return { ocupadas: resto };
      });
    }
  }

  return {
    entregas: [],
    cargadoEn: null,
    deCopia: false,
    error: null,
    ocupadas: {},
    pendientes: {},
    avisoCola: null,

    cargar() {
      cargando ??= cola
        .cargar()
        .then(() => reparto<{ deliveries: Entrega[] }>("GET", "entregas?estado=hoy"))
        .then(({ deliveries }) => {
          // Lo que está en cola se sigue viendo hecho hasta que Konpify lo confirme.
          const lista = conPendientes(deliveries, cola.pendientes());
          poner(lista);
          set({ cargadoEn: Date.now(), deCopia: false, error: null });
          return lista;
        })
        .catch((e) => {
          const error = e instanceof ErrorReparto ? e : new ErrorReparto(0, "error", "Algo ha fallado.");
          // Sin señal al abrir: la última lista guardada en el teléfono.
          if (get().cargadoEn === null && error.estado !== 401) {
            const copia = leerCopia<Entrega[]>(COPIA_ENTREGAS);
            if (copia) set({ entregas: conPendientes(alRecuperar(copia, Date.now()), cola.pendientes()), cargadoEn: copia.en, deCopia: true });
          }
          set({ error });
          return null;
        })
        .finally(() => (cargando = null));
      return cargando;
    },

    aceptar: (id) => paso(id, "aceptar"),
    rechazar: (id, motivo) => paso(id, "rechazar", { motivo }),
    llegar: (id) => paso(id, "llegar"),
    cobrar: (id, metodo) => paso(id, "cobrar", { metodo }),
    entregar: (id) => paso(id, "entregar"),
    fallar: (id, motivo) => paso(id, "fallar", { motivo }),

    enviarPendientes: () => cola.despertar(),
    cerrarAvisoCola: () => set({ avisoCola: null }),
  };
});

/** De una lista a la siguiente: los pedidos recién asignados que antes no estaban. */
export function nuevasAsignadas(antes: Set<string>, ahora: Entrega[]): Entrega[] {
  return ahora.filter((e) => e.status === "asignada" && !antes.has(e.id));
}
