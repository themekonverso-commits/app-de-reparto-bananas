"use client";

import { SignOutButton, UserButton } from "@clerk/nextjs";
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { ErrorReparto, vincular, type Yo } from "@/lib/reparto/cliente";
import { COPIA_YO, guardarCopia, leerCopia } from "@/lib/reparto/copia";
import Bandeja from "./reparto/Bandeja";
import Ganancias from "./reparto/Ganancias";
import Menu, { type Pantalla } from "./reparto/Menu";

type Estado = { fase: "cargando" } | { fase: "dentro"; yo: Yo } | { fase: "sin-alta" } | { fase: "error"; mensaje: string };

const VEHICULO: Record<string, string> = { moto: "en moto", coche: "en coche", bici: "en bici", a_pie: "a pie" };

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
    const { courier, store } = estado.yo;
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-1 flex-col">
        <header className="flex items-center gap-3 bg-brand-dark px-4 pt-[max(env(safe-area-inset-top),0.75rem)] pb-3 text-crema">
          <Menu actual={pantalla} onIr={setPantalla} />
          <Image src="/marca/mico.webp" alt="" width={44} height={44} className="h-11 w-11 rounded-full ring-2 ring-sol" />
          <div className="min-w-0 flex-1">
            <p className="font-titulo text-xl leading-tight font-extrabold text-sol">Hola, {courier.name.split(" ")[0]}</p>
            <p className="truncate text-sm text-crema/80">
              {store.name} · {VEHICULO[courier.vehicle] ?? courier.vehicle}
            </p>
          </div>
          {/* El botón de la cuenta mide 28 px: se le da un área de toque de 48. */}
          <UserButton appearance={{ elements: { userButtonTrigger: { width: 48, height: 48, justifyContent: "center" } } }} />
        </header>
        {/* La bandeja sigue montada en «Ganancias»: así sigue consultando y suena si entra un pedido. */}
        <div className={pantalla === "pedidos" ? "contents" : "hidden"}>
          <Bandeja zonaHoraria={store.timezone} salidaTienda={store.start ? { label: store.start.label ?? store.name, location: { lat: store.start.lat, lng: store.start.lng } } : null} />
        </div>
        {pantalla === "ganancias" && <Ganancias zonaHoraria={store.timezone} />}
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
