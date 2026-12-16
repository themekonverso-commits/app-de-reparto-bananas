import { auth } from "@clerk/nextjs/server";
import { guardarSuscripcion, pushConfigurado, quitarSuscripcion, suscripcionValida } from "@/lib/push/servidor";

const KONPIFY = (process.env.KONPIFY_API_URL ?? "https://konpify.vercel.app").replace(/\/+$/, "");
const error = (estado: number, codigo: string, mensaje: string) => Response.json({ error: { codigo, mensaje } }, { status: estado, headers: { "Cache-Control": "no-store" } });

/** Guarda la suscripción de avisos de este móvil. El id de repartidor lo dice Konpify, no el navegador. */
export async function POST(req: Request) {
  if (!pushConfigurado()) return error(503, "push_sin_configurar", "Los avisos no están configurados.");
  const { userId, getToken } = await auth();
  const token = userId ? await getToken() : null;
  if (!userId || !token) return error(401, "sesion_requerida", "Inicia sesión para continuar.");
  const sub = (await req.json().catch(() => null)) as unknown;
  if (!suscripcionValida(sub)) return error(422, "datos_no_validos", "La suscripción no es válida.");

  const r = await fetch(`${KONPIFY}/api/v1/reparto/yo`, {
    headers: { Authorization: `Bearer ${process.env.KONPIFY_CLAVE_REPARTO ?? ""}`, "X-Courier-Token": token },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!r?.ok) return error(r?.status === 403 ? 403 : 502, "no_eres_repartidor", "No se pudo comprobar tu cuenta de repartidor.");
  const { courier } = (await r.json()) as { courier: { id: string } };
  await guardarSuscripcion(userId, courier.id, sub);
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(req: Request) {
  const { userId } = await auth();
  if (!userId) return error(401, "sesion_requerida", "Inicia sesión para continuar.");
  const { endpoint } = ((await req.json().catch(() => null)) ?? {}) as { endpoint?: unknown };
  if (typeof endpoint !== "string") return error(422, "datos_no_validos", "Falta el endpoint.");
  await quitarSuscripcion(userId, endpoint);
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
