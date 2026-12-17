import { auth } from "@clerk/nextjs/server";

/**
 * Puente con Konpify: el navegador llama a /api/reparto/… y este servidor reenvía la petición a la API
 * de reparto de Konpify con la clave de la app (que nunca sale de aquí) y el token de sesión de Clerk
 * del repartidor, que Konpify comprueba por su cuenta.
 */
const KONPIFY = (process.env.KONPIFY_API_URL ?? "https://konpify.vercel.app").replace(/\/+$/, "");
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
// Solo estas rutas: nada de reenviar direcciones arbitrarias.
const RUTAS: Record<string, RegExp> = {
  GET: new RegExp(`^(yo|entregas|entregas/${UUID}|ruta|ganancias)$`),
  POST: new RegExp(`^(vincular|conexion|ruta/iniciar|entregas/${UUID}/(aceptar|recoger|rechazar|llegar|cobrar|entregar|fallar))$`),
  PUT: /^ruta\/orden$/,
};

const error = (estado: number, codigo: string, mensaje: string) =>
  Response.json({ error: { codigo, mensaje } }, { status: estado, headers: { "Cache-Control": "no-store" } });

async function reenviar(req: Request, { params }: { params: Promise<{ ruta: string[] }> }) {
  const ruta = (await params).ruta.join("/");
  if (!RUTAS[req.method]?.test(ruta)) return error(404, "no_encontrado", "No encontrado.");
  const clave = process.env.KONPIFY_CLAVE_REPARTO;
  if (!clave) return error(503, "app_sin_configurar", "La app no tiene la clave de Konpify.");

  const { userId, getToken } = await auth();
  const token = userId ? await getToken() : null;
  if (!token) return error(401, "sesion_requerida", "Inicia sesión para continuar.");

  const cabeceras: Record<string, string> = { Authorization: `Bearer ${clave}`, "X-Courier-Token": token };
  const idem = req.headers.get("idempotency-key");
  if (idem) cabeceras["Idempotency-Key"] = idem;
  let cuerpo: string | undefined;
  if (req.method !== "GET") {
    cuerpo = await req.text();
    if (cuerpo.length > 8192) return error(413, "cuerpo_demasiado_grande", "El cuerpo supera 8 KB.");
    if (cuerpo) cabeceras["Content-Type"] = "application/json";
  }
  try {
    const r = await fetch(`${KONPIFY}/api/v1/reparto/${ruta}${new URL(req.url).search}`, {
      method: req.method,
      headers: cabeceras,
      body: cuerpo || undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    return new Response(await r.text(), {
      status: r.status,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
    });
  } catch {
    return error(502, "konpify_no_responde", "No se pudo hablar con banana's. Inténtalo de nuevo.");
  }
}

export { reenviar as GET, reenviar as POST, reenviar as PUT };
