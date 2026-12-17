/** Cliente de la API de reparto (a través del servidor de la app, /api/reparto/…). */

export type Yo = {
  /** online: conectado en la app (solo a los conectados les asigna pedidos banana's). */
  courier: { id: string; name: string; phone: string | null; email: string; vehicle: string; online?: boolean };
  store: { name: string; currency: string; timezone: string; ready_on: "aceptar" | "recoger"; start: { label: string | null; lat: number; lng: number } | null };
};

export class ErrorReparto extends Error {
  constructor(
    public estado: number,
    public codigo: string,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

/** Mensajes claros para lo que puede pasar en la calle. */
export const MENSAJES: Record<string, string> = {
  sin_conexion: "Sin conexión. Inténtalo cuando vuelva la señal.",
  en_cola: "Sin conexión, lo enviamos cuando vuelva la señal.",
  no_es_tu_entrega: "Este pedido ya no es tuyo.",
  no_eres_repartidor: "Tu cuenta no está dada de alta en banana's.",
  sesion_requerida: "Tu sesión ha caducado. Vuelve a entrar.",
  sesion_no_valida: "Tu sesión ha caducado. Vuelve a entrar.",
  transicion_no_valida: "Este pedido ha cambiado. Hemos actualizado la lista.",
  cobro_pendiente: "Cobra el pedido antes de entregarlo.",
  no_encontrado: "Este pedido ya no existe.",
  reparto_sin_configurar: "banana's aún no ha activado el reparto.",
  konpify_no_responde: "No se pudo hablar con banana's. Inténtalo de nuevo.",
};

/** Lo que se le dice al repartidor ante cualquier fallo, siempre en español. */
export function mensajeDe(estado: number, codigo: string, delServidor?: string): string {
  if (MENSAJES[codigo]) return MENSAJES[codigo];
  if (estado === 429) return "Demasiados intentos seguidos. Espera un momento.";
  if (estado >= 500) return "banana's no responde ahora mismo. Lo reintentamos.";
  return delServidor || "Algo ha fallado. Inténtalo de nuevo.";
}

export const nuevaClave = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const ESPERA_MS = 15_000;

export async function reparto<T>(metodo: "GET" | "POST" | "PUT", ruta: string, opciones: { cuerpo?: unknown; idem?: string } = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api/reparto/${ruta}`, {
      method: metodo,
      headers: {
        ...(opciones.cuerpo !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(metodo !== "GET" && ruta !== "vincular" ? { "Idempotency-Key": opciones.idem ?? nuevaClave() } : {}),
      },
      body: opciones.cuerpo === undefined ? undefined : JSON.stringify(opciones.cuerpo),
      cache: "no-store",
      // Con mala cobertura una petición puede quedarse colgada: a los 15 s cuenta como sin conexión.
      signal: typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(ESPERA_MS) : undefined,
    });
  } catch {
    throw new ErrorReparto(0, "sin_conexion", MENSAJES.sin_conexion);
  }
  const datos = (await r.json().catch(() => null)) as { error?: { codigo?: string; mensaje?: string } } | null;
  if (!r.ok) {
    const codigo = datos?.error?.codigo ?? "error";
    throw new ErrorReparto(r.status, codigo, mensajeDe(r.status, codigo, datos?.error?.mensaje));
  }
  return datos as T;
}

let vinculando: Promise<Yo> | null = null;

/**
 * Primera llamada al abrir la app: une la cuenta con el repartidor dado de alta en banana's.
 * Si se pide dos veces a la vez (dos efectos, dos pestañas), sale una sola petición.
 */
export function vincular(): Promise<Yo> {
  vinculando ??= reparto<Yo>("POST", "vincular").finally(() => (vinculando = null));
  return vinculando;
}
