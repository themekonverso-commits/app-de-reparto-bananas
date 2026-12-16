import "server-only";
import { clerkClient } from "@clerk/nextjs/server";
import { sendNotification, setVapidDetails, type PushSubscription } from "web-push";

/**
 * Web Push sin base de datos: las suscripciones de cada repartidor se guardan en los metadatos privados de
 * su usuario de Clerk, junto con su id de repartidor en Konpify (para saber a quién avisar cuando llega el
 * webhook). Los metadatos privados solo se leen desde el servidor.
 */
export type DatosReparto = { courierId: string; subs: PushSubscription[] };

const MAX_SUBS = 5; // móviles por repartidor

export function pushConfigurado(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

function preparar() {
  setVapidDetails(process.env.VAPID_SUBJECT ?? "https://bananas-reparto.vercel.app", process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
}

const datosDe = (meta: unknown): DatosReparto | null => {
  const r = (meta as { reparto?: Partial<DatosReparto> } | null)?.reparto;
  return r && typeof r.courierId === "string" ? { courierId: r.courierId, subs: Array.isArray(r.subs) ? r.subs : [] } : null;
};

export function suscripcionValida(s: unknown): s is PushSubscription {
  const x = s as PushSubscription | null;
  if (!x || typeof x.endpoint !== "string" || x.endpoint.length > 1024 || !x.keys) return false;
  if (typeof x.keys.p256dh !== "string" || typeof x.keys.auth !== "string") return false;
  try {
    const u = new URL(x.endpoint);
    return u.protocol === "https:";
  } catch {
    return false;
  }
}

/** Guarda (o renueva) la suscripción de este móvil para el usuario. */
export async function guardarSuscripcion(userId: string, courierId: string, sub: PushSubscription): Promise<void> {
  const clerk = await clerkClient();
  const usuario = await clerk.users.getUser(userId);
  const previas = (datosDe(usuario.privateMetadata)?.subs ?? []).filter((s) => s.endpoint !== sub.endpoint);
  const reparto: DatosReparto = { courierId, subs: [...previas, { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } }].slice(-MAX_SUBS) };
  await clerk.users.updateUserMetadata(userId, { privateMetadata: { reparto } });
}

export async function quitarSuscripcion(userId: string, endpoint: string): Promise<void> {
  const clerk = await clerkClient();
  const usuario = await clerk.users.getUser(userId);
  const d = datosDe(usuario.privateMetadata);
  if (!d) return;
  await clerk.users.updateUserMetadata(userId, { privateMetadata: { reparto: { ...d, subs: d.subs.filter((s) => s.endpoint !== endpoint) } } });
}

/** Avisa a todos los móviles del repartidor. Devuelve cuántos avisos salieron. Sin datos del cliente. */
export async function avisarRepartidor(courierId: string, aviso: { titulo: string; cuerpo: string; etiqueta: string }): Promise<number> {
  if (!pushConfigurado()) return 0;
  preparar();
  const clerk = await clerkClient();
  // Son pocos repartidores: se recorren los usuarios en vez de montar un índice aparte.
  const { data } = await clerk.users.getUserList({ limit: 200 });
  let enviados = 0;
  for (const u of data) {
    const d = datosDe(u.privateMetadata);
    if (!d || d.courierId !== courierId || d.subs.length === 0) continue;
    const caducadas: string[] = [];
    await Promise.all(
      d.subs.map(async (s) => {
        try {
          await sendNotification(s, JSON.stringify(aviso), { TTL: 600, urgency: "high" });
          enviados++;
        } catch (e) {
          const estado = (e as { statusCode?: number }).statusCode;
          if (estado === 404 || estado === 410) caducadas.push(s.endpoint);
        }
      }),
    );
    if (caducadas.length) {
      await clerk.users.updateUserMetadata(u.id, { privateMetadata: { reparto: { ...d, subs: d.subs.filter((s) => !caducadas.includes(s.endpoint)) } } });
    }
  }
  return enviados;
}
