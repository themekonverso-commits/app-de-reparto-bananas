/**
 * Avisos en la app de Android (Capacitor + Firebase). En el navegador no hace nada.
 * Puente nativo: android/app/src/main/java/com/bananasfresh/reparto/AvisosPlugin.java
 */
import { Capacitor, registerPlugin } from "@capacitor/core";

type Permiso = "granted" | "denied" | "prompt";
interface AvisosNativos {
  estado(): Promise<{ permiso: Permiso }>;
  pedirPermiso(): Promise<{ permiso: Permiso }>;
  token(): Promise<{ token: string }>;
  limpiar(): Promise<void>;
}

const Avisos = registerPlugin<AvisosNativos>("Avisos");

export function esAppAndroid(): boolean {
  return typeof window !== "undefined" && Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("Avisos");
}

/** Estado del permiso sin pedirlo; si ya está dado, renueva el token en el servidor (cambia al reinstalar). */
export async function estadoAvisosNativos(): Promise<Permiso | null> {
  if (!esAppAndroid()) return null;
  try {
    const { permiso } = await Avisos.estado();
    if (permiso === "granted") void activarAvisosNativos();
    return permiso;
  } catch {
    return null;
  }
}

/** Pide el permiso de notificaciones (Android 13+), saca el token de Firebase y lo manda al servidor. */
export async function activarAvisosNativos(): Promise<Permiso | null> {
  if (!esAppAndroid()) return null;
  try {
    const { permiso } = await Avisos.pedirPermiso();
    if (permiso === "granted") {
      const { token } = await Avisos.token();
      await fetch("/api/push/fcm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
    }
    return permiso;
  } catch {
    return null;
  }
}

/** Quita la notificación de pedido nuevo (y su sonido en bucle) al estar dentro de la app. */
export function limpiarAvisosNativos(): void {
  if (esAppAndroid()) void Avisos.limpiar().catch(() => undefined);
}
