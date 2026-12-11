"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { spokenNumbersToDigits } from "./spokenNumbers";

/** Lo mínimo de la Web Speech API que usamos (TypeScript no la trae completa). */
type RecognitionResult = { isFinal: boolean; length: number; [alt: number]: { transcript: string } };
type RecognitionEvent = { resultIndex: number; results: ArrayLike<RecognitionResult> };
type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const ERRORS: Record<string, string> = {
  "not-allowed": "Permite el micrófono para dictar.",
  "service-not-allowed": "Este navegador no deja dictar aquí.",
  "no-speech": "No se oyó nada. Toca el micrófono y habla cerca del móvil.",
  "audio-capture": "No se encontró micrófono.",
  network: "El dictado necesita conexión a internet.",
  "language-not-supported": "El dictado en español no está disponible en este navegador.",
};

/** Cuántas lecturas distintas pide al reconocedor (luego se elige la que tenga sentido). */
const ALTERNATIVES = 5;
/** Si no oye nada, vuelve a escuchar sola estas veces antes de avisar. */
const SILENT_RETRIES = 1;

const noop = () => () => {};

/** Texto dictado listo para usar: números en cifras ("ocho" → "8") y sin espacios de más. */
export function cleanDictation(text: string): string {
  return spokenNumbersToDigits(text.replace(/\s+/g, " ").trim());
}

/**
 * Las frases completas posibles: la primera es la que el reconocedor cree más probable.
 * Las alternativas solo cambian el último trozo (lo anterior ya es definitivo).
 */
function readResults(results: ArrayLike<RecognitionResult>): string[] {
  let head = "";
  for (let i = 0; i < results.length - 1; i++) head += results[i][0].transcript;
  const last = results[results.length - 1];
  if (!last) return [];
  const out: string[] = [];
  for (let a = 0; a < last.length; a++) {
    const text = cleanDictation(head + (last[a]?.transcript ?? ""));
    if (text && !out.includes(text)) out.push(text);
  }
  return out;
}

/**
 * Dictado por voz (es-ES). onText recibe el texto mientras se habla (final=false)
 * y el definitivo al terminar (final=true), con los números en cifras. Con final=true
 * llegan también las otras lecturas posibles, para quedarse con la que tenga sentido.
 */
export function useDictation(onText: (text: string, final: boolean, alternatives: string[]) => void) {
  // En el servidor no hay micrófono: el botón aparece solo tras montar en un navegador que lo soporte.
  const supported = useSyncExternalStore(noop, () => recognitionCtor() !== null, () => false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<Recognition | null>(null);
  const stoppedRef = useRef(false);
  const onTextRef = useRef(onText);
  useEffect(() => {
    onTextRef.current = onText;
  });

  useEffect(
    () => () => {
      stoppedRef.current = true;
      recRef.current?.abort();
    },
    [],
  );

  const stop = useCallback(() => {
    stoppedRef.current = true;
    recRef.current?.stop();
  }, []);

  const start = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor || recRef.current) return;
    stoppedRef.current = false;
    let retries = SILENT_RETRIES;

    const listen = () => {
      const rec = new Ctor();
      rec.lang = "es-ES";
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = ALTERNATIVES;
      let options: string[] = [];
      let silent = false;
      rec.onresult = (e) => {
        options = readResults(e.results);
        if (options[0]) onTextRef.current(options[0], false, options);
      };
      rec.onerror = (e) => {
        if (e.error === "aborted") return;
        if (e.error === "no-speech" && retries > 0 && !stoppedRef.current) {
          silent = true; // se vuelve a escuchar en onend, sin mostrar error
          return;
        }
        setError(ERRORS[e.error] ?? `No se pudo dictar (${e.error}).`);
      };
      rec.onend = () => {
        recRef.current = null;
        if (silent && !options.length && !stoppedRef.current) {
          retries--;
          try {
            listen();
            return;
          } catch {
            // si no puede volver a empezar, se termina como siempre
          }
        }
        setListening(false);
        if (options[0]) onTextRef.current(options[0], true, options);
      };
      rec.start();
      recRef.current = rec;
    };

    setError(null);
    try {
      listen();
      setListening(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  return { supported, listening, error, start, stop };
}
