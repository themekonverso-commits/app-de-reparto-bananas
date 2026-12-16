import { ErrorReparto } from "./cliente";

/**
 * Cola de acciones del repartidor. Cada acción se guarda en el teléfono con su clave de idempotencia antes de
 * enviarse; si no hay señal se queda en cola y sale sola, en orden, al volver. Repetir un envío con la misma
 * clave no repite la acción en Konpify.
 */
export type TipoAccion = "aceptar" | "rechazar" | "llegar" | "cobrar" | "entregar" | "fallar";

export type AccionCola = {
  /** Clave de idempotencia: la misma en todos los reintentos. */
  clave: string;
  entregaId: string;
  accion: TipoAccion;
  cuerpo?: unknown;
  /** Para enviar en el orden en que se hicieron. */
  orden: number;
};

export interface Almacen {
  todas(): Promise<AccionCola[]>;
  guardar(a: AccionCola): Promise<void>;
  quitar(clave: string): Promise<void>;
}

/** Sin red, servidor caído, demasiadas peticiones o sesión caducada: se reintenta. Lo demás es un «no» de Konpify. */
export function esTransitorio(e: unknown): boolean {
  if (!(e instanceof ErrorReparto)) return true;
  return e.estado === 0 || e.estado === 401 || e.estado === 408 || e.estado === 429 || e.estado >= 500;
}

/** Espera antes del reintento n (1, 2, 3…): 2 s, 4 s, 8 s… hasta 60 s. */
export const esperaReintento = (n: number) => Math.min(60_000, 2_000 * 2 ** Math.max(0, n - 1));

export type Resultado = "enviada" | "en_cola";

type Opciones<R> = {
  almacen: Almacen;
  enviar(a: AccionCola): Promise<R>;
  /** Konpify ha confirmado la acción. */
  alConfirmar(a: AccionCola, respuesta: R): void;
  /** Konpify la ha rechazado para siempre (el pedido ya no es tuyo, ya estaba cerrado…). */
  alRechazar(a: AccionCola, error: ErrorReparto): void;
  /** Cambia la lista de pendientes. */
  alCambiar?(pendientes: AccionCola[]): void;
  programar?(fn: () => void, ms: number): unknown;
  cancelar?(t: unknown): void;
};

export function crearCola<R>(o: Opciones<R>) {
  const programar = o.programar ?? ((fn, ms) => setTimeout(fn, ms));
  const cancelar = o.cancelar ?? ((t) => clearTimeout(t as ReturnType<typeof setTimeout>));
  let pendientes: AccionCola[] = [];
  let cargada: Promise<void> | null = null;
  let vaciando: Promise<void> | null = null;
  let repetir = false;
  let reintento: unknown = null;
  let fallos = 0;
  let contador = 0;
  /** Quien encoló y sigue esperando el primer intento. */
  const esperando = new Map<string, { resolve(r: Resultado): void; reject(e: unknown): void }>();

  const avisar = () => o.alCambiar?.([...pendientes]);

  function cargar() {
    cargada ??= o.almacen
      .todas()
      .then((lista) => {
        pendientes = [...lista].sort((a, b) => a.orden - b.orden);
        avisar();
      })
      .catch(() => undefined);
    return cargada;
  }

  async function pasada() {
    while (pendientes.length) {
      const a = pendientes[0];
      try {
        const respuesta = await o.enviar(a);
        pendientes = pendientes.filter((x) => x.clave !== a.clave);
        await o.almacen.quitar(a.clave).catch(() => undefined);
        fallos = 0;
        o.alConfirmar(a, respuesta);
        esperando.get(a.clave)?.resolve("enviada");
        esperando.delete(a.clave);
        avisar();
      } catch (e) {
        if (esTransitorio(e)) {
          // Se queda en cola (y las que van detrás también: el orden importa).
          for (const [clave, quien] of esperando) {
            quien.resolve("en_cola");
            esperando.delete(clave);
          }
          fallos += 1;
          if (reintento !== null) cancelar(reintento);
          reintento = programar(() => {
            reintento = null;
            void vaciar();
          }, esperaReintento(fallos));
          return;
        }
        pendientes = pendientes.filter((x) => x.clave !== a.clave);
        await o.almacen.quitar(a.clave).catch(() => undefined);
        const error = e as ErrorReparto;
        const quien = esperando.get(a.clave);
        esperando.delete(a.clave);
        // Si alguien espera la respuesta en pantalla, el error es suyo; si salió de la cola más tarde, se avisa aparte.
        if (quien) quien.reject(error);
        else o.alRechazar(a, error);
        avisar();
      }
    }
  }

  /** Envía lo pendiente, en orden. Si se pide mientras hay una pasada en marcha, se hace otra al terminar. */
  function vaciar(): Promise<void> {
    if (vaciando) {
      repetir = true;
      return vaciando;
    }
    vaciando = (async () => {
      try {
        await cargar();
        do {
          repetir = false;
          await pasada();
        } while (repetir && reintento === null);
      } finally {
        vaciando = null;
      }
    })();
    return vaciando;
  }

  return {
    cargar,
    vaciar,
    /** Vuelve la señal o la app a primer plano: se intenta ya, sin esperar al reintento programado. */
    despertar() {
      if (reintento !== null) cancelar(reintento);
      reintento = null;
      return vaciar();
    },
    pendientes: () => [...pendientes],
    /**
     * Guarda la acción y la intenta enviar. Devuelve «enviada» o «en_cola» (sin señal); lanza el error si Konpify
     * dice que no. Una entrega solo puede tener una acción sin confirmar: la siguiente depende de ella.
     */
    async encolar(a: Omit<AccionCola, "orden">): Promise<Resultado> {
      await cargar();
      if (pendientes.some((x) => x.entregaId === a.entregaId)) {
        throw new ErrorReparto(0, "pendiente_de_enviar", "Este pedido tiene un paso pendiente de enviar. Espera a que vuelva la señal.");
      }
      const accion: AccionCola = { ...a, orden: Date.now() * 1000 + (contador++ % 1000) };
      // Primero al disco: si la app se cierra ahora, la acción no se pierde.
      await o.almacen.guardar(accion).catch(() => undefined);
      pendientes = [...pendientes, accion];
      avisar();
      const primera = new Promise<Resultado>((resolve, reject) => esperando.set(accion.clave, { resolve, reject }));
      void vaciar();
      return primera;
    },
  };
}

/** Almacén en memoria (pruebas y navegadores sin IndexedDB). */
export function almacenMemoria(inicial: AccionCola[] = []): Almacen {
  const m = new Map(inicial.map((a) => [a.clave, a]));
  return {
    todas: async () => [...m.values()],
    guardar: async (a) => void m.set(a.clave, a),
    quitar: async (clave) => void m.delete(clave),
  };
}

const BD = "reparto-cola";
const TABLA = "acciones";

/** Almacén en IndexedDB: sobrevive a cerrar la app y a reiniciar el teléfono. */
export function almacenIndexedDB(): Almacen {
  if (typeof indexedDB === "undefined") return almacenMemoria();
  let bd: Promise<IDBDatabase> | null = null;
  const abrir = () =>
    (bd ??= new Promise<IDBDatabase>((resolve, reject) => {
      const p = indexedDB.open(BD, 1);
      p.onupgradeneeded = () => p.result.createObjectStore(TABLA, { keyPath: "clave" });
      p.onsuccess = () => resolve(p.result);
      p.onerror = () => reject(p.error);
    }));
  const hacer = async <T>(modo: IDBTransactionMode, fn: (t: IDBObjectStore) => IDBRequest<T>) => {
    const db = await abrir();
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(TABLA, modo);
      const r = fn(tx.objectStore(TABLA));
      tx.oncomplete = () => resolve(r.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  };
  return {
    todas: () => hacer<AccionCola[]>("readonly", (t) => t.getAll()),
    guardar: async (a) => void (await hacer("readwrite", (t) => t.put(a))),
    quitar: async (clave) => void (await hacer("readwrite", (t) => t.delete(clave))),
  };
}
