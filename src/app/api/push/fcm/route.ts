import { auth } from "@clerk/nextjs/server";
import { tokenFcmValido } from "@/lib/push/fcm";
import { guardarTokenFcm, quitarTokenFcm } from "@/lib/push/servidor";

const KONPIFY = (process.env.KONPIFY_API_URL ?? "https://konpify.vercel.app").replace(/\/+$/, "");
const error = (estado: number, codigo: string, mensaje: string) => Response.json({ error: { codigo, mensaje } }, { status: estado, headers: { "Cache-Control": "no-store" } });

/**
 * Guarda el token de Firebase de la app de Android de este móvil (avisos con la app cerrada).
 * El id de repartidor lo dice Konpify, no el móvil.
 */
export async function POST(req: Request) {
  const { userId, getToken } = await auth();
  const token = userId ? await getToken() : null;
  if (!userId || !token) return error(401, "sesion_requerida", "Inicia sesión para continuar.");
  const { token: fcm } = ((await req.json().catch(() => null)) ?? {}) as { token?: unknown };
  if (!tokenFcmValido(fcm)) return error(422, "datos_no_validos", "El token de avisos no es válido.");

  const r = await fetch(`${KONPIFY}/api/v1/reparto/yo`, {
    headers: { Authorization: `Bearer ${process.env.KONPIFY_CLAVE_REPARTO ?? ""}`, "X-Courier-Token": token },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!r?.ok) return error(r?.status === 403 ? 403 : 502, "no_eres_repartidor", "No se pudo comprobar tu cuenta de repartidor.");
  const { courier } = (await r.json()) as { courier: { id: string } };
  await guardarTokenFcm(userId, courier.id, fcm);
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(req: Request) {
  const { userId } = await auth();
  if (!userId) return error(401, "sesion_requerida", "Inicia sesión para continuar.");
  const { token: fcm } = ((await req.json().catch(() => null)) ?? {}) as { token?: unknown };
  if (!tokenFcmValido(fcm)) return error(422, "datos_no_validos", "Falta el token.");
  await quitarTokenFcm(userId, fcm);
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
