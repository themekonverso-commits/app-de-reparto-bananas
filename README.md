# banana's Reparto

App web instalable (PWA) para los repartidores de banana's. Reciben los pedidos que banana's les asigna en Konpify, los ordenan en una ruta y navegan giro a giro por voz. Es una copia de RutaVoz con otra marca y conectada a Konpify.

- **Estado y siguiente paso:** `docs/PROGRESO.md`. Decisiones en `docs/DECISIONES.md`, lo que depende de Stiven en `docs/BLOQUEOS.md`.
- **Producción:** https://bananas-reparto.vercel.app (Vercel, proyecto `bananas-reparto`).
- **Local:** `npm run dev -- --port 3096` (entrada `bananas-reparto` de `.claude/launch.json` del espacio de trabajo).

## Cómo se conecta con Konpify

```
móvil ──► /api/reparto/…  (servidor de esta app)  ──►  Konpify /api/v1/reparto/…
          añade la clave «App de reparto»               comprueba la clave y el token de Clerk
          y el token de sesión de Clerk                 del repartidor (X-Courier-Token)
```

- La clave de Konpify (`KONPIFY_CLAVE_REPARTO`) vive solo en el servidor. El navegador nunca la ve.
- `src/app/api/reparto/[...ruta]/route.ts` solo reenvía las rutas de una lista cerrada.
- Al entrar, la app llama a `POST /api/reparto/vincular`: Konpify une la cuenta de Clerk con el repartidor que tenga ese email (verificado). Si no hay ninguno: «Tu cuenta no está dada de alta en banana's».
- Konpify valida el token con los datos de Clerk guardados en Configuración › Repartidores de la tienda (emisor, JWKS y orígenes permitidos). El token de sesión de Clerk lleva `email` y `email_verified` (`session.claims`).

## Avisos de pedidos nuevos

- **Con la app abierta:** la bandeja consulta cada 10 s; si llega un pedido suena, vibra y muestra una notificación.
- **Con la app cerrada (Web Push):** Konpify llama a `POST /api/webhooks/konpify` (temas `deliveries/assigned` y `deliveries/unassigned`, firmado). La app busca las suscripciones del repartidor, guardadas en los metadatos privados de su usuario de Clerk, y manda el aviso. El aviso no lleva datos del cliente.
- El webhook se crea en Konpify › Configuración › Webhooks de la tienda, con la URL `https://<dominio>/api/webhooks/konpify`; el secreto que enseña va en `KONPIFY_WEBHOOK_SECRET`.
- En iPhone los avisos solo existen con la app añadida a la pantalla de inicio.

## Ganancias

Menú de hamburguesa (`src/components/reparto/Menu.tsx`) › **Ganancias** (`Ganancias.tsx`). Lee `GET /api/reparto/ganancias?dias=30` (Konpify: lo ganado en cada entrega, sin datos del cliente) y calcula en el móvil hoy, 7, 15 y 30 días por días de calendario de la tienda (`src/lib/reparto/ganancias.ts`). El pago por entrega se fija en Konpify › Configuración › Repartidores.

## Sin conexión

- Cada paso (aceptar, rechazar, llegar, cobrar, entregar, no entregado) pasa por la cola de `src/lib/reparto/cola.ts`: se guarda en IndexedDB (`reparto-cola`) con su `Idempotency-Key`, se intenta enviar y, sin señal, queda «Pendiente de enviar» y sale solo al volver (evento `online`, vuelta a la app, sondeo de 10 s y reintentos de 2 s a 60 s).
- Un pedido solo puede tener un paso sin confirmar. Iniciar ruta y reordenar piden señal.
- `src/lib/reparto/prever.ts` pinta el paso como hecho mientras espera; `copia.ts` guarda la última cuenta, lista y ruta para abrir sin conexión.
- Datos del cliente: se quitan del móvil al cerrar el pedido y, sin señal, a las 2 horas. En la pantalla de entrar se borran todas las copias.
- El service worker (`public/sw.js`) sirve la app sin conexión y recibe los avisos push. Solo se registra en producción.

## Variables de entorno

| Variable | Para qué |
| --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | App de Clerk `bananas-reparto` |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL`, `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | `/sign-in` y `/sign-up` |
| `KONPIFY_API_URL` | `https://konpify.vercel.app` |
| `KONPIFY_CLAVE_REPARTO` | Clave «App de reparto» de la tienda (secreta) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Claves de Web Push (avisos con la app cerrada) |
| `KONPIFY_WEBHOOK_SECRET` | Secreto de firma del webhook de Konpify que dispara los avisos |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`, `NEXT_PUBLIC_GOOGLE_MAP_ID` | Opcionales. Sin ellas se usa el mapa propio |

Desde el 2026-12-17, en producción (Vercel) la clave y el secreto del webhook son los de la tienda **banana's**; en local (`.env.local`) siguen los de `pruebas-reparto`. Los repartidores se dan de alta en Konpify › Configuración › Repartidores o con `scripts/reparto/alta-tienda.mts` del repo de Konpify. Entran con «Continuar con Google» y el mismo Gmail dado de alta: la cuenta se crea sola y se une al repartidor por el email.

## Pruebas

```bash
npm test            # Vitest
npx tsc --noEmit
npx eslint src
```

No lances `npm run build` con el servidor de desarrollo encendido: comparten `.next`.

No hay pruebas de extremo a extremo en el repo. El recorrido completo (dos repartidores, ruta de 3, sin conexión) se hizo en producción con Playwright entrando con un `sign_in_token` de Clerk de cada usuario de prueba. Pedidos de prueba: `node scripts/reparto/tienda-pruebas.mts --pedido [--pagado | --efectivo] [--repartidor 2]` y `--reasignar <número> --repartidor 2`, desde el repo de Konpify.

Guías para personas: `docs/GUIA-REPARTIDOR.md` y `docs/GUIA-PANEL.md`. Resumen de todo el proyecto: `docs/INFORME-FINAL.md`.

Usuarios de prueba (instancia de desarrollo de Clerk): `reparto1+clerk_test@example.com` y `reparto2+clerk_test@example.com`, dados de alta como repartidores en `pruebas-reparto`. El código de verificación de los emails `+clerk_test` es siempre 424242.

## Qué viene de RutaVoz y qué se quitó

Se conservan el motor de rutas, el mapa sin conexión, las direcciones del Catastro, los radares, la voz y la simulación de ruta. Se quitaron el lector de etiquetas (OCR), las rutas guardadas, la edición manual de paradas, el buscador de negocios y los modos bici y a pie. Los mapas se generan igual que en RutaVoz (`scripts/build-*.ts`).
