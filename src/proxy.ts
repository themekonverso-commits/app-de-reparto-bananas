import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

/**
 * Hay que iniciar sesión para usar RutaVoz. Quedan abiertos la pantalla de entrar/registrarse
 * y los archivos que no son de nadie (iconos, mapa, lector de etiquetas…), para que la app
 * instalada y el modo sin conexión sigan funcionando.
 */
const isPublic = createRouteMatcher([
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/icons(.*)",
  "/manifest.webmanifest",
  "/maps(.*)",
  "/ocr(.*)",
  "/basemaps-assets(.*)",
  "/maplibre(.*)",
]);

export default clerkMiddleware(async (auth, req) => {
  if (!isPublic(req)) await auth.protect();
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
