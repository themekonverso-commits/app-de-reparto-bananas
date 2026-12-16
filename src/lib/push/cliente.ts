/** Lado del navegador de los avisos: permiso, suscripción de Web Push y detección de iPhone sin instalar. */

export type EstadoAvisos = "no-soportado" | "instalar-ios" | "pendiente" | "activos" | "bloqueados";

export function estadoAvisos(): EstadoAvisos {
  if (typeof window === "undefined") return "pendiente";
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const instalada = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  // En iPhone las notificaciones web solo existen con la app añadida a la pantalla de inicio.
  if (ios && !instalada) return "instalar-ios";
  if (typeof Notification === "undefined") return "no-soportado";
  if (Notification.permission === "granted") return "activos";
  if (Notification.permission === "denied") return "bloqueados";
  return "pendiente";
}

const aBytes = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(b64.length / 4) * 4, "=")), (c) => c.charCodeAt(0));

/** Suscribe este móvil a Web Push y manda la suscripción al servidor. Sin service worker (desarrollo) no hace nada. */
export async function suscribirPush(): Promise<boolean> {
  const clave = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!clave || !("serviceWorker" in navigator) || !("PushManager" in window)) return false;
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) return false;
  try {
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: aBytes(clave) }));
    const r = await fetch("/api/push/suscribir", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
    return r.ok;
  } catch {
    return false;
  }
}

/** Pide el permiso (tras un toque) y suscribe. */
export async function activarAvisos(): Promise<EstadoAvisos> {
  if (typeof Notification === "undefined") return "no-soportado";
  const permiso = await Notification.requestPermission();
  if (permiso === "granted") void suscribirPush();
  return estadoAvisos();
}
