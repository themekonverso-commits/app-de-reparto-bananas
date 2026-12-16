"use client";

import { RefreshCw, Route, WifiOff } from "lucide-react";
import { SignOutButton } from "@clerk/nextjs";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { avisarPedidoNuevo, prepararSonido } from "@/lib/reparto/aviso";
import { ErrorReparto } from "@/lib/reparto/cliente";
import { nuevasAsignadas, useEntregas } from "@/lib/reparto/entregas";
import { zona } from "@/lib/reparto/formato";
import { CERRADAS, EN_CURSO, type Entrega } from "@/lib/reparto/tipos";
import type { StartPoint } from "@/lib/types";
import { NavErrorBoundary } from "../ErrorPanel";
import FailReasonSheet from "../FailReasonSheet";
import Ficha from "./Ficha";
import PanelEntrega from "./PanelEntrega";
import ResumenRuta from "./ResumenRuta";
import PermisoAvisos from "./PermisoAvisos";
import RechazarSheet from "./RechazarSheet";
import Ruta from "./Ruta";
import Tarjeta from "./Tarjeta";

// El mapa y la navegación pesan: solo se cargan al abrirlos.
const NavigationView = dynamic(() => import("../NavigationView"), { ssr: false });

const CADA_MS = 10_000;

/** Bandeja del repartidor: pedidos nuevos, en curso y hechos hoy. Con la app abierta consulta cada 10 s y suena. */
export default function Bandeja({ zonaHoraria, salidaTienda }: { zonaHoraria: string; salidaTienda: StartPoint | null }) {
  const { entregas, cargadoEn, error, ocupadas, cargar, aceptar, rechazar, fallar } = useEntregas();
  /** Pedido del que se está apuntando por qué no se entregó (desde la ficha). */
  const [fallando, setFallando] = useState<string | null>(null);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [rechazando, setRechazando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [vista, setVista] = useState<"bandeja" | "ruta" | "navegar">("bandeja");
  const conocidas = useRef<Set<string> | null>(null);

  const consultar = useCallback(async () => {
    const lista = await cargar();
    if (!lista) return;
    // La primera carga no suena: solo lo que llega después.
    if (conocidas.current) {
      const nuevas = nuevasAsignadas(conocidas.current, lista);
      if (nuevas.length) avisarPedidoNuevo(nuevas.length, zona(nuevas[0].area));
    }
    conocidas.current = new Set(lista.map((e) => e.id));
  }, [cargar]);

  useEffect(() => {
    void consultar();
    const t = setInterval(() => document.visibilityState === "visible" && void consultar(), CADA_MS);
    const alVolver = () => document.visibilityState === "visible" && void consultar();
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("online", alVolver);
    // El sonido necesita un primer toque.
    window.addEventListener("pointerdown", prepararSonido, { once: true });
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("online", alVolver);
      window.removeEventListener("pointerdown", prepararSonido);
    };
  }, [consultar]);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 5000);
    return () => clearTimeout(t);
  }, [aviso]);

  async function hacer(fn: () => Promise<void>) {
    try {
      await fn();
    } catch (e) {
      setAviso(e instanceof ErrorReparto ? e.message : "Algo ha fallado. Inténtalo de nuevo.");
    }
  }

  const nuevos = entregas.filter((e) => e.status === "asignada");
  const enCurso = entregas.filter((e) => EN_CURSO.includes(e.status));
  const hechos = entregas.filter((e) => CERRADAS.includes(e.status));
  const ficha = abierta ? entregas.find((e) => e.id === abierta) : undefined;
  const paraRechazar = rechazando ? entregas.find((e) => e.id === rechazando) : undefined;
  const sesionCaducada = error?.estado === 401;

  const tarjeta = (e: Entrega) => (
    <Tarjeta
      key={e.id}
      entrega={e}
      zonaHoraria={zonaHoraria}
      ocupada={Boolean(ocupadas[e.id])}
      onAbrir={() => setAbierta(e.id)}
      onAceptar={() => hacer(() => aceptar(e.id))}
      onRechazar={() => setRechazando(e.id)}
    />
  );

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 py-4 pb-[max(env(safe-area-inset-bottom),1rem)]">
      {error && !sesionCaducada && (
        <p role="status" className="flex items-center gap-2 rounded-2xl bg-red-100 px-3 py-2 text-sm text-red-900">
          <WifiOff className="h-4 w-4 shrink-0" aria-hidden />
          {error.estado === 0 ? "Sin conexión. Se reintenta solo." : error.message}
        </p>
      )}
      {sesionCaducada && (
        <div role="alert" className="rounded-2xl bg-red-100 px-3 py-3 text-base text-red-900">
          Tu sesión ha caducado.
          <SignOutButton>
            <button className="ml-2 font-semibold underline underline-offset-4">Volver a entrar</button>
          </SignOutButton>
        </div>
      )}

      <PermisoAvisos />

      {cargadoEn === null && !error && (
        <div aria-busy="true" aria-label="Cargando pedidos" className="space-y-3">
          <div className="h-36 animate-pulse rounded-3xl bg-white/70" />
          <div className="h-36 animate-pulse rounded-3xl bg-white/70" />
        </div>
      )}

      {nuevos.length > 0 && (
        <section aria-labelledby="t-nuevos" className="space-y-3">
          <h2 id="t-nuevos" className="font-titulo text-lg font-extrabold text-brand-dark">
            Nuevos · {nuevos.length}
          </h2>
          {nuevos.map(tarjeta)}
        </section>
      )}

      {enCurso.length > 0 && (
        <section aria-labelledby="t-curso" className="space-y-3">
          <h2 id="t-curso" className="font-titulo text-lg font-extrabold text-brand-dark">
            En curso · {enCurso.length}
          </h2>
          <button onClick={() => setVista("ruta")} className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-brand text-lg font-semibold text-white">
            <Route className="h-5 w-5" aria-hidden />
            Ver mi ruta
          </button>
          {enCurso.map(tarjeta)}
        </section>
      )}

      {cargadoEn !== null && nuevos.length === 0 && enCurso.length === 0 && (
        <section className="flex flex-1 flex-col items-center justify-center gap-3 py-8 text-center">
          <Image src="/marca/mico.webp" alt="" width={160} height={160} className="h-32 w-32 rounded-3xl" />
          <h2 className="font-titulo text-2xl font-extrabold text-brand-dark">Todo listo</h2>
          <p className="max-w-xs text-base text-tinta/80">Cuando banana&apos;s te asigne un pedido, aparecerá aquí y sonará.</p>
        </section>
      )}

      {hechos.length > 0 && (
        <section aria-labelledby="t-hechos" className="space-y-3">
          <h2 id="t-hechos" className="font-titulo text-lg font-extrabold text-neutral-600">
            Hechos hoy · {hechos.length}
          </h2>
          {hechos.map(tarjeta)}
        </section>
      )}

      <button onClick={() => void consultar()} className="mx-auto flex min-h-11 items-center gap-2 rounded-full px-4 text-sm text-neutral-600">
        <RefreshCw className="h-4 w-4" aria-hidden />
        Actualizar
      </button>

      {aviso && (
        <p role="alert" className="fixed inset-x-4 bottom-[max(env(safe-area-inset-bottom),1rem)] z-[80] mx-auto max-w-md rounded-2xl bg-tinta px-4 py-3 text-center text-base text-white shadow-lg">
          {aviso}
        </p>
      )}

      {vista === "ruta" && <Ruta salidaTienda={salidaTienda} onCerrar={() => setVista("bandeja")} onAbrir={setAbierta} onNavegar={() => setVista("navegar")} />}
      {vista === "navegar" && (
        <div className="fixed inset-0 z-50 bg-white">
          <NavErrorBoundary onExit={() => setVista("ruta")}>
            <NavigationView
              onExit={() => setVista("ruta")}
              reparto={{
                actions: (stop, ctx) => <PanelEntrega key={stop.id} id={stop.id} cerca={ctx.arrived} onEntregada={ctx.delivered} onNoEntregado={ctx.failed} />,
                onFail: async (stop, motivo) => {
                  try {
                    await fallar(stop.id, motivo || "Sin motivo");
                    return true;
                  } catch (e) {
                    setAviso(e instanceof ErrorReparto ? e.message : "No se pudo guardar. Inténtalo de nuevo.");
                    return false;
                  }
                },
                finished: <ResumenRuta onSalir={() => setVista("bandeja")} />,
              }}
            />
          </NavErrorBoundary>
        </div>
      )}

      {ficha && (
        <Ficha
          entrega={ficha}
          zonaHoraria={zonaHoraria}
          ocupada={Boolean(ocupadas[ficha.id])}
          onCerrar={() => setAbierta(null)}
          onAceptar={() => hacer(() => aceptar(ficha.id))}
          onRechazar={() => setRechazando(ficha.id)}
          onNoEntregado={() => setFallando(ficha.id)}
        />
      )}
      {fallando && (
        <div className="fixed inset-0 z-[60]">
          <FailReasonSheet
            title={`Pedido ${entregas.find((e) => e.id === fallando)?.order.name ?? ""}`}
            onCancel={() => setFallando(null)}
            onConfirm={(motivo) =>
              hacer(async () => {
                await fallar(fallando, motivo || "Sin motivo");
                setFallando(null);
                setAbierta(null);
              })
            }
          />
        </div>
      )}
      {paraRechazar && (
        <RechazarSheet
          pedido={paraRechazar.order.name}
          ocupado={Boolean(ocupadas[paraRechazar.id])}
          onCancel={() => setRechazando(null)}
          onConfirm={(motivo) =>
            hacer(async () => {
              await rechazar(paraRechazar.id, motivo);
              setRechazando(null);
              setAbierta(null);
            })
          }
        />
      )}
    </div>
  );
}
