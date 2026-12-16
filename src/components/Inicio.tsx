"use client";

import { SignOutButton, UserButton } from "@clerk/nextjs";
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { ErrorReparto, vincular, type Yo } from "@/lib/reparto/cliente";

type Estado = { fase: "cargando" } | { fase: "dentro"; yo: Yo } | { fase: "sin-alta" } | { fase: "error"; mensaje: string };

const VEHICULO: Record<string, string> = { moto: "en moto", coche: "en coche", bici: "en bici", a_pie: "a pie" };

/** Pantalla de inicio: comprueba con banana's quién eres y te deja entrar (o te dice que no estás dado de alta). */
export default function Inicio() {
  const [estado, setEstado] = useState<Estado>({ fase: "cargando" });

  const entrar = useCallback(async () => {
    setEstado({ fase: "cargando" });
    try {
      setEstado({ fase: "dentro", yo: await vincular() });
    } catch (e) {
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
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <header className="flex items-center gap-3 bg-brand-dark px-4 pt-[max(env(safe-area-inset-top),0.75rem)] pb-3 text-crema">
          <Image src="/marca/mico.webp" alt="" width={44} height={44} className="h-11 w-11 rounded-full ring-2 ring-sol" />
          <div className="min-w-0 flex-1">
            <p className="font-titulo text-xl leading-tight font-extrabold text-sol">Hola, {courier.name.split(" ")[0]}</p>
            <p className="truncate text-sm text-crema/80">
              {store.name} · {VEHICULO[courier.vehicle] ?? courier.vehicle}
            </p>
          </div>
          <UserButton />
        </header>
        <section className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-10 text-center">
          <Image src="/marca/mico.webp" alt="" width={160} height={160} className="h-36 w-36 rounded-3xl" />
          <h1 className="font-titulo text-2xl font-extrabold text-brand-dark">Todo listo</h1>
          <p className="max-w-xs text-base text-tinta/80">Cuando banana&apos;s te asigne un pedido, aparecerá aquí.</p>
        </section>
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
