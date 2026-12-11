"use client";

import { useEffect } from "react";

/** Registra el service worker (solo en producción: en desarrollo interfiere con la recarga en vivo). */
export default function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch((err) => {
      console.warn("No se pudo registrar el service worker:", err);
    });
  }, []);
  return null;
}
