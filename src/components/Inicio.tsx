"use client";

import { SignOutButton, UserButton } from "@clerk/nextjs";
import { ArrowLeft } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { ErrorReparto, vincular, type Yo } from "@/lib/reparto/cliente";
import { COPIA_YO, guardarCopia, leerCopia } from "@/lib/reparto/copia";
import Bandeja from "./reparto/Bandeja";
import Ganancias from "./reparto/Ganancias";
import Menu, { type Pantalla } from "./reparto/Menu";

type Estado = { fase: "cargando" } | { fase: "dentro"; yo: Yo } | { fase: "sin-alta" } | { fase: "error"; mensaje: string };

/** Pantalla de inicio: comprueba con banana's quién eres y te deja entrar (o te dice que no estás dado de alta). */
export default function Inicio() {
  const [estado, setEstado] = useState<Estado>({ fase: "cargando" });
  const [pantalla, setPantalla] = useState<Pantalla>("pedidos");

  const entrar = useCallback(async () => {
    setEstado({ fase: "cargando" });
    try {
      const yo = await vincular();
      guardarCopia(COPIA_YO, yo);
      setEstado({ fase: "dentro", yo });
    } catch (e) {
      // Sin señal al abrir: se entra con la última cuenta comprobada en este teléfono.
      const copia = e instanceof ErrorReparto && (e.estado === 0 || e.estado >= 500) ? leerCopia<Yo>(COPIA_YO) : null;
      if (copia) return setEstado({ fase: "dentro", yo: copia.datos });
      if (e instanceof ErrorReparto && e.codigo === "no_eres_repartidor") setEstado({ fase: "sin-alta" });
      else setEstado({ fase: "error", mensaje: e instanceof ErrorReparto ? e.message : "Algo ha fallado. Inténtalo de nuevo." });
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- la respuesta llega de la red
    void entrar();
  }, [entrar]);

  if (estado.fase === "dentro") {
    const { store } = estado.yo;
    return (
      <main className="flex min-h-dvh w-full flex-1 flex-col">
        {/* La pantalla principal siempre está montada: sigue consultando y suena aunque estés en Ganancias. */}
        <Bandeja
          zonaHoraria={store.timezone}
          conectadoAlEntrar={estado.yo.courier.online ?? false}
          salidaTienda={store.start ? { label: store.start.label ?? store.name, location: { lat: store.start.lat, lng: store.start.lng } } : null}
          menu={<Menu actual={pantalla} onIr={setPantalla} />}
          // El botón de la cuenta mide 28 px: se le da un área de toque de 48.
          cuenta={<UserButton appearance={{ elements: { userButtonTrigger: { width: 48, height: 48, justifyContent: "center" } } }} />}
        />
        {pantalla === "ganancias" && (
          <div className="fixed inset-0 z-40 flex justify-center overflow-y-auto bg-crema">
            <div className="flex w-full max-w-md flex-col">
              <header className="sticky top-0 z-10 flex items-center gap-2 bg-brand-dark px-2 pt-[max(env(safe-area-inset-top),0.75rem)] pb-3 text-crema">
                <button onClick={() => setPantalla("pedidos")} aria-label="Volver al mapa" className="flex h-12 w-12 items-center justify-center rounded-full">
                  <ArrowLeft className="h-6 w-6" aria-hidden />
                </button>
                <h1 className="font-titulo text-xl font-extrabold text-sol">Ganancias</h1>
              </header>
              <Ganancias zonaHoraria={store.timezone} />
            </div>
          </div>
        )}
      </main>
    );
  }

  return (
    <main className="flex min-h-dvh flex-1 flex-col items-center justify-center gap-5 bg-brand-dark px-6 py-10 text-center text-crema">
      <Image src="/marca/logo.webp" alt="banana's" width={200} height={131} priority className="h-auto w-40" />
      {estado.fase === "cargando" && (
        <p role="status" className="text-base text-crema/80">
          Comprobando tu cuenta…
        </p>
      )}
      {estado.fase === "sin-alta" && (
        <>
          <h1 className="font-titulo text-2xl font-extrabold text-sol">Tu cuenta no está dada de alta en banana&apos;s</h1>
          <p className="max-w-xs text-base text-crema/85">Pide a banana&apos;s que te añada como repartidor con este mismo email y vuelve a entrar.</p>
          <SignOutButton>
            <button className="min-h-12 rounded-2xl bg-sol px-6 text-base font-semibold text-tinta">Salir</button>
          </SignOutButton>
        </>
      )}
      {estado.fase === "error" && (
        <>
          <p role="alert" className="max-w-xs text-base">
            {estado.mensaje}
          </p>
          <button onClick={entrar} className="min-h-12 rounded-2xl bg-sol px-6 text-base font-semibold text-tinta">
            Reintentar
          </button>
          <SignOutButton>
            <button className="min-h-12 px-4 text-sm text-crema/80 underline underline-offset-4">Salir</button>
          </SignOutButton>
        </>
      )}
    </main>
  );
}
