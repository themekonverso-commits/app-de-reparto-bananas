"use client";

import { BellRing, Share } from "lucide-react";
import { useEffect, useState } from "react";
import { activarAvisos, estadoAvisos, suscribirPush, type EstadoAvisos } from "@/lib/push/cliente";
import { activarAvisosNativos, esAppAndroid, estadoAvisosNativos } from "@/lib/push/nativo";

const deNativo = (p: Awaited<ReturnType<typeof estadoAvisosNativos>>): EstadoAvisos =>
  p === "granted" ? "activos" : p === "denied" ? "bloqueados" : p === "prompt" ? "pendiente" : "no-soportado";

/** Explica para qué son los avisos antes de pedir el permiso. En iPhone, primero hay que instalar la app. */
export default function PermisoAvisos() {
  const [estado, setEstado] = useState<EstadoAvisos | null>(null);
  const [nativo] = useState(() => esAppAndroid());

  useEffect(() => {
    // En la app de Android los avisos van por Firebase (suenan con la app cerrada).
    if (nativo) {
      void estadoAvisosNativos().then((p) => setEstado(deNativo(p)));
      return;
    }
    const e = estadoAvisos();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- depende del navegador, no se sabe en el servidor
    setEstado(e);
    // Con el permiso ya dado, se renueva la suscripción en silencio (cambia al reinstalar o cambiar de móvil).
    if (e === "activos") void suscribirPush();
  }, [nativo]);

  if (!estado || estado === "activos" || estado === "no-soportado") return null;

  return (
    <section className="rounded-3xl bg-brand-dark p-4 text-crema">
      <h2 className="flex items-center gap-2 font-titulo text-lg font-extrabold text-sol">
        <BellRing className="h-5 w-5" aria-hidden />
        Avisos de pedidos nuevos
      </h2>
      {estado === "pendiente" && (
        <>
          <p className="mt-1 text-base text-crema/90">Activa los avisos para enterarte al momento cuando banana&apos;s te asigne un pedido, aunque tengas la app cerrada.</p>
          <button onClick={async () => setEstado(nativo ? deNativo(await activarAvisosNativos()) : await activarAvisos())} className="mt-3 min-h-12 w-full rounded-2xl bg-sol text-base font-semibold text-tinta">
            Activar avisos
          </button>
        </>
      )}
      {estado === "instalar-ios" && (
        <p className="mt-1 text-base text-crema/90">
          En iPhone los avisos solo funcionan con la app instalada: toca <Share className="inline h-4 w-4 align-[-2px]" aria-label="Compartir" /> y elige «Añadir a pantalla de inicio». Después ábrela desde el icono.
        </p>
      )}
      {estado === "bloqueados" && (
        <p className="mt-1 text-base text-crema/90">
          {nativo
            ? "Tienes los avisos desactivados. Actívalos en Ajustes › Aplicaciones › banana's Reparto › Notificaciones. Mientras, la app suena si la tienes abierta."
            : "Tienes los avisos bloqueados. Actívalos en los ajustes del navegador para esta app. Mientras, la app suena si la tienes abierta."}
        </p>
      )}
    </section>
  );
}
