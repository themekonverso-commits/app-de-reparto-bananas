import Image from "next/image";
import type { ReactNode } from "react";
import LimpiarCopias from "./reparto/LimpiarCopias";

/** Marco de las pantallas de entrar y crear cuenta. */
export default function AuthScreen({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-brand-dark px-4 py-10">
      <div className="text-center">
        <Image src="/marca/logo.webp" alt="banana's" width={200} height={131} priority className="mx-auto h-auto w-40" />
        <h1 className="mt-3 font-titulo text-3xl font-extrabold tracking-tight text-sol">Reparto</h1>
        <p className="mt-1 text-sm text-crema/80">Entra con el email que diste en banana&apos;s.</p>
      </div>
      <LimpiarCopias />
      {children}
    </div>
  );
}
