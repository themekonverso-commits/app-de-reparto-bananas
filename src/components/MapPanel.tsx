"use client";

import { CircleCheck, Download, LocateOff } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useGoogleMaps } from "@/lib/googleMaps";
import { deleteStoredMap, downloadMap, getStoredMap } from "@/lib/offlineMap";
import { useMyLocation } from "@/lib/useMyLocation";

// MapLibre necesita el navegador: no se carga en el servidor.
const MapView = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => <div className="h-72 w-full animate-pulse rounded-xl bg-[#e8ece9]" />,
});

const GoogleMapView = dynamic(() => import("./GoogleMapView"), {
  ssr: false,
  loading: () => <div className="h-72 w-full animate-pulse rounded-xl bg-[#e8ece9]" />,
});

type Status = "checking" | "online" | "downloading" | "offline-ready";

export default function MapPanel() {
  const [status, setStatus] = useState<Status>("checking");
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const gmaps = useGoogleMaps();
  // Tu posición en tiempo real sobre el mapa (el navegador pide el permiso la primera vez).
  const my = useMyLocation();

  useEffect(() => {
    let cancelled = false;
    getStoredMap()
      .then((f) => {
        if (cancelled) return;
        setFile(f);
        setStatus(f ? "offline-ready" : "online");
      })
      .catch(() => !cancelled && setStatus("online"));
    return () => {
      cancelled = true;
    };
  }, []);

  async function download() {
    setError(null);
    setStatus("downloading");
    setProgress(0);
    try {
      // El 92 % es el mapa (60 MB); el resto, el mapa de calles (2,4 MB) y las direcciones (2,6 MB).
      await downloadMap((p) => setProgress(p * 0.92));
      const [{ prepareRoutes }, { loadAddressIndex, loadPlaceIndex }, { GRAPH_ASSETS }, { loadOfflineAsset }] = await Promise.all([
        import("@/lib/graph/client"),
        import("@/lib/address/load"),
        import("@/lib/graph/load"),
        import("@/lib/offlineAsset"),
      ]);
      await prepareRoutes();
      // Los mapas para ir en bici y a pie solo se guardan: se preparan al elegir ese modo.
      await Promise.all([loadOfflineAsset(GRAPH_ASSETS.bike), loadOfflineAsset(GRAPH_ASSETS.foot)]);
      setProgress(0.96);
      await Promise.all([loadAddressIndex(), loadPlaceIndex()]);
      await (await import("@/lib/nav/speedData")).loadSpeedData();
      setProgress(1);
      setFile(await getStoredMap());
      setStatus("offline-ready");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStatus("online");
    }
  }

  async function remove() {
    if (!confirm("¿Borrar el mapa guardado? Necesitarás conexión para ver el mapa.")) return;
    await deleteStoredMap();
    setFile(null);
    setStatus("online");
  }

  return (
    <section className="flex flex-col gap-2">
      {/* Mapa de Google si hay conexión y clave; si no, el mapa propio (también sin conexión). */}
      {gmaps.status === "ready" && gmaps.libs ? (
        <GoogleMapView libs={gmaps.libs} me={my.location} />
      ) : status === "checking" || gmaps.status === "loading" ? (
        <div className="h-72 w-full animate-pulse rounded-xl bg-[#e8ece9]" />
      ) : (
        <MapView offlineFile={file} me={my.location} />
      )}
      {my.status === "denied" && (
        <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-snug text-amber-900">
          <LocateOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            Sin permiso de ubicación no puedes verte en el mapa. Actívalo en los ajustes del navegador para este sitio y{" "}
            <button onClick={my.retry} className="font-semibold underline">
              vuelve a intentarlo
            </button>
            .
          </span>
        </p>
      )}
      <div className="flex items-center justify-between gap-2 text-xs">
        {status === "offline-ready" && (
          <>
            <span className="flex items-center gap-1 font-medium text-brand-dark">
            <CircleCheck className="h-3.5 w-3.5" aria-hidden /> Mapa de Sevilla guardado: funciona sin conexión
          </span>
            <button onClick={remove} className="text-neutral-500 underline">
              Borrar
            </button>
          </>
        )}
        {status === "online" && (
          <button onClick={download} className="w-full rounded-lg bg-white px-3 py-2 text-sm leading-snug font-medium text-brand-dark ring-1 ring-brand/30">
            <Download className="mr-1 inline h-4 w-4 align-[-3px]" aria-hidden />Descargar mapa de Sevilla para usar sin conexión (72 MB)
          </button>
        )}
        {status === "downloading" && (
          <div className="w-full">
            <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-200">
              <div className="h-full bg-brand transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
            <p className="mt-1 text-neutral-600">Descargando mapa… {Math.round(progress * 100)}%</p>
          </div>
        )}
      </div>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">{error}</p>}
    </section>
  );
}
