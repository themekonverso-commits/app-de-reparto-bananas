"use client";

import { Building2, Camera, MapPin, Mic, Store } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { loadAddressIndex, loadPlaceIndex } from "@/lib/address/load";
import { mergeResults, PLACES_ATTRIBUTION, searchPlaces } from "@/lib/address/online";
import { findLabelAddress } from "@/lib/address/label";
import { bestHeard } from "@/lib/address/heard";
import { mergePlaces, OSM_ATTRIBUTION, type PlaceIndex } from "@/lib/address/places";
import { parseQuery, resultLabel, type AddressIndex, type AddressResult } from "@/lib/address/search";
import { readPhotoText, warmUpReader, type OcrProgress } from "@/lib/ocr";
import type { LatLng } from "@/lib/types";
import { useDictation } from "@/lib/useDictation";
import LabelCamera from "./LabelCamera";

type Props = {
  placeholder: string;
  onPick(result: AddressResult): void;
  /** Prioriza resultados cerca de este punto (p. ej. la salida). */
  near?: LatLng;
  autoFocus?: boolean;
  /** Muestra el botón de cámara para leer la dirección de la etiqueta de un paquete. */
  scan?: boolean;
};

type ScanState =
  | { phase: "idle" }
  | { phase: "busy"; note: string }
  | { phase: "done"; note: string }
  | { phase: "error"; note: string };

const PLACES_DELAY_MS = 300;

/**
 * Cuadro de búsqueda de direcciones y sitios con sugerencias mientras se escribe o se dicta.
 * Las direcciones (Catastro) y los negocios y lugares con nombre (OpenStreetMap: ópticas, bares,
 * colegios, edificios…) funcionan sin conexión; con conexión se añaden los de CartoCiudad.
 */
export default function AddressSearch({ placeholder, onPick, near, autoFocus, scan }: Props) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState<AddressIndex | null>(null);
  const [placeIndex, setPlaceIndex] = useState<PlaceIndex | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [places, setPlaces] = useState<{ query: string; items: AddressResult[] }>({ query: "", items: [] });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [scanState, setScanState] = useState<ScanState>({ phase: "idle" });
  const scanning = scanState.phase === "busy";
  const [camera, setCamera] = useState(false);

  const dictation = useDictation((text, final, options) => {
    setQuery(text);
    setActive(0);
    setOpen(true);
    ensureIndex();
    if (!final) return;
    inputRef.current?.focus();
    // De las lecturas posibles, la que existe en el callejero ("Feria" mejor que "Ferias").
    if (options.length > 1)
      loadAddressIndex()
        .then((ix) => setQuery((q) => (q === text ? bestHeard(ix, options, near) : q)))
        .catch(() => {});
  });

  // Los índices (~3 MB) se cargan al empezar a usar el buscador, no al abrir la app.
  function ensureIndex() {
    if (status !== "idle" && status !== "error") return;
    // Los negocios van aparte: si fallan, las direcciones siguen funcionando.
    loadPlaceIndex()
      .then(setPlaceIndex)
      .catch(() => {});
    setStatus("loading");
    setError(null);
    loadAddressIndex()
      .then((ix) => {
        setIndex(ix);
        setStatus("ready");
      })
      .catch((e) => {
        setError(e instanceof Error ? e.message : String(e));
        setStatus("error");
      });
  }

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  // Lugares en línea: se piden al dejar de escribir; sin conexión simplemente no hay.
  const trimmed = query.trim();
  useEffect(() => {
    if (trimmed.length < 3 || dictation.listening) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      if (!navigator.onLine) return;
      searchPlaces(trimmed, ctrl.signal)
        .then((items) => setPlaces({ query: trimmed, items }))
        .catch(() => {}); // sin lugares: quedan las direcciones locales
    }, PLACES_DELAY_MS);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [trimmed, dictation.listening]);

  const local = index && trimmed.length >= 2 ? index.search(query, { limit: 6, near }) : [];
  const offlinePlaces = placeIndex && trimmed.length >= 3 ? placeIndex.search(query, { limit: 5, near }) : [];
  const placeItems = mergePlaces(offlinePlaces, places.query === trimmed ? places.items : []);
  const results = mergeResults(local, placeItems, parseQuery(query)?.number != null, 8);
  const showList = open && trimmed.length >= 2;

  function pick(r: AddressResult) {
    onPick(r);
    setQuery("");
    setOpen(false);
    setActive(0);
  }

  /**
   * Foto de la etiqueta → texto (en el teléfono) → dirección del Catastro.
   * Si está clara se añade sola; si no, se deja escrita para elegir en la lista.
   * Del texto leído solo se usa la dirección; no se guarda nada más.
   */
  async function scanLabel(file: Blob) {
    setScanState({ phase: "busy", note: "Leyendo la etiqueta…" });
    setStatus((s) => (s === "ready" ? s : "loading"));
    try {
      const progress = (p: OcrProgress) =>
        setScanState({
          phase: "busy",
          note: p.stage === "loading" ? "Preparando el lector de etiquetas (solo la primera vez)…" : `Leyendo la etiqueta… ${Math.round(p.progress * 100)} %`,
        });
      const [ix, text] = await Promise.all([loadAddressIndex(), readPhotoText(file, "clean", progress)]);
      setIndex(ix);
      setStatus("ready");
      let match = findLabelAddress(ix, text, near);
      // Segunda lectura con la foto tal cual (p. ej. letra clara sobre fondo de color).
      if (!match.result) match = findLabelAddress(ix, await readPhotoText(file, "raw", progress), near);
      if (match.result && match.confident) {
        onPick(match.result);
        setScanState({ phase: "done", note: `Añadida: ${resultLabel(match.result)}` });
      } else if (match.query) {
        setCamera(false);
        setQuery(match.query);
        setActive(0);
        setOpen(true);
        inputRef.current?.focus();
        setScanState({ phase: "done", note: "Revisa la dirección leída y toca la buena en la lista." });
      } else {
        setScanState({
          phase: "error",
          note: "No encuentro una dirección de la provincia de Sevilla en la foto. Acércate a la etiqueta, con luz y sin reflejos, o escríbela.",
        });
      }
    } catch (e) {
      setStatus((s) => (s === "loading" ? "idle" : s));
      setScanState({ phase: "error", note: `No se pudo leer la foto: ${e instanceof Error ? e.message : String(e)}` });
    }
  }

  /** Abre el escáner (cámara en vivo); si el navegador no lo permite, la cámara del sistema. */
  function openCamera() {
    setScanState({ phase: "idle" });
    warmUpReader(); // el lector y las direcciones se van cargando mientras se encuadra
    loadAddressIndex().catch(() => {});
    if (typeof navigator.mediaDevices?.getUserMedia === "function") setCamera(true);
    else fileRef.current?.click();
  }

  const openSystemCamera = useCallback(() => {
    setCamera(false);
    fileRef.current?.click();
  }, []);

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" && results.length) {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (a + 1) % results.length);
    } else if (e.key === "ArrowUp" && results.length) {
      e.preventDefault();
      setActive((a) => (a - 1 + results.length) % results.length);
    } else if (e.key === "Enter" && showList && results[active]) {
      e.preventDefault();
      pick(results[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  const footer =
    status === "loading"
      ? "Cargando direcciones…"
      : status === "error" && results.length === 0
        ? error
        : results.length === 0
          ? "Sin resultados. Prueba con calle y número («Feria 45») o con el nombre del sitio."
          : [
              "Direcciones: D.G. del Catastro",
              results.some((r) => r.id.startsWith("osm:")) ? OSM_ATTRIBUTION : null,
              results.some((r) => r.id.startsWith("cc:")) ? PLACES_ATTRIBUTION : null,
            ]
              .filter(Boolean)
              .join(" · ");

  return (
    <div className="relative">
      <div className="flex gap-2">
        <input
          ref={inputRef}
          type="search"
          value={query}
          placeholder={dictation.listening ? "Escuchando… di calle y número" : placeholder}
          onFocus={() => {
            ensureIndex();
            setOpen(true);
          }}
          onBlur={() => setTimeout(() => setOpen(false), 150)} // deja tiempo al toque en una sugerencia
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
            ensureIndex();
          }}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && results[active] ? `${listId}-${active}` : undefined}
          autoComplete="off"
          enterKeyHint="search"
          className="min-w-0 flex-1 rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
        />
        {scan && (
          <>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = ""; // permite volver a elegir la misma foto
                if (file) void scanLabel(file);
              }}
            />
            <button
              type="button"
              onClick={openCamera}
              disabled={scanning}
              aria-label="Escanear la etiqueta del paquete"
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border text-lg ${
                scanning ? "animate-pulse border-brand bg-brand-soft" : "border-neutral-300 bg-white text-neutral-700"
              }`}
            >
              <Camera className="h-5 w-5" aria-hidden />
            </button>
          </>
        )}
        {dictation.supported && (
          <button
            type="button"
            onClick={dictation.listening ? dictation.stop : dictation.start}
            aria-label={dictation.listening ? "Dejar de escuchar" : "Dictar dirección"}
            aria-pressed={dictation.listening}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border text-lg ${
              dictation.listening ? "animate-pulse border-red-500 bg-red-50 text-red-600" : "border-neutral-300 bg-white text-neutral-700"
            }`}
          >
            <Mic className="h-5 w-5" aria-hidden />
          </button>
        )}
      </div>
      {camera && (
        <LabelCamera
          onCapture={(photo) => void scanLabel(photo)}
          onClose={() => setCamera(false)}
          onFallback={openSystemCamera}
          note={scanState.phase === "idle" ? null : scanState.note}
          busy={scanning}
        />
      )}
      {scanState.phase !== "idle" && (
        <p
          className={`mt-1 text-xs ${scanState.phase === "error" ? "text-red-700" : scanState.phase === "busy" ? "text-neutral-600" : "text-emerald-700"}`}
          role={scanState.phase === "error" ? "alert" : "status"}
        >
          {scanState.note}
        </p>
      )}
      {dictation.error && (
        <p className="mt-1 text-xs text-red-700" role="alert">
          {dictation.error}
        </p>
      )}
      {showList && (
        <div className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-lg border border-neutral-200 bg-white shadow-lg">
          <ul id={listId} role="listbox" aria-label="Direcciones y sitios encontrados">
            {results.map((r, i) => (
              <li
                key={r.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()} // que el input no pierda el foco antes del clic
                onClick={() => pick(r)}
                onMouseEnter={() => setActive(i)}
                className={`cursor-pointer px-3 py-2 ${i === active ? "bg-brand-soft" : ""}`}
              >
                <p className="text-sm font-medium text-neutral-900">
                  {r.kind === "town" ? <Building2 className="mr-1 inline h-4 w-4 align-[-2px] text-neutral-500" aria-hidden /> : r.id.startsWith("osm:") ? <Store className="mr-1 inline h-4 w-4 align-[-2px] text-neutral-500" aria-hidden /> : r.kind === "place" ? <MapPin className="mr-1 inline h-4 w-4 align-[-2px] text-neutral-500" aria-hidden /> : null}
                  {r.label}
                  {r.approximate && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">nº más cercano</span>}
                </p>
                <p className="text-xs text-neutral-500">{r.detail}</p>
              </li>
            ))}
          </ul>
          <p className="px-3 py-2 text-xs text-neutral-500" aria-live="polite">
            {footer}
          </p>
        </div>
      )}
    </div>
  );
}
