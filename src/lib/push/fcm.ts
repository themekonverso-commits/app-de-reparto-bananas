import "server-only";
import { createSign } from "node:crypto";

/**
 * Avisos a la app de Android por Firebase Cloud Messaging (API HTTP v1), sin librerías:
 * la cuenta de servicio firma un JWT y se cambia por un token de acceso de Google (se guarda 50 min).
 * La clave vive en FIREBASE_SERVICIO_B64 (JSON en base64, solo en Vercel Production).
 * Se mandan mensajes solo de datos: la app (PushServicio.java) construye la notificación y su sonido.
 */
type Servicio = { project_id: string; client_email: string; private_key: string; token_uri?: string };

let cache: { token: string; hasta: number } | null = null;

function servicio(): Servicio | null {
  const b64 = process.env.FIREBASE_SERVICIO_B64;
  if (!b64) return null;
  try {
    const s = JSON.parse(Buffer.from(b64, "base64").toString("utf8")) as Servicio;
    return s.project_id && s.client_email && s.private_key ? s : null;
  } catch {
    return null;
  }
}

export function fcmConfigurado(): boolean {
  return servicio() !== null;
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");

async function tokenAcceso(s: Servicio): Promise<string> {
  if (cache && cache.hasta > Date.now()) return cache.token;
  const ahora = Math.floor(Date.now() / 1000);
  const uri = s.token_uri ?? "https://oauth2.googleapis.com/token";
  const cabecera = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const datos = b64url(
    JSON.stringify({ iss: s.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: uri, iat: ahora, exp: ahora + 3600 }),
  );
  const firma = createSign("RSA-SHA256").update(`${cabecera}.${datos}`).sign(s.private_key);
  const r = await fetch(uri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${cabecera}.${datos}.${b64url(firma)}` }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) throw new Error(`Google no dio token de acceso (${r.status})`);
  const j = (await r.json()) as { access_token: string; expires_in?: number };
  cache = { token: j.access_token, hasta: Date.now() + Math.min((j.expires_in ?? 3600) - 600, 3000) * 1000 };
  return j.access_token;
}

export type AvisoNativo = { tipo: "pedido_nuevo" | "pedido_quitado"; titulo: string; cuerpo: string };

/**
 * Manda el aviso a cada token. Devuelve cuántos salieron y qué tokens ya no valen (app desinstalada),
 * para quitarlos.
 */
export async function enviarFcm(tokens: string[], aviso: AvisoNativo): Promise<{ enviados: number; caducados: string[] }> {
  const s = servicio();
  if (!s || tokens.length === 0) return { enviados: 0, caducados: [] };
  const acceso = await tokenAcceso(s);
  let enviados = 0;
  const caducados: string[] = [];
  await Promise.all(
    tokens.map(async (token) => {
      const r = await fetch(`https://fcm.googleapis.com/v1/projects/${s.project_id}/messages:send`, {
        method: "POST",
        headers: { Authorization: `Bearer ${acceso}`, "Content-Type": "application/json" },
        body: JSON.stringify({ message: { token, data: aviso, android: { priority: "high", ttl: "600s" } } }),
        signal: AbortSignal.timeout(10_000),
      }).catch(() => null);
      if (r?.ok) {
        enviados++;
        return;
      }
      const err = r ? await r.text().catch(() => "") : "";
      if (r && (r.status === 404 || /UNREGISTERED|registration-token-not-registered/.test(err))) caducados.push(token);
    }),
  );
  return { enviados, caducados };
}

/** Un token de FCM: texto largo sin espacios. No se valida más allá: si no vale, FCM lo dirá al enviar. */
export function tokenFcmValido(t: unknown): t is string {
  return typeof t === "string" && t.length >= 20 && t.length <= 4096 && /^[\w:.-]+$/.test(t);
}
