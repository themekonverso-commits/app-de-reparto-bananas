/** Cliente de la API de reparto (a través del servidor de la app, /api/reparto/…). */

export type Yo = {
  courier: { id: string; name: string; phone: string | null; email: string; vehicle: string };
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
const MENSAJES: Record<string, string> = {
  no_es_tu_entrega: "Este pedido ya no es tuyo.",
  sesion_requerida: "Tu sesión ha caducado. Vuelve a entrar.",
  sesion_no_valida: "Tu sesión ha caducado. Vuelve a entrar.",
  konpify_no_responde: "No se pudo hablar con banana's. Inténtalo de nuevo.",
};

export const nuevaClave = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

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
    });
  } catch {
    throw new ErrorReparto(0, "sin_conexion", "Sin conexión.");
  }
  const datos = (await r.json().catch(() => null)) as { error?: { codigo?: string; mensaje?: string } } | null;
  if (!r.ok) {
    const codigo = datos?.error?.codigo ?? "error";
    throw new ErrorReparto(r.status, codigo, MENSAJES[codigo] ?? datos?.error?.mensaje ?? "Algo ha fallado. Inténtalo de nuevo.");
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
