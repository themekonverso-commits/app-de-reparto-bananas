"use client";

import { useEffect } from "react";
import { borrarCopias } from "@/lib/reparto/copia";

/** En la pantalla de entrar no hay sesión: nada del reparto anterior se queda en el teléfono. */
export default function LimpiarCopias() {
  useEffect(borrarCopias, []);
  return null;
}
