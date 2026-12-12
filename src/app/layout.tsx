import { ClerkProvider } from "@clerk/nextjs";
import { esES } from "@clerk/localizations";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import ServiceWorker from "@/components/ServiceWorker";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "RutaVoz · Planificador de rutas",
  description: "Organiza tus paradas, optimiza el recorrido y navega por voz, parada a parada.",
  applicationName: "RutaVoz",
  appleWebApp: { capable: true, title: "RutaVoz", statusBarStyle: "default" },
  icons: { icon: "/icons/192", apple: "/icons/180" },
};

export const viewport: Viewport = {
  themeColor: "#0f766e",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        {/* Inicio de sesión con Clerk, en español y con los colores de la app. */}
        <ClerkProvider localization={esES} appearance={{ variables: { colorPrimary: "#0f766e", borderRadius: "0.75rem" } }}>
          <ServiceWorker />
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}
