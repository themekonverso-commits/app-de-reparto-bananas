import { ClerkProvider } from "@clerk/nextjs";
import { esES } from "@clerk/localizations";
import type { Metadata, Viewport } from "next";
import { Baloo_2, Fredoka } from "next/font/google";
import ServiceWorker from "@/components/ServiceWorker";
import "./globals.css";

// Las tipografías de la web de banana's, servidas por la propia app (el móvil no llama a Google).
const fredoka = Fredoka({ variable: "--font-fredoka", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const baloo = Baloo_2({ variable: "--font-baloo", subsets: ["latin"], weight: ["700", "800"] });

export const metadata: Metadata = {
  title: "banana's Reparto",
  description: "La app de los repartidores de banana's: pedidos, ruta y navegación.",
  applicationName: "banana's Reparto",
  appleWebApp: { capable: true, title: "banana's Reparto", statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/icon-180.png" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#023626",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${fredoka.variable} ${baloo.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        {/* Inicio de sesión con Clerk, en español y con los colores de la app. */}
        <ClerkProvider localization={esES} appearance={{ variables: { colorPrimary: "#0F6B4E", borderRadius: "0.75rem" } }}>
          <ServiceWorker />
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}
