// Service worker de banana's Reparto: permite abrir la app sin conexión.
//
// - Páginas: primero la red (con límite de espera); si no hay, la última copia guardada.
// - Archivos con versión en el nombre (/_next/static, fuentes, iconos, worker del mapa):
//   primero la copia guardada, porque nunca cambian.
// - El archivo del mapa (.pmtiles) NO pasa por aquí: lo guarda la propia app al pulsar
//   "Descargar mapa", y se lee con peticiones parciales que este caché no sabe servir.
const VERSION = "v7";
const SHELL_CACHE = `reparto-shell-${VERSION}`;
// Con conexión se espera a la red (una página vieja pediría archivos que ya no existen);
// solo si no responde en este tiempo se usa la copia guardada.
const NETWORK_TIMEOUT_MS = 12000;

self.addEventListener("install", (event) => {
  event.waitUntil(saveApp().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("reparto-shell-") && k !== SHELL_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/maps/") || url.pathname.startsWith("/api/") || req.headers.has("range")) return;

  if (req.mode === "navigate") {
    event.respondWith(networkFirst(req));
    return;
  }
  const immutable =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/basemaps-assets/") ||
    url.pathname.startsWith("/maplibre/");
  event.respondWith(immutable ? cacheFirst(req) : staleWhileRevalidate(req, event));
});

async function networkFirst(req) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const res = await withTimeout(fetch(req), NETWORK_TIMEOUT_MS);
    // La app es una sola página: solo se guarda la de verdad, no la de iniciar sesión.
    if (isApp(req, res)) cache.put("/", res.clone());
    return res;
  } catch {
    return (await cache.match("/")) ?? offlinePage();
  }
}

/** "/" con la sesión iniciada; si redirige (a entrar), no es la app. */
const isApp = (req, res) => res.ok && !res.redirected && new URL(req.url).pathname === "/";

/** Copia de la app al instalar, solo si hay sesión (si no, se guarda en la primera visita). */
async function saveApp() {
  try {
    const req = new Request("/");
    const res = await fetch(req);
    if (isApp(req, res)) await (await caches.open(SHELL_CACHE)).put("/", res);
  } catch {
    // sin conexión al instalar: se guardará al abrir la app
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(SHELL_CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

async function staleWhileRevalidate(req, event) {
  const cache = await caches.open(SHELL_CACHE);
  const hit = await cache.match(req);
  const update = fetch(req)
    .then((res) => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    })
    .catch(() => hit);
  if (hit) {
    event.waitUntil(update);
    return hit;
  }
  return (await update) ?? new Response("", { status: 504 });
}

/** Sin red ni copia guardada: una pantalla clara con «Reintentar» (nunca una pantalla en blanco o negro). */
function offlinePage() {
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#023626"><title>banana's Reparto</title></head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f4f6f5;color:#14201d;font:16px system-ui,sans-serif;text-align:center">
<main style="padding:24px;max-width:340px"><h1 style="font-size:22px;margin:0 0 8px">No se pudo abrir banana's Reparto</h1>
<p style="margin:0 0 20px;color:#4b5563">Comprueba que tienes conexión a internet y vuelve a intentarlo.</p>
<button onclick="location.reload()" style="border:0;border-radius:12px;background:#0F6B4E;color:#fff;font:600 16px system-ui,sans-serif;padding:12px 28px">Reintentar</button></main></body></html>`;
  return new Response(html, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    );
  });
}

// Avisos (Web Push): el servidor manda { titulo, cuerpo, etiqueta }, sin datos del cliente.
self.addEventListener("push", (event) => {
  let aviso = { titulo: "banana's Reparto", cuerpo: "Tienes novedades.", etiqueta: "reparto" };
  try {
    if (event.data) aviso = { ...aviso, ...event.data.json() };
  } catch {
    // aviso sin cuerpo legible: se muestra el genérico
  }
  event.waitUntil(
    self.registration.showNotification(aviso.titulo, {
      body: aviso.cuerpo,
      tag: aviso.etiqueta,
      renotify: true,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      vibrate: [180, 90, 180],
    }),
  );
});

// Al tocar el aviso: se trae la app al frente (o se abre).
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ventanas) => {
      const abierta = ventanas.find((v) => new URL(v.url).origin === self.location.origin);
      return abierta ? abierta.focus() : self.clients.openWindow("/");
    }),
  );
});
