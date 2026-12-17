"use client";

import {
  ChevronDown,
  ChevronUp,
  CloudOff,
  List,
  Power,
  RefreshCw,
  Route,
  WifiOff,
  X,
} from "lucide-react";
import { SignOutButton } from "@clerk/nextjs";
import dynamic from "next/dynamic";
import Image from "next/image";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  avisarPedidoNuevo,
  empezarTimbre,
  pararTimbre,
  prepararSonido,
  sonarConexion,
} from "@/lib/reparto/aviso";
import {
  ErrorReparto,
  MENSAJES,
  nuevaClave,
  reparto,
} from "@/lib/reparto/cliente";
import { nuevasAsignadas, useEntregas } from "@/lib/reparto/entregas";
import { zona } from "@/lib/reparto/formato";
import { CERRADAS, EN_CURSO, type Entrega } from "@/lib/reparto/tipos";
import type { StartPoint } from "@/lib/types";
import { useGananciasHoy } from "@/lib/reparto/useGananciasHoy";
import NavSheet from "../nav/NavSheet";
import IslaGanancias from "./IslaGanancias";
import { NavErrorBoundary } from "../ErrorPanel";
import FailReasonSheet from "../FailReasonSheet";
import Ficha from "./Ficha";
import PanelEntrega from "./PanelEntrega";
import PedidoEntrante from "./PedidoEntrante";
import ResumenRuta from "./ResumenRuta";
import PermisoAvisos from "./PermisoAvisos";
import RechazarSheet from "./RechazarSheet";
import Ruta from "./Ruta";
import Tarjeta from "./Tarjeta";

const MapaInicio = dynamic(() => import("./MapaInicio"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 bg-[#eceeed]" />,
});

// El mapa y la navegación pesan: solo se cargan al abrirlos.
const NavigationView = dynamic(() => import("../NavigationView"), {
  ssr: false,
});

const CADA_MS = 10_000;

type Props = {
  zonaHoraria: string;
  /** Si Konpify lo tenía conectado al abrir la app. */
  conectadoAlEntrar: boolean;
  salidaTienda: StartPoint | null;
  /** Botón del menú (arriba a la izquierda). */
  menu: ReactNode;
  /** Botón de la cuenta (arriba a la derecha). */
  cuenta: ReactNode;
};

/**
 * Pantalla principal del repartidor: mapa a pantalla completa con lo ganado hoy en una isla arriba y los
 * pedidos (nuevos, en curso y hechos hoy) en un panel que sube desde abajo. Con la app abierta consulta
 * cada 10 s y suena si entra un pedido.
 */
export default function Bandeja({
  zonaHoraria,
  conectadoAlEntrar,
  salidaTienda,
  menu,
  cuenta,
}: Props) {
  const {
    entregas,
    cargadoEn,
    deCopia,
    error,
    ocupadas,
    pendientes,
    avisoCola,
    cargar,
    aceptar,
    rechazar,
    fallar,
    enviarPendientes,
    cerrarAvisoCola,
  } = useEntregas();
  const enCola = Object.keys(pendientes).length;
  /** Pedido del que se está apuntando por qué no se entregó (desde la ficha). */
  const [fallando, setFallando] = useState<string | null>(null);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [rechazando, setRechazando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [vista, setVista] = useState<"bandeja" | "ruta" | "navegar">("bandeja");
  const [hoja, setHoja] = useState(false);
  const [verHechos, setVerHechos] = useState(false);
  /** Pedidos nuevos cuyo aviso se ha cerrado con «luego»: siguen en la lista. */
  const [luego, setLuego] = useState<Set<string>>(() => new Set());
  const [abajo, setAbajo] = useState(120);
  const conocidas = useRef<Set<string> | null>(null);
  /** Conectado: banana's puede asignarle pedidos. Desconectado: no le sale como disponible en Konpify. */
  const [conectado, setConectado] = useState(conectadoAlEntrar);
  const [cambiando, setCambiando] = useState(false);

  async function cambiarConexion() {
    const quiere = !conectado;
    setCambiando(true);
    try {
      const r = await reparto<{ online: boolean }>("POST", "conexion", {
        cuerpo: { online: quiere },
        idem: nuevaClave(),
      });
      setConectado(r.online);
      sonarConexion();
      if (
        !r.online &&
        useEntregas.getState().entregas.some((x) => EN_CURSO.includes(x.status))
      )
        setAviso(
          "Te has desconectado. Termina los pedidos que llevas; no te llegarán más.",
        );
    } catch (e) {
      setAviso(
        e instanceof ErrorReparto && e.estado === 0
          ? "Sin conexión: no se pudo cambiar. Inténtalo cuando vuelva la señal."
          : e instanceof ErrorReparto
            ? e.message
            : "Algo ha fallado. Inténtalo de nuevo.",
      );
    } finally {
      setCambiando(false);
    }
  }

  const consultar = useCallback(async () => {
    // Primero sale lo que haya en cola; después se lee la lista.
    await enviarPendientes().catch(() => undefined);
    const lista = await cargar();
    if (!lista) return;
    // La primera carga no suena: solo lo que llega después.
    if (conocidas.current) {
      const nuevas = nuevasAsignadas(conocidas.current, lista);
      // El aviso grande (PedidoEntrante) sale solo; el panel no se abre.
      if (nuevas.length) avisarPedidoNuevo(nuevas.length, zona(nuevas[0].area));
    }
    conocidas.current = new Set(lista.map((e) => e.id));
  }, [cargar, enviarPendientes]);

  useEffect(() => {
    void consultar();
    const t = setInterval(
      () => document.visibilityState === "visible" && void consultar(),
      CADA_MS,
    );
    const alVolver = () =>
      document.visibilityState === "visible" && void consultar();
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

  async function hacer(fn: () => Promise<unknown>) {
    try {
      if ((await fn()) === "en_cola") setAviso(MENSAJES.en_cola);
    } catch (e) {
      setAviso(
        e instanceof ErrorReparto
          ? e.message
          : "Algo ha fallado. Inténtalo de nuevo.",
      );
    }
  }

  const nuevos = entregas.filter((e) => e.status === "asignada");
  const enCurso = entregas.filter((e) => EN_CURSO.includes(e.status));
  const hechos = entregas.filter((e) => CERRADAS.includes(e.status));
  const ficha = abierta ? entregas.find((e) => e.id === abierta) : undefined;
  const paraRechazar = rechazando
    ? entregas.find((e) => e.id === rechazando)
    : undefined;
  const sesionCaducada = error?.estado === 401;
  const hoy = useGananciasHoy(zonaHoraria, hechos.length);
  const entrante = nuevos.find((e) => !luego.has(e.id));
  const timbre = entrante && !ficha && !paraRechazar ? entrante.id : null;

  // Mientras el aviso de pedido nuevo está en pantalla, suena en bucle; para al aceptar, rechazar o «luego».
  // Se reintenta cada segundo porque el navegador solo deja sonar tras el primer toque.
  useEffect(() => {
    if (!timbre) return;
    empezarTimbre(timbre);
    const t = setInterval(() => empezarTimbre(timbre), 1000);
    return () => {
      clearInterval(t);
      pararTimbre();
    };
  }, [timbre]);

  const isla = (
    <IslaGanancias
      cents={hoy?.cents ?? null}
      entregas={hoy?.entregas ?? null}
      moneda={hoy?.moneda ?? "EUR"}
    />
  );
  const titulo =
    cargadoEn === null && !error
      ? "Conectando…"
      : nuevos.length > 0
        ? nuevos.length === 1
          ? "1 pedido nuevo"
          : `${nuevos.length} pedidos nuevos`
        : enCurso.length > 0
          ? enCurso.length === 1
            ? "1 pedido en curso"
            : `${enCurso.length} pedidos en curso`
          : conectado
            ? "Estás conectado"
            : "Estás desconectado";

  const tarjeta = (e: Entrega) => (
    <Tarjeta
      key={e.id}
      entrega={e}
      zonaHoraria={zonaHoraria}
      ocupada={Boolean(ocupadas[e.id])}
      pendiente={Boolean(pendientes[e.id])}
      onAbrir={() => setAbierta(e.id)}
      onAceptar={() => hacer(() => aceptar(e.id))}
      onRechazar={() => setRechazando(e.id)}
    />
  );

  return (
    <div className="fixed inset-0 overflow-hidden">
      <MapaInicio abajo={abajo} salida={salidaTienda?.location ?? null} />

      {/* Arriba, flotando sobre el mapa: menú, lo ganado hoy y la cuenta. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[25] px-4 pt-[max(env(safe-area-inset-top),0.75rem)]">
        <div className="mx-auto flex max-w-md items-start justify-between gap-3">
          <div className="pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-[0_3px_12px_rgba(0,0,0,0.25)]">
            {menu}
          </div>
          {isla}
          <div className="pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-[0_3px_12px_rgba(0,0,0,0.25)]">
            {cuenta}
          </div>
        </div>
        <div className="pointer-events-auto mx-auto mt-3 flex max-w-md flex-col gap-2">
          {error && !sesionCaducada && (
            <p
              role="status"
              className="flex items-center gap-2 rounded-2xl bg-white px-3 py-2 text-sm text-red-900 shadow-[0_3px_12px_rgba(0,0,0,0.2)]"
            >
              <WifiOff className="h-4 w-4 shrink-0" aria-hidden />
              {error.estado === 0
                ? deCopia
                  ? "Sin conexión. Ves la última lista guardada en el teléfono."
                  : "Sin conexión. Se reintenta solo."
                : error.message}
            </p>
          )}
          {enCola > 0 && (
            <p
              role="status"
              className="flex items-center gap-2 rounded-2xl bg-sol px-3 py-2 text-sm font-semibold text-tinta shadow-[0_3px_12px_rgba(0,0,0,0.2)]"
            >
              <CloudOff className="h-4 w-4 shrink-0" aria-hidden />
              {enCola === 1
                ? "1 paso pendiente de enviar."
                : `${enCola} pasos pendientes de enviar.`}{" "}
              Salen solos al volver la señal.
            </p>
          )}
          {avisoCola && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl bg-white px-3 py-2 text-base text-red-900 shadow-[0_3px_12px_rgba(0,0,0,0.2)]"
            >
              <p className="flex-1">{avisoCola}</p>
              <button
                onClick={cerrarAvisoCola}
                aria-label="Cerrar el aviso"
                className="-m-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-full"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
          )}
          {sesionCaducada && (
            <div
              role="alert"
              className="rounded-2xl bg-white px-3 py-3 text-base text-red-900 shadow-[0_3px_12px_rgba(0,0,0,0.2)]"
            >
              Tu sesión ha caducado.
              <SignOutButton>
                <button className="ml-2 font-semibold underline underline-offset-4">
                  Volver a entrar
                </button>
              </SignOutButton>
            </div>
          )}
        </div>
      </div>

      <NavSheet
        open={hoja}
        onOpenChange={setHoja}
        onPeekHeight={setAbajo}
        topGap="5.5rem"
        label="Tus pedidos"
        handleLabels={["Ver tus pedidos", "Ocultar tus pedidos"]}
        header={
          <div className="flex min-h-12 items-center gap-3 pb-2">
            <ChevronUp
              className={`h-6 w-6 shrink-0 text-tinta transition-transform duration-300 ${hoja ? "rotate-180" : ""}`}
              aria-hidden
            />
            <p
              aria-live="polite"
              className="flex flex-1 items-center justify-center gap-2 text-center font-titulo text-xl font-extrabold text-tinta"
            >
              {nuevos.length > 0 && (
                <span
                  className="h-2.5 w-2.5 animate-pulse rounded-full bg-sol ring-4 ring-sol/30"
                  aria-hidden
                />
              )}
              {titulo}
            </p>
            <List className="h-6 w-6 shrink-0 text-tinta" aria-hidden />
          </div>
        }
        peek={
          <div className="mb-1 space-y-2">
            {enCurso.length > 0 && nuevos.length === 0 && (
              <button
                onClick={() => setVista("ruta")}
                className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-brand text-lg font-semibold text-white transition-transform duration-150 ease-out active:scale-[0.98]"
              >
                <Route className="h-5 w-5" aria-hidden />
                Ver mi ruta
              </button>
            )}
            {/* Conectarse para empezar a recibir pedidos; desconectarse al acabar (el mismo botón). */}
            <button
              onClick={() => void cambiarConexion()}
              disabled={cambiando || sesionCaducada}
              aria-pressed={conectado}
              className={`flex w-full items-center justify-center gap-2 rounded-2xl font-titulo font-extrabold transition-transform duration-150 ease-out active:scale-[0.98] disabled:opacity-60 ${
                conectado
                  ? "min-h-12 border-2 border-brand-dark/15 bg-white text-base text-brand-dark"
                  : "min-h-16 bg-sol text-xl text-tinta shadow-[0_4px_14px_rgba(255,194,14,0.45)]"
              }`}
            >
              <Power
                className={conectado ? "h-5 w-5" : "h-6 w-6"}
                aria-hidden
              />
              {cambiando
                ? "Un momento…"
                : conectado
                  ? "Desconectarme"
                  : "Conectarme"}
            </button>
          </div>
        }
      >
        <div className="flex flex-col gap-4 pt-1">
          <PermisoAvisos />

          {cargadoEn === null && !error && (
            <div
              aria-busy="true"
              aria-label="Cargando pedidos"
              className="space-y-3"
            >
              <div className="h-36 animate-pulse rounded-3xl bg-neutral-100" />
            </div>
          )}

          {nuevos.length > 0 && (
            <section aria-labelledby="t-nuevos" className="space-y-3">
              <h2
                id="t-nuevos"
                className="font-titulo text-lg font-extrabold text-brand-dark"
              >
                Nuevos · {nuevos.length}
              </h2>
              {nuevos.map(tarjeta)}
            </section>
          )}

          {enCurso.length > 0 && (
            <section aria-labelledby="t-curso" className="space-y-3">
              <h2
                id="t-curso"
                className="font-titulo text-lg font-extrabold text-brand-dark"
              >
                En curso · {enCurso.length}
              </h2>
              {nuevos.length > 0 && (
                <button
                  onClick={() => setVista("ruta")}
                  className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-brand text-lg font-semibold text-white"
                >
                  <Route className="h-5 w-5" aria-hidden />
                  Ver mi ruta
                </button>
              )}
              {enCurso.map(tarjeta)}
            </section>
          )}

          {cargadoEn !== null &&
            nuevos.length === 0 &&
            enCurso.length === 0 && (
              <section className="flex flex-col items-center gap-2 py-4 text-center">
                <Image
                  src="/marca/mico.webp"
                  alt=""
                  width={120}
                  height={120}
                  className="h-24 w-24 rounded-3xl"
                />
                <h2 className="font-titulo text-xl font-extrabold text-brand-dark">
                  {conectado ? "Todo listo" : "Estás desconectado"}
                </h2>
                <p className="max-w-xs text-base text-tinta/80">
                  {conectado
                    ? "Cuando banana's te asigne un pedido, aparecerá aquí y sonará."
                    : "Conéctate para empezar a llevar pedidos. Mientras estés desconectado, banana's no te los puede asignar."}
                </p>
              </section>
            )}

          {hechos.length > 0 && (
            // Plegados por defecto: se despliegan con un toque.
            <section className="space-y-3">
              <h2>
                <button
                  onClick={() => setVerHechos((v) => !v)}
                  aria-expanded={verHechos}
                  aria-controls="lista-hechos"
                  className="flex min-h-12 w-full items-center justify-between gap-2 rounded-2xl bg-neutral-100 px-4 font-titulo text-lg font-extrabold text-neutral-700"
                >
                  Hechos hoy · {hechos.length}
                  <ChevronDown
                    className={`h-6 w-6 shrink-0 transition-transform duration-300 ${verHechos ? "rotate-180" : ""}`}
                    aria-hidden
                  />
                </button>
              </h2>
              {verHechos && (
                <div id="lista-hechos" className="space-y-3">
                  {hechos.map(tarjeta)}
                </div>
              )}
            </section>
          )}

          <button
            onClick={() => void consultar()}
            className="mx-auto flex min-h-12 items-center gap-2 rounded-full px-4 text-sm text-neutral-700"
          >
            <RefreshCw className="h-4 w-4" aria-hidden />
            Actualizar
          </button>
        </div>
      </NavSheet>

      {aviso && (
        <p
          role="alert"
          className="fixed inset-x-4 bottom-[max(env(safe-area-inset-bottom),1rem)] z-[80] mx-auto max-w-md rounded-2xl bg-tinta px-4 py-3 text-center text-base text-white shadow-lg"
        >
          {aviso}
        </p>
      )}

      {vista === "ruta" && (
        <Ruta
          salidaTienda={salidaTienda}
          onCerrar={() => setVista("bandeja")}
          onAbrir={setAbierta}
          onNavegar={() => setVista("navegar")}
        />
      )}
      {vista === "navegar" && (
        <div className="fixed inset-0 z-50 bg-white">
          <NavErrorBoundary onExit={() => setVista("ruta")}>
            <NavigationView
              onExit={() => setVista("ruta")}
              reparto={{
                actions: (stop, ctx) => (
                  <PanelEntrega
                    key={stop.id}
                    id={stop.id}
                    cerca={ctx.arrived}
                    onEntregada={ctx.delivered}
                    onNoEntregado={ctx.failed}
                    onError={setAviso}
                  />
                ),
                onFail: async (stop, motivo) => {
                  try {
                    if (
                      (await fallar(stop.id, motivo || "Sin motivo")) ===
                      "en_cola"
                    )
                      setAviso(MENSAJES.en_cola);
                    return true;
                  } catch (e) {
                    setAviso(
                      e instanceof ErrorReparto
                        ? e.message
                        : "No se pudo guardar. Inténtalo de nuevo.",
                    );
                    return false;
                  }
                },
                finished: <ResumenRuta onSalir={() => setVista("bandeja")} />,
                isla,
              }}
            />
          </NavErrorBoundary>
        </div>
      )}

      {entrante && !ficha && !paraRechazar && (
        <PedidoEntrante
          key={entrante.id}
          entrega={entrante}
          cuantos={nuevos.length}
          tienda={salidaTienda}
          ocupada={Boolean(ocupadas[entrante.id])}
          pendiente={Boolean(pendientes[entrante.id])}
          // En ruta, se acepta y se sigue navegando; si no, se abre el panel para ver el pedido.
          onAceptar={() =>
            hacer(() => aceptar(entrante.id)).then(
              () => vista === "bandeja" && setHoja(true),
            )
          }
          onLuego={() => setLuego((l) => new Set(l).add(entrante.id))}
        />
      )}

      {ficha && (
        <Ficha
          entrega={ficha}
          zonaHoraria={zonaHoraria}
          ocupada={Boolean(ocupadas[ficha.id])}
          pendiente={Boolean(pendientes[ficha.id])}
          onCerrar={() => setAbierta(null)}
          onAceptar={() => hacer(() => aceptar(ficha.id))}
          onRechazar={() => setRechazando(ficha.id)}
          onNoEntregado={() => setFallando(ficha.id)}
          onError={setAviso}
        />
      )}
      {fallando && (
        <div className="fixed inset-0 z-[60]">
          <FailReasonSheet
            title={`Pedido ${entregas.find((e) => e.id === fallando)?.order.name ?? ""}`}
            onCancel={() => setFallando(null)}
            onConfirm={(motivo) =>
              hacer(async () => {
                const r = await fallar(fallando, motivo || "Sin motivo");
                setFallando(null);
                setAbierta(null);
                return r;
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
              const r = await rechazar(paraRechazar.id, motivo);
              setRechazando(null);
              setAbierta(null);
              return r;
            })
          }
        />
      )}
    </div>
  );
}
