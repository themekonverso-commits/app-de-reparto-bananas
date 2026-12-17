import "server-only";
import { clerkClient } from "@clerk/nextjs/server";
import { sendNotification, setVapidDetails, type PushSubscription } from "web-push";
import { enviarFcm, fcmConfigurado, type AvisoNativo } from "./fcm";

/**
 * Web Push sin base de datos: las suscripciones de cada repartidor se guardan en los metadatos privados de
 * su usuario de Clerk, junto con su id de repartidor en Konpify (para saber a quién avisar cuando llega el
 * webhook). Los metadatos privados solo se leen desde el servidor.
 */
/** `fcm`: tokens de Firebase de la app de Android (avisos con la app cerrada). */
export type DatosReparto = { courierId: string; subs: PushSubscription[]; fcm?: string[] };

const MAX_SUBS = 5; // móviles por repartidor

export function pushConfigurado(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

function preparar() {
  setVapidDetails(process.env.VAPID_SUBJECT ?? "https://bananas-reparto.vercel.app", process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
}

const datosDe = (meta: unknown): DatosReparto | null => {
  const r = (meta as { reparto?: Partial<DatosReparto> } | null)?.reparto;
  if (!r || typeof r.courierId !== "string") return null;
  const fcm = Array.isArray(r.fcm) ? r.fcm.filter((t): t is string => typeof t === "string") : [];
  return { courierId: r.courierId, subs: Array.isArray(r.subs) ? r.subs : [], fcm };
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
  const d = datosDe(usuario.privateMetadata);
  const previas = (d?.subs ?? []).filter((s) => s.endpoint !== sub.endpoint);
  const reparto: DatosReparto = { courierId, fcm: d?.fcm ?? [], subs: [...previas, { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } }].slice(-MAX_SUBS) };
  await clerk.users.updateUserMetadata(userId, { privateMetadata: { reparto } });
}

export async function quitarSuscripcion(userId: string, endpoint: string): Promise<void> {
  const clerk = await clerkClient();
  const usuario = await clerk.users.getUser(userId);
  const d = datosDe(usuario.privateMetadata);
  if (!d) return;
  await clerk.users.updateUserMetadata(userId, { privateMetadata: { reparto: { ...d, subs: d.subs.filter((s) => s.endpoint !== endpoint) } } });
}

/** Guarda (o renueva) el token de Firebase de la app de Android de este móvil. */
export async function guardarTokenFcm(userId: string, courierId: string, token: string): Promise<void> {
  const clerk = await clerkClient();
  const usuario = await clerk.users.getUser(userId);
  const d = datosDe(usuario.privateMetadata);
  const fcm = [...(d?.fcm ?? []).filter((t) => t !== token), token].slice(-MAX_SUBS);
  await clerk.users.updateUserMetadata(userId, { privateMetadata: { reparto: { courierId, subs: d?.subs ?? [], fcm } } });
}

export async function quitarTokenFcm(userId: string, token: string): Promise<void> {
  const clerk = await clerkClient();
  const usuario = await clerk.users.getUser(userId);
  const d = datosDe(usuario.privateMetadata);
  if (!d) return;
  await clerk.users.updateUserMetadata(userId, { privateMetadata: { reparto: { ...d, fcm: (d.fcm ?? []).filter((t) => t !== token) } } });
}

/** Avisa a todos los móviles del repartidor. Devuelve cuántos avisos salieron. Sin datos del cliente. */
export async function avisarRepartidor(
  courierId: string,
  aviso: { titulo: string; cuerpo: string; etiqueta: string },
  nativo?: AvisoNativo,
): Promise<number> {
  const web = pushConfigurado();
  if (!web && !(nativo && fcmConfigurado())) return 0;
  if (web) preparar();
  const clerk = await clerkClient();
  // Son pocos repartidores: se recorren los usuarios en vez de montar un índice aparte.
  const { data } = await clerk.users.getUserList({ limit: 200 });
  let enviados = 0;
  for (const u of data) {
    const d = datosDe(u.privateMetadata);
    if (!d || d.courierId !== courierId) continue;
    // App de Android (Firebase): suena con la app cerrada.
    if (nativo && d.fcm?.length) {
      const r = await enviarFcm(d.fcm, nativo).catch(() => ({ enviados: 0, caducados: [] as string[] }));
      enviados += r.enviados;
      if (r.caducados.length) {
        d.fcm = d.fcm.filter((t) => !r.caducados.includes(t));
        await clerk.users.updateUserMetadata(u.id, { privateMetadata: { reparto: d } });
      }
    }
    if (!web || d.subs.length === 0) continue;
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
