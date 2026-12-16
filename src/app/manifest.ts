import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "banana's Reparto",
    short_name: "Reparto",
    description: "La app de los repartidores de banana's: pedidos, ruta y navegación.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#023626",
    theme_color: "#023626",
    lang: "es",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
