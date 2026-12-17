import type { CapacitorConfig } from "@capacitor/cli";

/**
 * App de Android de banana's Reparto.
 * Es una cáscara nativa que abre la app publicada en Vercel: lo que se publica en la web
 * les llega solo a los repartidores. Solo hay que sacar una APK nueva cuando cambie algo nativo
 * (permisos, tono de los avisos, plugins).
 */
const config: CapacitorConfig = {
  appId: "com.bananasfresh.reparto",
  appName: "banana's Reparto",
  // Página de respaldo, solo se ve si la app no puede abrir la web.
  webDir: "capacitor-www",
  server: {
    url: "https://bananas-reparto.vercel.app",
    cleartext: false,
  },
  android: {
    // La app solo navega por su propio dominio; lo demás se abre en el navegador.
    allowMixedContent: false,
  },
};

export default config;
