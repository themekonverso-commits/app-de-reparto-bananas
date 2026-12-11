/** Voz de la navegación (síntesis del propio teléfono, funciona sin conexión si tiene voz en español). */

let muted = false;
let voice: SpeechSynthesisVoice | null | undefined;

const supported = () =>
  typeof window !== "undefined" && "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance === "function";

function pickVoice(): SpeechSynthesisVoice | null {
  if (voice !== undefined && voice !== null) return voice;
  const voices = speechSynthesis.getVoices();
  if (voices.length === 0) return null; // aún cargando: se usa la voz por defecto con lang es-ES
  voice =
    voices.find((v) => v.lang === "es-ES" && v.localService) ??
    voices.find((v) => v.lang === "es-ES") ??
    voices.find((v) => v.lang.startsWith("es")) ??
    null;
  return voice;
}

export function setMuted(value: boolean): void {
  muted = value;
  if (value) stopSpeaking();
}

/**
 * Dice una frase. `interrupt` corta lo que se esté diciendo (para indicaciones urgentes);
 * si no, se pone a la cola.
 */
export function say(text: string, interrupt = false): void {
  if (muted || !supported() || !text) return;
  try {
    if (interrupt) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "es-ES";
    const v = pickVoice();
    if (v) u.voice = v;
    u.rate = 1.05;
    speechSynthesis.speak(u);
  } catch {
    // Algunos navegadores (p. ej. los integrados en otras apps) no tienen voz: se sigue sin ella.
  }
}

export function stopSpeaking(): void {
  try {
    if (supported()) speechSynthesis.cancel();
  } catch {
    // sin voz
  }
}

/**
 * Llamar dentro del toque en un botón: Safari (iPhone) solo deja hablar a la página si la primera
 * frase se pide durante un toque del usuario; después ya puede hablar sola.
 */
export function primeVoice(): void {
  if (!supported()) return;
  try {
    const u = new SpeechSynthesisUtterance(" ");
    u.volume = 0;
    speechSynthesis.speak(u);
  } catch {
    // sin voz
  }
}
