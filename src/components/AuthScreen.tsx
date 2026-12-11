import type { ReactNode } from "react";

/** Marco de las pantallas de entrar y crear cuenta. */
export default function AuthScreen({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-brand-soft/40 px-4 py-10">
      <div className="text-center">
        <h1 className="text-3xl font-bold tracking-tight text-brand-dark">RutaVoz</h1>
        <p className="mt-1 text-sm text-neutral-600">Tus rutas de reparto, por voz y sin conexión.</p>
      </div>
      {children}
    </div>
  );
}
