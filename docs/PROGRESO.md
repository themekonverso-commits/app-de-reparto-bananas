# banana's Reparto · Progreso

Última actualización: 2026-12-17 (fase 7 hecha salvo el mapa de Google, que queda como bloqueo 3).
Este archivo se muda a `~/Proyectos-locales/bananas-reparto/docs/` en la fase 4.

| Fase | Contenido | Estado | Commits | Pruebas | Falta |
|---|---|---|---|---|---|
| 0 | Reconocimiento | **hecha** | ninguno (solo documentos) | no aplica | nada |
| 1 | Konpify: base de datos de reparto | **hecha** (solo en local) | konpify `d832490` (sin push) | `pnpm test` 222/222 (14 nuevas), `tsc --noEmit` y `pnpm lint` limpios | aplicar en producción (fase 3) |
| 2 | Konpify: API, webhooks y MCP | **hecha** (solo en local) | konpify `a0834c7` (sin push) | `pnpm test` 229/229, `tsc` y lint limpios; recorrido por HTTP contra Konpify local: 41 comprobaciones | las herramientas MCP no se han llamado por HTTP (su SQL sí está probado); producción en la fase 3 |
| 3 | Konpify: panel y paso a producción | **hecha** (en producción) | konpify `7297037` y `e67389d`, en `main` y desplegados | `pnpm test` 229/229, `tsc`, lint y build limpios; panel visto a 1440 y 375 px; en producción: catálogo y portada de banana's 200, `GET /orders/{id}` de un pedido real OK, MCP con las 4 herramientas nuevas | la entrega de prueba aún no se ha leído por `GET /reparto/entregas` con un token real: falta la instancia de Clerk (fase 4) |
| 4 | App: base desde RutaVoz, marca y acceso | **hecha** (en producción) | bananas-reparto `dcda8aa`…`0919343`, sin remoto; konpify `adb722c` | `npm test` 110/110, `tsc`, lint limpios; build de Vercel OK; navegador a 390×844 y 1440×900 en local y en producción | repositorio en GitHub (bloqueo 1); service worker sin comprobar (el navegador de la app no deja registrarlo); instancia de Clerk de producción (bloqueo 4) |
| 5 | App: bandeja, avisos, aceptar y ficha | **hecha** (en producción) | bananas-reparto hasta el último de `main`; konpify `main` | `npm test` 121/121 (11 nuevas), `tsc`, lint limpios; build de Vercel OK; flujo real a 390×844 y 1440×900 contra `pruebas-reparto` | el aviso push en un móvil real (bloqueo 5); el sonido no se oye en pruebas automáticas |
| 6 | App: ruta con varios pedidos | **hecha** (en producción) | bananas-reparto y konpify, último de `main` | `npm test` 125/125 (4 nuevas), `tsc`, lint limpios; build de Vercel OK; ruta real de 6 y 7 paradas a 390×844 y 1440×900 | arrastrar con el dedo (probado solo con los botones); la web de seguimiento con pedidos de prueba; salir desde el GPS real |
| 7 | App: navegación y mico en moto | **hecha con el mapa propio** (en producción); mapa de Google bloqueado | bananas-reparto, último de `main` | `npm test` 127/127 (2 nuevas), `tsc`, lint limpios; build de Vercel OK; navegación simulada por Sevilla a 390×844 | mapa de Google (bloqueo 3); voz, vibración, pantalla encendida y aviso de radar real: solo en móvil |
| 8 | App: llegada, cobro y entrega | **hecha** (en producción) | bananas-reparto `046aa60`; konpify `cb59613` | `npm test` 129/129 (2 nuevas), `tsc`, lint limpios; build de Vercel OK; recorridos de efectivo, datáfono, ya pagado y no entregado contra `pruebas-reparto` a 390×844; bandeja a 1440×900 | aviso de llegada con GPS real y prueba en móvil (bloqueo 5); la web de seguimiento con pedidos de prueba |
| 9 | App: robustez | **hecha** (en producción) | bananas-reparto `6746c51` | `npm test` 151/151 (22 nuevas: cola, copia, deslizador, cliente), `tsc`, lint limpios; build de Vercel OK; red cortada en local (panel de la app) y en producción (Chromium con service worker) | en un móvil real (bloqueo 5); no hay e2e con Playwright en el repo: el recorrido se hizo a mano con el Playwright del sistema |
| 10 | Prueba completa, despliegue y entrega | **hecha** | bananas-reparto, último de `main`; konpify `19801e7` | recorrido final en producción con dos repartidores (ver «Fase 10»); revisión de seguridad; `npm test` 151/151 | lo que depende de Stiven (`BLOQUEOS.md`) |

## Fase 0 · qué se hizo

- Plan y prompt confirmados en `planes/2026-12-16-bananas-app-reparto.md` y `salidas/bananas/reparto/PROMPT-REPARTO-FASES.md`.
- `RECONOCIMIENTO.md` con rutas reales de Konpify, RutaVoz y la web, 15 diferencias con el plan y 12 riesgos.
- `DECISIONES.md` y `BLOQUEOS.md` creados.
- No se tocó ningún repositorio ni producción.

## Fase 1 · qué se hizo

- Migración `supabase/migrations/20261215120000_reparto.sql` (solo altas): tablas `couriers`, `delivery_routes`, `deliveries`, `delivery_idempotency` y `store_delivery_settings`, con RLS de solo lectura para el equipo.
- Panel (`public.*`): `reparto_asignar`, `reparto_desasignar`, `reparto_asignar_varios`, `guardar_repartidor`, `guardar_ajustes_reparto`.
- API (`privado.reparto_*`, reciben tienda + repartidor + entrega): `vincular`, `aceptar`, `recoger`, `rechazar`, `iniciar_ruta`, `llegar`, `cobrar`, `entregar`, `fallar`, `reordenar`.
- Errores propios: `RP409` transición no válida, `RP403` no es tu entrega, `RP422` falta el cobro.
- Trigger nuevo `orders_reparto_al_cancelar`: cancelar un pedido cancela su entrega viva.
- `tests/db/reparto.test.mts`: 14 pruebas (recorrido en efectivo y pagado, transiciones inválidas, otro repartidor, domicilio o recogida, reasignar, rechazar, no entregado, ruta de 3 pedidos, «Listo al recoger», vincular, aislamiento entre tiendas, webhooks y borrado).
- **No se ha hecho push**: un push a `main` despliega Konpify y la migración aún no está en producción.

## Fase 2 · qué se hizo

- Migración `20261215130000_reparto_api.sql`: tipo de clave `server_reparto` (alcance `reparto`) y lecturas `privado.reparto_entrega_json`, `reparto_entregas`, `reparto_entrega`, `reparto_ruta`, `reparto_yo` y `public.reparto_en_curso`.
- `src/lib/reparto/token.ts` (verificación RS256 del token de Clerk con `node:crypto`, sin dependencias nuevas) y `src/lib/reparto/api.ts` (identificación, idempotencia, errores).
- Rutas en `src/app/api/v1/reparto/`: `vincular`, `yo`, `entregas`, `entregas/[id]`, `entregas/[id]/[accion]`, `ruta`, `ruta/orden`, `ruta/iniciar`.
- Temas `deliveries/assigned|unassigned|updated` en `src/lib/webhooks/temas.ts`.
- MCP: `listar_repartidores`, `ver_entregas_en_curso`, `asignar_repartidor` y `desasignar_repartidor` (las dos últimas con confirmación).
- Panel: opción «App de reparto» al crear una clave (Configuración › Claves de API).
- `scripts/reparto/recorrido-local.mts`: recorrido completo por HTTP. Clave privada de prueba en `~/.config/konpify/reparto-prueba-local.pem`; su parte pública está en `.env.local` de Konpify (`KONPIFY_REPARTO_JWKS_PRUEBA`, solo se lee fuera de producción).
- `docs/API.md` (sección Reparto) y `docs/MCP.md`.

## Fase 3 · qué se hizo y qué falta

Hecho (solo en local, commit `7297037`):

- `src/lib/reparto/acciones.ts` y `estados.ts`; Configuración › Repartidores (`src/app/(panel)/configuracion/repartidores/`): alta, edición, activar o desactivar y ajustes de reparto.
- Tarjeta «Repartidor» en el pedido (`pedidos/[id]/reparto-pedido.tsx`), sucesos críticos en rojo en la cronología.
- Lista de pedidos: columna «Repartidor», filtro `?repartidor=<id>|sin` y «Asignar repartidor» para varios.
- `/api/panel/avisos` devuelve `incidencias` (rechazo y «No entregado») y el avisador las enseña con sonido y un aviso que no se cierra solo.
- Comprobado en el navegador: Repartidores, lista, pedido con rechazo, asignar desde la tarjeta (escritorio y móvil, sin desbordes ni errores de consola). La ruta de avisos devuelve las incidencias. **No comprobado a ojo:** el aviso emergente con sonido de una incidencia nueva.
- La cuenta local del usuario es dueña de la tienda `pruebas-reparto` local.

Producción (2026-12-17, hora de Madrid):

- Rama de respaldo `respaldo-2026-12-16-reparto` en Neon (proyecto `konpify-db`, se borra sola a los 7 días), creada con la sesión del usuario.
- `pnpm db:migrar`: aplicadas `20261215120000_reparto.sql` y `20261215130000_reparto_api.sql`. Base al día.
- Push a `main` → desplegado en Vercel en menos de un minuto.
- Comprobado después: `/api/storefront/v1/shop` y `/products` 200 con la clave de lectura de banana's; `https://www.bananasfresh.es/api/catalogo` y la portada 200; `GET /orders/{id}` de un pedido real devuelve su estado; la clave de servidor de la web recibe 403 en `/api/v1/reparto`; el MCP lista 24 herramientas y `listar_repartidores` / `ver_entregas_en_curso` responden (banana's: sin repartidores).
- Tienda **`pruebas-reparto`** en producción (`node scripts/reparto/tienda-pruebas.mts [--pedido]`): producto «Vaso de prueba (no preparar)», tarifa «Domicilio», repartidores `reparto1@pruebas-reparto.test` y `reparto2@…`, clave «App de reparto (pruebas)» en `~/.config/konpify/pruebas-reparto-app` (600) y el pedido de prueba #1001 asignado al repartidor 1 (marcado `test`). Su dueño es el mismo usuario que el de banana's, así que sale en el selector de tiendas del panel.
- Con esa clave: `/reparto/yo` sin token → 401 `sesion_requerida`; con token → 503 `reparto_sin_configurar` (faltan los datos de Clerk, fase 4); en la API de tienda → 403.
- La tienda banana's no tiene repartidores ni ajustes de reparto todavía: no cambia nada de su día a día.

## Notas para la fase 3

- El Konpify local tiene Clerk configurado: el panel entra con la cuenta del usuario, que **no tiene tienda en local**. La tienda `pruebas-reparto` local es del usuario sembrado `vista-previa`. Para verla en el navegador hay que añadir la cuenta local del usuario como miembro de esa tienda (tabla `store_members`, solo en PGlite).
- PGlite admite una sola conexión: un script que se conecte a `127.0.0.1:54329` tiene que esperar a que Next suelte la suya (20 s sin uso).
- Las acciones del panel que asignen o quiten repartidor tienen que llamar a `programarEntregaWebhooks()`.

## Fase 4 · qué se hizo

- **Repositorio:** `~/Proyectos-locales/bananas-reparto`, clon local de RutaVoz con su historial y **sin remoto** (falta `gh auth login`, bloqueo 1). RutaVoz no se tocó.
- **Quitado:** lector de etiquetas (OCR y `tesseract.js`), rutas guardadas, planificador y edición manual de paradas, buscador de direcciones y de negocios, enlace a Google Maps, selector de modo y los mapas de bici y a pie (−7 MB). Se conservan el motor de rutas, el mapa sin conexión, el índice del Catastro, los radares, la voz, la simulación y `NavigationView`.
- **Renombrado:** cachés y claves `rutavoz-*` → `reparto-*`; textos «RutaVoz» → «banana's Reparto».
- **Marca:** Fredoka y Baloo 2 (servidas por la app), verde `#023626` / `#0F6B4E`, amarillo `#FFC20E`, crema `#FFF6E0`. Iconos `public/icons/icon-{180,192,512}.png` con el mico oficial (también `maskable`), favicon, manifest («Reparto»), logo y mico en `public/marca/`. `noindex`.
- **Clerk:** app `bananas-reparto` (`app_3NZgHsaeaDhnT9r1zy2dEC95giE`, instancia de desarrollo `informed-stud-809.clerk.accounts.dev`), creada con la CLI. El token de sesión lleva `email` y `email_verified` (`session.claims`). La CLI no instaló skills `clerk-*` (comprobado).
- **Puente con Konpify:** `src/app/api/reparto/[...ruta]/route.ts` (lista cerrada de rutas, clave en el servidor, token de Clerk en `X-Courier-Token`) y `src/lib/reparto/cliente.ts`. `src/components/Inicio.tsx` llama a `vincular` al entrar: saludo con el nombre y la tienda, o «Tu cuenta no está dada de alta en banana's» con botón Salir.
- **Konpify (producción, tienda `pruebas-reparto`):** guardados el emisor, el JWKS y los orígenes (`https://bananas-reparto.vercel.app`, `http://localhost:3096`, `http://127.0.0.1:3096`). Los dos repartidores de prueba usan `reparto1+clerk_test@example.com` y `reparto2+…` (Clerk no acepta dominios `.test`), con usuario en Clerk.
- **Vercel:** proyecto `bananas-reparto` (equipo `themekonverso-commits-projects`), 6 variables en Production (`CLERK_SECRET_KEY` y `KONPIFY_CLAVE_REPARTO` como sensibles). Se publica con `npx vercel deploy --prod --yes --scope themekonverso-commits-projects`.
- **Comprobado:**
  - Con el repartidor de prueba, en local y en producción: entra, se vincula y `GET /api/reparto/entregas` devuelve la entrega #1001 de la tienda de pruebas en estado `asignada`, solo con código postal y ciudad. Esto cierra lo que quedaba de la fase 3.
  - Con una cuenta que no es repartidor (Stiven entró con su Google durante la prueba): sale la pantalla «no está dada de alta».
  - Sin sesión: `/api/reparto/yo` → 401 en JSON; ruta fuera de la lista → 404; `/` redirige a entrar.
  - Sin desborde a 390 px; sin errores de consola salvo el del service worker.
- **Sin comprobar:** el registro del service worker. El navegador integrado de la app de Claude lo rechaza («unknown error when fetching the script»); `sw.js` se sirve igual que en RutaVoz (mismas cabeceras). Se mira en el móvil real (bloqueo 5) y en la fase 9.

## Fase 5 · qué se hizo

- **Bandeja** (`src/components/reparto/Bandeja.tsx`): secciones Nuevos, En curso y Hechos hoy. Tarjetas grandes con número, hora, zona (o la calle si ya está aceptado), artículos, total y la etiqueta amarilla «Cobrar X €» («en efectivo» si el pedido es contra entrega). Consulta cada 10 s con la app a la vista, al volver a ella y al recuperar la conexión. Botón Actualizar. Aviso de sin conexión y de sesión caducada.
- **Aviso con la app abierta** (`src/lib/reparto/aviso.ts`): tres notas, vibración y notificación del sistema si hay permiso. La primera carga no suena.
- **Web Push** con la app cerrada: `web-push` y claves VAPID en Vercel. Las suscripciones se guardan en los metadatos privados del usuario de Clerk (no hay base de datos propia). `POST /api/push/suscribir` pregunta a Konpify quién es el repartidor. `POST /api/webhooks/konpify` comprueba la firma y avisa al repartidor de `deliveries/assigned` y `deliveries/unassigned`, sin datos del cliente. `public/sw.js` (v6) muestra el aviso y trae la app al frente al tocarlo.
- **Permiso de avisos** (`PermisoAvisos.tsx`): explica para qué son antes de pedirlo; en iPhone sin instalar dice cómo añadirla a la pantalla de inicio; si están bloqueados, lo dice.
- **`SlideToConfirm`**: arrastre con umbral del 85 %, vuelve si se suelta antes, un toque no hace nada, vibra al confirmar, flechas y Fin con teclado, y un botón de dos pulsaciones para lectores de pantalla.
- **Rechazar** (`RechazarSheet.tsx`): cinco motivos de un toque y campo libre.
- **Ficha** (`Ficha.tsx`): antes de aceptar, solo zona, artículos y cobro. Después: cliente, Llamar (`tel:+34…`), WhatsApp (`wa.me/34…` con el texto prellenado), «Si no tiene WhatsApp, usa Llamar», dirección con piso, nota, artículos, nombre en el vaso, «paga con» y cambio.
- **Konpify (tienda `pruebas-reparto`, producción):** webhook a `https://bananas-reparto.vercel.app/api/webhooks/konpify`, creado desde el panel; su secreto está en Vercel (`KONPIFY_WEBHOOK_SECRET`) y en `~/.config/konpify/pruebas-reparto-webhook` (600). El ajuste «Listo» quedó en «al aceptar» (yo lo había dejado por error en «al recoger»). `tienda-pruebas.mts --estado` enseña el estado de los pedidos.

Comprobado con pedidos de prueba reales (#1001 a #1004):

- Tocar el tirador o arrastrarlo hasta la mitad no acepta; hasta el final, sí. Tras aceptar aparecen la calle y la ficha completa, y **Konpify pasa el pedido a «Listo»** (`ready`).
- Rechazar con «Estoy lejos»: el pedido sale de la bandeja y en el panel de Konpify aparece el aviso «no puede llevar el pedido: Estoy lejos».
- Un pedido asignado con la bandeja abierta aparece solo en menos de 10 s y dispara el aviso (vibración comprobada).
- Asignado desde el panel de producción: Konpify entregó el webhook `deliveries/assigned` con respuesta 200 (firma válida).
- Sin firma → 401; suscribir sin sesión → 401.
- Sin desborde a 390 px ni a 1440 px.

Sin comprobar:

- **El aviso push llegando a un móvil.** No hay ninguna suscripción todavía (el navegador de la app no registra el service worker). Toda la cadena hasta el envío está probada; falta el móvil (bloqueo 5).
- **El sonido.** El código se ejecuta, pero nadie lo ha oído.
- **La página de seguimiento de la web con un pedido de `pruebas-reparto`:** la web de banana's solo enseña pedidos de la tienda banana's. Se comprobó el estado «Listo» en Konpify, que es de donde lo lee esa página.
- El webhook se creó también con los temas de productos y colecciones (venían marcados); la app los ignora.

## Fase 6 · qué se hizo

- **Situar direcciones** (`src/lib/reparto/situar.ts`): los pedidos no traen coordenadas, así que la calle y el número se buscan en el índice del Catastro que la app ya lleva (sin conexión). Se quita piso, puerta y bloque de la búsqueda, el código postal desempata entre municipios y el resultado se guarda en el teléfono. Si el portal no existe se usa el más cercano y se avisa; si no se encuentra la calle, la parada va al final con un aviso.
- **Estado de la ruta** (`src/lib/reparto/ruta.ts`): lee `GET /ruta`, convierte las entregas en paradas del motor de RutaVoz (`useRoute`, id de parada = id de entrega), calcula la matriz de tiempos con el motor de calles (línea recta si falla) y propone el orden con `optimizeStops`. Mientras el repartidor no cambie nada y no haya salido, se vuelve a proponer cada vez que entra un pedido. El orden se guarda con `PUT /ruta/orden`.
- **Pantalla «Mi ruta»** (`src/components/reparto/Ruta.tsx`, botón «Ver mi ruta» en la bandeja): mapa con las paradas numeradas y el recorrido por las calles, cabecera con paradas, distancia y tiempo total, lista con hora estimada de llegada (3 min por puerta), cobro y avisos. Reordenar arrastrando (dnd-kit, también con teclado) o con los botones subir y bajar. «Volver al orden óptimo» aparece cuando el orden es manual.
- **Punto de salida:** la posición actual (una lectura, 6 s de espera); sin GPS, el punto de salida de la tienda (Konpify › Configuración › Repartidores); sin ninguno, el centro de Sevilla. La pantalla dice cuál se usó.
- **Iniciar:** «Desliza para iniciar ruta» → `POST /ruta/iniciar` → se abre la navegación de RutaVoz hacia la primera parada. Con la ruta ya en marcha y un pedido nuevo aceptado, el deslizador dice «Desliza para añadir a la ruta»; sin pendientes, hay un botón «Seguir la ruta».
- `tienda-pruebas.mts --pedido` reparte ahora los pedidos entre seis direcciones reales de Sevilla.

Comprobado con la tienda de pruebas (salida: San Pablo, sin GPS):

- Seis pedidos aceptados (Luis Montoto 100, Kansas City 20 y cuatro en Feria 12): orden propuesto Luis Montoto → Kansas City → Feria, 5,2 km y 27 min, dibujado por las calles en el mapa.
- Bajar la primera parada: 6 km (peor, como debe ser), guardado en Konpify en ese orden y aparece «Volver al orden óptimo», que lo devuelve a 5,2 km y lo guarda.
- Deslizar para iniciar: la ruta pasa a `en_curso` y **los seis pedidos a «En camino»** (`on_the_way`) en Konpify; se abre la navegación en «Parada 1 de 6 · Calle Luis Montoto 100».
- Aceptar otro pedido con la ruta en marcha: entra como parada 7 y el deslizador pasa a «añadir a la ruta».

Sin comprobar o pendiente:

- **Arrastrar con el dedo:** solo probé los botones subir y bajar; el arrastre usa dnd-kit, igual que en RutaVoz.
- **Salir desde el GPS:** el navegador de pruebas no da ubicación.
- **La web de seguimiento** con pedidos de prueba (misma razón que en la fase 5). «En camino» comprobado en Konpify.
- **Los botones «Entregado» y «No entregado» de la navegación todavía no avisan a Konpify:** son los de RutaVoz. Se conectan en la fase 8.
- Feria 12 y Kansas City 20 no existen como portal en el Catastro: salen con el aviso de «portal más cercano».

## Fase 7 · qué se hizo

- **Mico en moto** (`docs/icono/`, enlazado en `salidas/bananas/reparto/icono/`): tres variantes con APIMart (`gpt-image-2.5-ext` sunburst, 1K, 0,0085 $ cada una; 0,0255 $ en total), con el mico oficial de referencia y fondo azul para recortar. Elegida la **1** (`mico-moto-1.png`): sombrero más grande y silueta más ancha, la que mejor se lee a 48 px. `recortar.py` quita el fondo y exporta `public/marca/mico-moto-96.webp` y `-192.webp`. Es el icono por defecto de la posición (`DEFAULT_NAV_ICON` en `src/lib/nav/navIcons.ts`), gira con el rumbo y lleva sombra; en «Capas del mapa» se puede cambiar por la flecha o los vehículos de RutaVoz.
- **Radares:** aviso por voz y vibración a **500 m** y otra vez a **200 m** (`radarWarning` en `src/lib/nav/speedData.ts`); antes era uno solo a 400 m. La tarjeta roja de radar sigue saliendo en pantalla.
- **Límite de la vía:** el velocímetro se pone en rojo y el móvil vibra al pasar el límite en **más de 5 km/h** (antes 2, sin vibración).
- **Modo «Coche o moto» fijo:** el selector se quitó en la fase 4.
- **Pantalla encendida:** el Wake Lock de RutaVoz sigue en la navegación.
- **Cobertura del mapa sin conexión:** comprobada con una dirección de cada municipio de reparto (Sevilla, Camas, San Juan de Aznalfarache, Tomares, Castilleja de la Cuesta y Montequinto): todas salen del índice del Catastro con su portal. Los datos de velocidad traen 103 radares, 43 de ellos en el área de reparto. No hizo falta regenerar nada.
- **Mapa de Google: no se ha puesto.** Ver el bloqueo 3. La navegación usa el mapa propio de RutaVoz (MapLibre), que también gira con el rumbo y funciona sin conexión.

Comprobado en el navegador (ruta simulada con el botón del matraz, desde San Pablo hacia Kansas City):

- El mico aparece sobre la ruta y gira con la marcha; maniobra grande arriba («300 m · Gira a la izquierda por Calle Éfeso», «En la rotonda, toma la 3.ª salida…»), velocímetro (40 km/h), tiempo, distancia y hora de llegada, y «Parada 1 de 7».

Sin comprobar (necesitan un móvil o un trayecto con radar):

- La voz, la vibración y la pantalla encendida: el navegador de pruebas no suena ni vibra.
- Un aviso de radar y un límite en pantalla durante la simulación: el tramo simulado no pasaba por ningún radar ni por una vía con límite en los datos. La lógica tiene tests (`speedData.test.ts`).
- El mapa de Google.

**Incidente (resuelto):** al abrir la consola de Google Maps con tu sesión, Google creó automáticamente una clave «Maps Platform API Key» en el proyecto **fidelia** (el que estaba activo). No se activó ninguna API. Borré esa clave en el momento (se puede restaurar 30 días en «Restablecer credenciales borradas») y comprobé que el cliente OAuth y la cuenta de servicio de Fidelía siguen intactos y que la lista de APIs activas no cambió.

## Fase 8 · qué se hizo

**Hecho el 2026-12-17.** En la calle, cada parada pasa por tres pasos que se guardan en Konpify: llegar, cobrar y entregar.

- `useEntregas` tiene `llegar`, `cobrar(id, "efectivo" | "datafono")`, `entregar` y `fallar(id, motivo)`, cada una con su clave de idempotencia.
- `src/components/reparto/PanelEntrega.tsx`: «He llegado» (resaltado cuando la navegación dice que has llegado) → tarjeta amarilla con el total, «paga con» y cambio, y los botones «Cobrado en efectivo» y «Cobrado con datáfono» → «Desliza para entregar». El deslizador no existe mientras el pedido esté sin cobrar, y Konpify lo rechaza igualmente (422 `cobro_pendiente`). Un pedido ya pagado salta el cobro.
- `Celebracion.tsx`: «¡Pedido entregado!» a pantalla completa 1,5 s, mico saltando y confeti verde y amarillo; sin animación con «reducir movimiento».
- `NavigationView` recibe `reparto` (botones de la parada, guardar «No entregado» y panel final). En reparto cada parada es un pedido (no se agrupan por calle), no hay «Deshacer» y las paradas que no son el destino solo se miran.
- `ResumenRuta.tsx` + `src/lib/reparto/resumen.ts`: «¡Ruta terminada!» con entregas, efectivo, datáfono y pedidos sin entregar (totales de hoy).
- La ficha del pedido muestra el mismo panel cuando está en camino o en la puerta, y «No entregado» abre la hoja de motivos (adaptados a domicilio: ausente, no contesta, dirección incorrecta, sin acceso al portal, rechaza el pedido, no tiene para pagar).
- Konpify: `tienda-pruebas.mts --pedido --pagado` y `--pedido --efectivo` (contra entrega, paga con 20, cambio 12,50).

**Comprobado en la tienda `pruebas-reparto` (producción de Konpify), desde la app en local:**

| Recorrido | Resultado en Konpify |
| --- | --- |
| #1009 contra entrega: llegar → cobrado en efectivo → entregar (desde la ficha) | entregada · pedido `delivered` · pago `paid` · cobro efectivo 7,50 € |
| #1008 ya pagado: llegar → entregar, sin paso de cobro | entregada · `delivered` · `paid` · sin cobro apuntado |
| #1005: llegar → cobrado con datáfono → entregar (desde la navegación, con celebración) | entregada · `delivered` · `paid` · cobro datáfono |
| #1001: «No entregado» con motivo «Ausente» | fallida · motivo guardado · pago sigue pendiente |
| Entregar sin cobrar (4 pedidos, por API) | 422 en los cuatro |
| Última parada → resumen | 8 entregas · 30,00 € efectivo · 22,50 € datáfono · 1 sin entregar |

Tests 129/129, `tsc` y `eslint` limpios. Sin desbordes a 390 y 1440 px. Publicado en https://bananas-reparto.vercel.app.

**Sin comprobar:** el aviso «parece que ya estás en la puerta» con GPS real (el panel no tiene ubicación), la página de seguimiento de la web (no enseña pedidos de la tienda de pruebas) y todo en un móvil de verdad.

**Estado de la tienda de pruebas:** pedidos #1001–#1009 cerrados (8 entregados, #1001 fallido). Para probar otra vez: `tienda-pruebas.mts --pedido [--pagado | --efectivo]`.

## Fase 9 · qué se hizo

**Hecho el 2026-12-17.**

1. **Cola sin conexión** (`src/lib/reparto/cola.ts`): aceptar, rechazar, llegar, cobrar, entregar y no entregado se guardan en IndexedDB (`reparto-cola`) con su `Idempotency-Key` antes de enviarse. Sin señal quedan «Pendiente de enviar», se ven ya hechas (`prever.ts`) y salen solas, en orden, al volver la señal, al volver a la app, en cada sondeo de 10 s y con reintentos de 2 s, 4 s, 8 s… hasta 60 s. Una petición colgada cuenta como sin conexión a los 15 s. **Un pedido solo puede tener un paso sin confirmar:** el siguiente queda bloqueado con el aviso. Si Konpify rechaza un paso al salir de la cola, se avisa en rojo («… no se pudo enviar: Este pedido ya no es tuyo.») y se recarga la lista.
2. **Abrir sin conexión:** el service worker (v7) sirve la app; la cuenta, la lista y la ruta salen de la última copia en el teléfono (`copia.ts`), con el aviso «Ves la última lista guardada». Iniciar ruta y cambiar el orden necesitan señal (dan «Sin conexión. Inténtalo cuando vuelva la señal.»). El mapa sin conexión es el de RutaVoz («Descargar mapa de Sevilla», 65 MB).
3. **Caducidad:** al entregar o marcar no entregado, el pedido pierde nombre, teléfono, dirección, nota y artículos en pantalla, en la copia, en la caché de direcciones y en el motor de rutas. La copia de más de 2 horas no devuelve datos de ningún cliente, y las direcciones situadas caducan a las 2 horas. En la pantalla de entrar se borran todas las copias.
4. **Errores** en español (`MENSAJES` y `mensajeDe` en `cliente.ts`): sin conexión, pedido que ya no es tuyo, pedido que ha cambiado, cobro pendiente, sesión caducada, banana's no responde.
5. **Accesibilidad:** todos los botones de bandeja, ficha, ruta, hojas y navegación miden 48 px o más (quedan por debajo solo los enlaces de atribución del mapa); contraste AA en todos los pares de texto medidos (el menor, 4,74:1); con la letra al 135 % no hay desbordes.
6. **Tests:** `cola.test.ts` (8), `copia.test.ts` (6), `deslizar.test.ts` (4, la lógica del deslizador se sacó a `deslizar.ts`), `cliente.test.ts` (4). El repo no tiene Playwright: no se añadió e2e.

**Comprobado («Hecho cuando»):**

| Prueba | Resultado |
| --- | --- |
| Local, red cortada: aceptar #1012 y entregar #1010 | Los dos en IndexedDB, Konpify sin cambios (`asignada` y `en_destino`) |
| Vuelve la red | Un solo POST por acción, misma clave, en orden; Konpify: #1012 `aceptada`, #1010 `entregada`; cola vacía; el sondeo siguiente no reenvía nada |
| Misma clave enviada dos veces (#1011 llegar) | 200 y 200, un solo cambio |
| Producción, Chromium con service worker, sin red | La app abre, enseña la última lista y la ruta guardadas |
| Producción, sin red: aceptar #1013, cerrar y abrir la app | Sigue «Pendiente de enviar»; al volver la red, `aceptada` en Konpify |
| Producción, sin red: cobrar #1011 en efectivo | «Pendiente de enviar: cobro», sin deslizador de entregar ni más botones; al volver, pagado en efectivo |

**Sin comprobar:** en un iPhone o Android real (instalada como app), con cobertura mala de verdad y con el mapa descargado.

**Estado de la tienda de pruebas:** #1011 en la puerta y cobrado, #1012 y #1013 aceptados; el resto cerrados.

## Fase 10 · qué se hizo

**Hecho el 2026-12-17.** Detalle en `INFORME-FINAL.md`.

- Recorrido completo en producción con `pruebas-reparto` y los dos repartidores de prueba (pedidos #1014–#1016): asignar, rechazar, reasignar, ruta de 3, reordenar, navegar en simulado, datáfono, efectivo, entregar y un «No entregado». Konpify coincide.
- Fallo encontrado y corregido: la celebración no se cerraba con la navegación en marcha (`Celebracion.tsx`, el temporizador se reiniciaba en cada repintado).
- Seguridad revisada: 403 entre repartidores, 401 sin sesión, sin clave o sin token, nada del cliente antes de aceptar, ninguna clave secreta en los archivos públicos ni en git.
- `tienda-pruebas.mts` admite `--repartidor 2` y `--reasignar <número>`.
- Documentos: `GUIA-REPARTIDOR.md`, `GUIA-PANEL.md`, `INFORME-FINAL.md`, `README.md`, `BLOQUEOS.md` (el primero ahora es encender la tienda real) y los `CLAUDE.md`.

## Después de la entrega: tienda real encendida (2026-12-17)

- Repartidores en la tienda banana's (`banana-s`): Stiven <jhoinerbedoya11@gmail.com>, Anderson <ajcastillo0898@gmail.com>, Daniel <apontecortesdaniel@gmail.com>, los tres en moto. Script `scripts/reparto/alta-tienda.mts` de Konpify (ensayo con `--ensayo`).
- Ajustes: «Listo» al aceptar; salida Calle Relampaguito 8 (portal según CartoCiudad, 37.398943, -5.960995); Clerk de desarrollo; origen `https://bananas-reparto.vercel.app`.
- Clave «App de reparto» de banana's en `~/.config/konpify/banana-s-reparto-app` y webhook `deliveries/assigned` + `deliveries/unassigned` hacia la app, con su secreto en `~/.config/konpify/banana-s-webhook` (los dos 600).
- Vercel (Production): `KONPIFY_CLAVE_REPARTO` y `KONPIFY_WEBHOOK_SECRET` cambiadas a las de banana's (aprobado por Stiven) y app publicada. `.env.local` sigue con `pruebas-reparto`: en local se prueba con la tienda de pruebas.
- Comprobado: el repartidor de prueba recibe «Tu cuenta no está dada de alta en banana's» (403 `no_eres_repartidor`), el webhook firmado con el secreto de banana's da 200, la pantalla de entrar ofrece «Continuar con Google» y la web de banana's sigue respondiendo.
- Al crear el webhook, Konpify dio una vez un error 500 por un corte de conexión con Neon (`ECONNRESET`); no se guardó nada y al repetir salió bien.

## Ganancias del repartidor (2026-12-17)

- **Konpify** (migración `20261217120000_reparto_ganancias.sql`, solo altas, aplicada en producción tras la rama de respaldo `respaldo-2026-12-17-ganancias` de Neon, que se borra sola en 7 días): `store_delivery_settings.courier_fee_cents` (pago por entrega de la tienda) y `deliveries.courier_fee_cents`, que un trigger rellena al pasar a «entregada» con el pago vigente. `public.guardar_pago_repartidor` (solo el dueño) y `privado.reparto_ganancias`; ruta `GET /api/v1/reparto/ganancias?dias=1..90`, sin datos del cliente (pedido, zona, hora e importe). Panel: Configuración › Repartidores › «Pago a los repartidores» y «X € ganados en 30 días» por repartidor. Prueba de base de datos nueva (230/230).
- **App**: menú de hamburguesa (`Menu.tsx`: Pedidos y Ganancias) y pantalla `Ganancias.tsx`: Hoy, 7, 15 y 30 días (días de calendario de la tienda), total, domicilios, media, gráfica de barras por horas (hoy) o por días, y lista de domicilios agrupada por día con lo ganado en cada uno. La bandeja sigue montada para que suene si entra un pedido. Cálculo en `src/lib/reparto/ganancias.ts` (6 pruebas; 157/157). Copia en el teléfono para verla sin conexión.
- **2,99 € por entrega** en banana's y en `pruebas-reparto`. Las entregas hechas antes del 17-12-2026 a la 01:30 no tienen pago guardado y cuentan 0 €.
- Comprobado en local contra producción (tienda de pruebas): dos entregas nuevas guardan 299 céntimos; la pantalla enseña 5,98 € hoy, 30 barras en 30 días y el detalle al tocar una barra; sin desbordes a 390 y 1440 px.

## Interfaz tipo Uber y tono de pedido (2026-12-17, publicado)

- **Inicio = mapa siempre** (`MapaInicio.tsx`): mapa gris a pantalla completa en Sevilla con el marcador de banana's en la salida, flecha azul con tu posición y «Centrar». Los pedidos van en el panel inferior «Tus pedidos» (`NavSheet` reutilizado); «Hechos hoy» sale plegado con flecha.
- **Isla de ganancias** (`IslaGanancias.tsx`, `useGananciasHoy.ts`): píldora arriba con lo ganado hoy; al tocarla crece hacia abajo y enseña los pedidos entregados hoy (se recoge sola a los 5 s). También en la navegación, bajo el banner.
- **Aviso de pedido nuevo** (`PedidoEntrante.tsx`, `viaje.ts`): sin la ganancia; enseña lo que hay que cobrar en efectivo o «Ya está pagado», recogida en banana's, zona de entrega (centro del código postal con los portales del Catastro; la calle sale al aceptar) y tiempos reales del motor de rutas desde tu posición. Al aceptar: si estás en ruta vuelves a la navegación; si no, se abre el panel.
- **Entregar optimista**: al deslizar, la ficha se cierra al momento y la entrega va por la cola; si falla, aviso arriba.
- Menú con «Cerrar sesión» al final; flecha azul por defecto en la navegación; mapas en gris.
- **Tono de pedido nuevo**: `public/sonidos/pedido-nuevo.mp3`, segundos 9 a 15 de la canción que pasó Stiven (6 s, normalizado). `aviso.ts` lo carga al primer toque y lo toca con Web Audio; si no ha cargado, suenan las tres notas de antes. `/sonidos` es público en `proxy.ts`. Con la app cerrada suena el tono de notificaciones del móvil (una web no puede cambiarlo).
- Comprobado: 160/160 pruebas, tsc y eslint limpios; en producción el MP3 da 200 sin sesión y la app sigue llevando a entrar.

## App de Android y avisos con la app cerrada (2026-12-17, publicado)

- **Repositorio:** `themekonverso-commits/app-de-reparto-bananas` (privado). La APK se compila en GitHub Actions (`.github/workflows/apk-android.yml`) al subir una etiqueta `v*` y queda en Releases (v1.0.2 la última). En el Mac no hay espacio para las herramientas de Android.
- **Capacitor 9** (`capacitor.config.ts`, carpeta `android/`): cáscara nativa `com.bananasfresh.reparto` que abre la web publicada; `allowNavigation` al dominio de Clerk (sin eso Android abría Chrome) y `appendUserAgent: BananasRepartoApp` para que la web sepa que está en la app (`src/lib/app-nativa.ts`). Dentro de la app se esconde «Continuar con Google» (Google bloquea las vistas web de las apps) y se entra con email y código (`FormularioAcceso.tsx`).
- **Firma:** llave PKCS12 en `~/.config/bananas-reparto/firma-android.p12` (+ `.pass`, 600) y en los secretos `ANDROID_KEYSTORE_BASE64`/`ANDROID_KEYSTORE_PASSWORD` del repositorio. Si se pierde, hay que desinstalar e instalar de nuevo.
- **Icono:** el mico en moto (vista desde arriba, `docs/icono/mico-moto-1.png`) sobre `#023626`. Pendiente: uno de frente cuando APIMart vuelva a dar servicio (`docs/icono/prompt-app.txt`).
- **Tono:** `public/sonidos/pedido-nuevo-v2.mp3` (segundos 9 a 24 de la canción). Dentro de la app suena en bucle mientras el aviso de pedido nuevo está en pantalla y para al aceptar, rechazar o «luego» (tope 3 min por pedido; `empezarTimbre`/`pararTimbre` en `aviso.ts`).
- **Avisos con la app cerrada (Firebase):** proyecto `bananas-reparto` (cuenta Konverso, plan Spark, sin Analytics ni Gemini); `android/app/google-services.json`. `PushServicio.java` recibe mensajes solo de datos y construye la notificación: la de pedido nuevo usa el canal `pedidos-nuevos-v1` con el tono (`res/raw/pedido_nuevo.mp3`) y `FLAG_INSISTENT`, así que suena hasta abrirla (tope 3 min); con la app en pantalla no se duplica. `AvisosPlugin.java` ↔ `src/lib/push/nativo.ts` (permiso, token, limpiar). El token se guarda en Clerk (`privateMetadata.reparto.fcm`) por `POST /api/push/fcm`, y el webhook de Konpify manda por FCM HTTP v1 (`src/lib/push/fcm.ts`, sin librerías). Clave de la cuenta de servicio: `FIREBASE_SERVICIO_B64` (Vercel Production, Secret) y `~/.config/bananas-reparto/firebase-servicio.json` (600).
- **Comprobado:** compilación y firma de la APK, contenido (servicio, puente, canal y tono), clave de Firebase con un envío de solo validación, producción (tono 200, `/api/push/fcm` 401 sin sesión, webhook 401 sin firma, Google oculto solo dentro de la app). **Sin probar en un Android real.**

## Conectarse, navegación más limpia y mapas con la marca (2026-12-17, publicado)

- **Conectarme / Desconectarme:** botón central del panel de abajo (`Bandeja.tsx`), con un sonido corto y una vibración (`sonarConexion` en `aviso.ts`). Konpify guarda `couriers.online` (migración `20261218120000_reparto_conexion.sql`, `POST /api/v1/reparto/conexion`, `online` en `/yo`) y solo deja asignar pedidos a los conectados: panel, asignación masiva, MCP y `reparto_asignar`. Desconectarse no quita los pedidos en curso. Respaldo previo en Neon: rama `respaldo-2026-12-17-conexion` (se borra sola a los 7 días).
- **Navegación:** indicación más pequeña, panel en menos líneas, sin la isla de ganancias; sin «He llegado» ni «No entregado» (Konpify deja cobrar y entregar desde «En camino»): cobro en una línea y «Desliza para entregar»; «No se pudo entregar» va en «···». Bajo la calle sale solo `address2` (portal, piso, puerta). El mico en moto es el marcador por defecto (`mapPrefs` v3 migra a todos) y se quitaron los colores del marcador.
- **La ruta se quita del mapa al entregar** (`paradasCerradas` en `ruta.ts`, suscrito a `useEntregas`).
- **Mapas de la ruta:** línea `#023626`, puntos amarillos, casa en la salida y banana en el destino (`public/marca/inicio-casa.svg`, `destino-banana.svg`, `mapRoute.ts`).
- **Isla de ganancias:** ojo para ocultar el importe (se guarda en cada móvil).

## Estado

**Todas las fases están hechas y el informe final está escrito.** Lo que queda depende de Stiven: `BLOQUEOS.md`.
