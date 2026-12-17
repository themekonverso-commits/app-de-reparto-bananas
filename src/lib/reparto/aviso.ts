/** Aviso de pedido nuevo con la app abierta: sonido, vibración y notificación del sistema si hay permiso. */

let audio: AudioContext | null = null;
let tono: AudioBuffer | null = null;
let sonando: AudioBufferSourceNode | null = null;
let notas: ReturnType<typeof setInterval> | null = null;
let tope: ReturnType<typeof setTimeout> | null = null;
/** Pedidos que ya sonaron sus 3 minutos sin respuesta: no vuelven a sonar. */
const agotados = new Set<string>();

/** Tono de pedido nuevo: 15 s de la canción (segundos 9 a 24), que se repite hasta aceptar. */
const TONO_URL = "/sonidos/pedido-nuevo-v2.mp3";
/** Por si nadie lo atiende: deja de sonar a los 3 minutos (el pedido sigue en la lista). */
const TOPE_MS = 3 * 60 * 1000;

async function cargarTono(ctx: AudioContext): Promise<void> {
  if (tono) return;
  try {
    const res = await fetch(TONO_URL);
    if (!res.ok) return;
    tono = await ctx.decodeAudioData(await res.arrayBuffer());
  } catch {
    // si no carga, suenan las tres notas de respaldo
  }
}

/** Los navegadores solo dejan sonar tras un toque: se llama en el primer toque de la pantalla. */
export function prepararSonido(): void {
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    audio ??= new Ctor();
    if (audio.state === "suspended") void audio.resume();
    void cargarTono(audio);
  } catch {
    // sin sonido: quedan la vibración y la notificación
  }
}

/** Tres notas cortas: respaldo mientras el tono no ha cargado. */
function tresNotas(ctx: AudioContext): void {
  const t0 = ctx.currentTime;
  [660, 880, 1175].forEach((hz, i) => {
    const osc = ctx.createOscillator();
    const gan = ctx.createGain();
    const t = t0 + i * 0.16;
    osc.type = "triangle";
    osc.frequency.value = hz;
    gan.gain.setValueAtTime(0.0001, t);
    gan.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
    gan.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    osc.connect(gan).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.24);
  });
}

/** ¿Está sonando el aviso de pedido nuevo? */
export function sonandoTimbre(): boolean {
  return sonando !== null || notas !== null;
}

/**
 * Empieza a sonar el aviso de pedido nuevo y no para hasta pararTimbre() (al aceptar o dejarlo para luego)
 * o hasta el tope de 3 minutos. Si ya está sonando, no hace nada.
 */
export function empezarTimbre(clave: string): void {
  if (!audio || audio.state !== "running" || sonandoTimbre() || agotados.has(clave)) return;
  const ctx = audio;
  if (tono) {
    const src = ctx.createBufferSource();
    src.buffer = tono;
    src.loop = true;
    src.connect(ctx.destination);
    src.start();
    sonando = src;
  } else {
    tresNotas(ctx);
    notas = setInterval(() => {
      if (tono) {
        // ya cargó: se pasa al tono de verdad
        pararTimbre();
        empezarTimbre(clave);
      } else tresNotas(ctx);
    }, 2500);
  }
  tope = setTimeout(() => {
    agotados.add(clave);
    pararTimbre();
  }, TOPE_MS);
}

export function pararTimbre(): void {
  try {
    sonando?.stop();
  } catch {
    // ya había terminado
  }
  sonando = null;
  if (notas) clearInterval(notas);
  notas = null;
  if (tope) clearTimeout(tope);
  tope = null;
}

export function vibrar(patron: number | number[] = [180, 90, 180]): void {
  try {
    navigator.vibrate?.(patron);
  } catch {
    // iPhone no vibra desde la web
  }
}

export async function notificar(titulo: string, cuerpo: string, etiqueta: string): Promise<void> {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const opciones: NotificationOptions = { body: cuerpo, tag: etiqueta, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png" };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification(titulo, opciones);
    else new Notification(titulo, opciones);
  } catch {
    // algunos móviles solo dejan notificar desde el service worker
  }
}

/** Vibración y notificación del sistema; el sonido lo lleva el timbre mientras el aviso está en pantalla. */
export function avisarPedidoNuevo(cuantos: number, zona: string): void {
  vibrar();
  void notificar(cuantos === 1 ? "Pedido nuevo" : `${cuantos} pedidos nuevos`, cuantos === 1 ? zona : "Abre la app para aceptarlos", "pedido-nuevo");
}

/**
 * Sonido al conectarse o desconectarse (el mismo para las dos cosas): dos notas cortas y una vibración breve.
 * Va tras un toque, así que el navegador lo deja sonar.
 */
export function sonarConexion(): void {
  prepararSonido();
  const ctx = audio;
  if (ctx) {
    void ctx.resume().catch(() => undefined);
    const t0 = ctx.currentTime + 0.02;
    [784, 1175].forEach((hz, i) => {
      const osc = ctx.createOscillator();
      const gan = ctx.createGain();
      const t = t0 + i * 0.12;
      osc.type = "sine";
      osc.frequency.value = hz;
      gan.gain.setValueAtTime(0.0001, t);
      gan.gain.exponentialRampToValueAtTime(0.45, t + 0.015);
      gan.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      osc.connect(gan).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(60);
}
