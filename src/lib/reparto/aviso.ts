/** Aviso de pedido nuevo con la app abierta: sonido, vibración y notificación del sistema si hay permiso. */

let audio: AudioContext | null = null;

/** Los navegadores solo dejan sonar tras un toque: se llama en el primer toque de la pantalla. */
export function prepararSonido(): void {
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    audio ??= new Ctor();
    if (audio.state === "suspended") void audio.resume();
  } catch {
    // sin sonido: quedan la vibración y la notificación
  }
}

/** Tres notas ascendentes, cortas y claras (se oye con el móvil en el soporte de la moto). */
export function sonar(): void {
  if (!audio || audio.state !== "running") return;
  const t0 = audio.currentTime;
  [660, 880, 1175].forEach((hz, i) => {
    const osc = audio!.createOscillator();
    const gan = audio!.createGain();
    const t = t0 + i * 0.16;
    osc.type = "triangle";
    osc.frequency.value = hz;
    gan.gain.setValueAtTime(0.0001, t);
    gan.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
    gan.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    osc.connect(gan).connect(audio!.destination);
    osc.start(t);
    osc.stop(t + 0.24);
  });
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

export function avisarPedidoNuevo(cuantos: number, zona: string): void {
  sonar();
  vibrar();
  void notificar(cuantos === 1 ? "Pedido nuevo" : `${cuantos} pedidos nuevos`, cuantos === 1 ? zona : "Abre la app para aceptarlos", "pedido-nuevo");
}
