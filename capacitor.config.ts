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
    // El inicio de sesión (Clerk) pasa por su propio dominio al abrir la app sin sesión.
    // Sin esto, Android lo abría en Chrome y la sesión se quedaba fuera de la app.
    // Google no se permite aquí: no deja iniciar sesión dentro de apps; en la app se entra con código por email.
    allowNavigation: ["informed-stud-809.clerk.accounts.dev", "*.clerk.accounts.dev"],
  },
  android: {
    // La app solo navega por su propio dominio; lo demás se abre en el navegador.
    allowMixedContent: false,
    // Marca para que la web sepa que está dentro de la app (src/lib/app-nativa.ts).
    appendUserAgent: "BananasRepartoApp",
  },
};

export default config;
