"use client";

import { SignOutButton } from "@clerk/nextjs";
import { Inbox, LogOut, Menu as IconoMenu, Wallet, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

export type Pantalla = "pedidos" | "ganancias";

const OPCIONES: { id: Pantalla; texto: string; Icono: typeof Inbox }[] = [
  { id: "pedidos", texto: "Mapa y pedidos", Icono: Inbox },
  { id: "ganancias", texto: "Ganancias", Icono: Wallet },
];

/** Botón de hamburguesa y menú lateral con las pantallas de la app. */
export default function Menu({ actual, onIr }: { actual: Pantalla; onIr(p: Pantalla): void }) {
  const [abierto, setAbierto] = useState(false);
  const boton = useRef<HTMLButtonElement>(null);
  const primero = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!abierto) return;
    primero.current?.focus();
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && cerrar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [abierto]);

  function cerrar() {
    setAbierto(false);
    boton.current?.focus();
  }

  return (
    <>
      <button ref={boton} onClick={() => setAbierto(true)} aria-label="Abrir el menú" aria-expanded={abierto} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-tinta">
        <IconoMenu className="h-6 w-6" aria-hidden />
      </button>
      {abierto && (
        <div className="fixed inset-0 z-[90]">
          <button aria-label="Cerrar el menú" tabIndex={-1} onClick={cerrar} className="absolute inset-0 bg-black/45" />
          <nav aria-label="Menú" className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-crema pt-[max(env(safe-area-inset-top),0.75rem)] pb-[max(env(safe-area-inset-bottom),1rem)] shadow-2xl">
            <div className="flex items-center gap-3 px-4 pb-3">
              <Image src="/marca/logo.webp" alt="banana's" width={120} height={79} className="h-auto w-24" />
              <button onClick={cerrar} aria-label="Cerrar el menú" className="ml-auto flex h-12 w-12 items-center justify-center rounded-full text-tinta">
                <X className="h-6 w-6" aria-hidden />
              </button>
            </div>
            <ul className="space-y-1 px-2">
              {OPCIONES.map(({ id, texto, Icono }, i) => (
                <li key={id}>
                  <button
                    ref={i === 0 ? primero : undefined}
                    onClick={() => {
                      onIr(id);
                      cerrar();
                    }}
                    aria-current={actual === id ? "page" : undefined}
                    className={`flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 text-lg font-semibold ${actual === id ? "bg-brand text-white" : "text-tinta"}`}
                  >
                    <Icono className="h-6 w-6" aria-hidden />
                    {texto}
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-auto border-t border-black/10 px-2 pt-2">
              <SignOutButton>
                <button className="flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 text-lg font-semibold text-red-700">
                  <LogOut className="h-6 w-6" aria-hidden />
                  Cerrar sesión
                </button>
              </SignOutButton>
            </div>
          </nav>
        </div>
      )}
    </>
  );
}
