"use client";

import { Flashlight, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Props = {
  /** Foto recortada al recuadro. */
  onCapture(photo: Blob): void;
  onClose(): void;
  /** La cámara no se puede abrir aquí: usar la del sistema. */
  onFallback(): void;
  /** Mensaje del último escaneo ("Leyendo…", "Añadida: …"). */
  note: string | null;
  busy: boolean;
};

/** Recuadro guía, en fracción de la pantalla (ancho) y proporción de una etiqueta. */
const GUIDE_W = 0.88;
const GUIDE_RATIO = 0.72; // alto / ancho

/**
 * Escáner a pantalla completa, como un lector de QR: la cámara trasera en vivo,
 * un recuadro para encuadrar la etiqueta y el botón de disparo. Se queda abierto
 * para escanear un paquete tras otro.
 */
export default function LabelCamera({ onCapture, onClose, onFallback, note, busy }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const guideRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [torch, setTorch] = useState<{ on: boolean } | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    if (!navigator.mediaDevices?.getUserMedia) {
      onFallback();
      return;
    }
    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      })
      .then(async (s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        const track = s.getVideoTracks()[0];
        trackRef.current = track;
        const caps = (track.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { torch?: boolean };
        if (caps.torch) setTorch({ on: false });
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = s;
        await video.play().catch(() => {});
        setReady(true);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        const name = e instanceof DOMException ? e.name : "";
        setError(
          name === "NotAllowedError"
            ? "RutaVoz no tiene permiso para usar la cámara. Actívalo en los ajustes del navegador para este sitio, o usa la cámara del sistema."
            : name === "NotFoundError"
              ? "No se encuentra ninguna cámara."
              : "No se pudo abrir la cámara.",
        );
      });
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
      trackRef.current = null;
    };
  }, [onFallback]);

  function toggleTorch() {
    const track = trackRef.current;
    if (!track || !torch) return;
    const on = !torch.on;
    track
      .applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] })
      .then(() => setTorch({ on }))
      .catch(() => setTorch(null));
  }

  /** Recorta del vídeo lo que se ve dentro del recuadro (el vídeo llena la pantalla recortado). */
  function capture() {
    const video = videoRef.current;
    const guide = guideRef.current;
    if (!video || !guide || !video.videoWidth || busy) return;
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const box = video.getBoundingClientRect();
    const g = guide.getBoundingClientRect();
    const scale = Math.max(box.width / vw, box.height / vh); // object-cover
    const offX = (box.width - vw * scale) / 2;
    const offY = (box.height - vh * scale) / 2;
    const margin = 0.06; // un poco más que el recuadro, por si la etiqueta se sale
    const sx = Math.max(0, (g.left - box.left - offX) / scale - (g.width / scale) * margin);
    const sy = Math.max(0, (g.top - box.top - offY) / scale - (g.height / scale) * margin);
    const sw = Math.min(vw - sx, (g.width / scale) * (1 + 2 * margin));
    const sh = Math.min(vh - sy, (g.height / scale) * (1 + 2 * margin));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(sw);
    canvas.height = Math.round(sh);
    canvas.getContext("2d")?.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((b) => b && onCapture(b), "image/jpeg", 0.92);
  }

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-black text-white" role="dialog" aria-modal="true" aria-label="Escanear etiqueta">
      <video ref={videoRef} playsInline muted autoPlay className="absolute inset-0 h-full w-full object-cover" />

      {/* Oscurece todo menos el recuadro */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div
          ref={guideRef}
          className="rounded-2xl border-4 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
          style={{ width: `${GUIDE_W * 100}vw`, maxWidth: 560, aspectRatio: `${1 / GUIDE_RATIO}` }}
        />
      </div>

      <div className="relative flex items-center justify-between p-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <button onClick={onClose} aria-label="Cerrar la cámara" className="flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-2xl">
          <X className="h-6 w-6" aria-hidden />
        </button>
        <p className="rounded-full bg-black/50 px-3 py-1.5 text-sm">Encuadra la dirección de la etiqueta</p>
        {torch ? (
          <button
            onClick={toggleTorch}
            aria-label={torch.on ? "Apagar la linterna" : "Encender la linterna"}
            aria-pressed={torch.on}
            className={`flex h-11 w-11 items-center justify-center rounded-full text-xl ${torch.on ? "bg-yellow-300 text-black" : "bg-black/50"}`}
          >
            <Flashlight className="h-6 w-6" aria-hidden />
          </button>
        ) : (
          <span className="w-11" />
        )}
      </div>

      <div className="flex-1" />

      <div className="relative flex flex-col items-center gap-3 p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {error ? (
          <div className="max-w-sm rounded-xl bg-white p-4 text-center text-sm text-neutral-800">
            <p>{error}</p>
            <button onClick={onFallback} className="mt-3 rounded-lg bg-brand px-4 py-2 font-semibold text-white">
              Usar la cámara del sistema
            </button>
          </div>
        ) : (
          <>
            {note && (
              <p role="status" className="max-w-sm rounded-xl bg-black/70 px-4 py-2 text-center text-sm">
                {note}
              </p>
            )}
            <button
              onClick={capture}
              disabled={!ready || busy}
              aria-label="Hacer la foto"
              className={`flex h-20 w-20 items-center justify-center rounded-full border-4 border-white ${busy ? "animate-pulse bg-white/40" : "bg-white/90 active:bg-white"} disabled:opacity-60`}
            >
              <span className="h-14 w-14 rounded-full border-2 border-black/20 bg-white" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
