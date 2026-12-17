"use client";

import { SignIn, SignUp } from "@clerk/nextjs";
import { useSyncExternalStore } from "react";
import { enAppNativa } from "@/lib/app-nativa";

/**
 * Dentro de la app de Android, Google no deja iniciar sesión (bloquea las vistas web de las apps),
 * así que allí se esconde «Continuar con Google» y se entra con el email y un código.
 */
const sinGoogle = {
  elements: {
    socialButtons: { display: "none" },
    socialButtonsRoot: { display: "none" },
    dividerRow: { display: "none" },
  },
};

const nada = () => () => {};

export default function FormularioAcceso({ tipo }: { tipo: "entrar" | "registro" }) {
  const app = useSyncExternalStore(nada, () => enAppNativa(), () => false);
  const appearance = app ? sinGoogle : undefined;
  return tipo === "entrar" ? <SignIn appearance={appearance} /> : <SignUp appearance={appearance} />;
}
