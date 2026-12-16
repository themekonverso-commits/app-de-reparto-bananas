# banana's Reparto · Reconocimiento (fase 0)

Fecha: 2026-12-16. Solo lectura: no se tocó código, base de datos ni producción.
Repos mirados: `~/Proyectos-locales/konpify` (`main`, `fac8406`, limpio), `~/Proyectos-locales/rutavoz` (`main`, `5d880a2`, limpio) y `~/Proyectos-locales/bananas-web` (`acd3d9e`).
Las líneas son aproximadas. Las firmas marcadas con ✔ se comprobaron a mano con `grep`; el resto viene de la lectura de dos subagentes.

---

## 1. Konpify

### 1.1 Pasos de entrega (Recibido → Entregado)

- **Dónde viven** ✔: `orders.delivery_status text check in ('preparing','ready','on_the_way','delivered')`; **`null` = Recibido**. Horas en `preparing_at`, `ready_at`, `on_the_way_at`, `delivered_at`. Migración `supabase/migrations/20261213120000_estado_entrega.sql` (l. 8-13).
- **Función** ✔: `public.cambiar_estado_entrega(p_pedido uuid, p_estado text) returns void` (l. 35), `security definer`, solo `authenticated`. Empieza con `privado.pedido_del_miembro(p_pedido)`, que exige `auth.uid()` miembro de la tienda. Avanza o retrocede, rechaza cancelados y escribe `privado.evento(…, 'order.delivery_status', …)`.
- **Fulfillment**: con `ready`, `on_the_way` o `delivered` y el pedido sin preparar, llama a `public.preparar_pedido(p_pedido, null, null, null)` → crea `fulfillments` y dispara `orders/fulfilled`. «Entregado» no crea nada propio ni toca existencias.
- **Trigger** `orders_entrega_al_preparar`: al preparar un pedido pone `ready` si estaba en `null` o `preparing`.
- **Server action**: `cambiarEstadoEntrega(id, estado)` en `src/lib/pedidos/acciones.ts` (l. 271). UI: `EntregaPedido` en `src/app/(panel)/pedidos/[id]/acciones-pedido.tsx` (l. 217).
- **API**: `GET /api/storefront/v1/orders/{id}` (`orders:read`) → `pedidoParaSeguimiento()` en `src/lib/pedidos/seguimiento.ts`. Campos `order.delivery_status` y `order.delivery_times`. Es lo que lee la web de banana's cada 5 s.

### 1.2 Marcar pagado

- `public.marcar_pedido_pagado(p_pedido uuid)` (`20261129170000_pedidos.sql` l. 474) → `privado.registrar_cobro(p_pedido, 'manual', null, 'staff')`.
- `privado.registrar_cobro(p_pedido uuid, p_pasarela text, p_payment_intent text, p_autor text)` (l. 416): exige `financial_status = 'pending'`, inserta en `order_transactions`, pone `paid` y registra `payment.captured`.
- **No admite método** ✔: `order_transactions.gateway check in ('manual','stripe')` (l. 106). `orders.payment_method` solo admite `cash_on_delivery`.
- **«Paga con» y cambio no son columnas**: llegan de la web como `custom_attributes` (`paga_con`, `cambio`, ya en texto «20,00 €») y como línea de `note`.
- MCP `marcar_pedido_pagado`: `src/lib/mcp/herramientas.ts` l. 686, delicada, sin método.

### 1.3 Domicilio o recogida

- **No hay campo en la base de datos** ✔. Solo en TS: `src/app/(panel)/pedidos/[id]/page.tsx` l. 121, `const recogida = !dir || /recog/i.test(envio?.title ?? "")`. `envio.title` = `order_shipping_lines.title`.
- La web marca además `custom_attributes.entrega` = «A domicilio» | «Recoge en la cocina».

### 1.4 Claves de API

- Tabla `public.api_keys` (`20261129120000_plataforma.sql` l. 74). `kind in ('read','server','mcp','public')`, prefijos `kp_read_`, `kp_srv_`, `kp_mcp_`, `kp_pub_`.
- **Alcances** ✔ (en `public.crear_clave_api`, última versión en `20261211120000_clave_visitas.sql` l. 13-36): read → `catalog:read`, `events:write`; server → `checkouts:write`, `orders:read`, `orders:write`, `customers:write`; public → `events:write`; mcp_read / mcp_write → `mcp:read` (+ `mcp:write`).
- **Validación**: `autenticar(req, alcance)` en `src/lib/api/http.ts` l. 50 → `public.verificar_clave_api(p_hash)` + `scopes.includes(alcance)` + `comprobarOrigen`.
- **Crear**: action `crearClave` (`src/lib/tiendas-acciones.ts` l. 147), UI en `src/app/(panel)/configuracion/claves/claves-cliente.tsx`. Máximo 20 activas por tienda.
- Las claves que ya existen **no ganan alcances** al cambiar la función.
- `src/proxy.ts` excluye `api/` salvo `/api/panel/*`: una ruta nueva de API no pasa por el Clerk del panel.

### 1.5 Webhooks de salida

- Tablas `webhook_endpoints` y `webhook_deliveries` (`20261129150000_api_publica.sql` l. 110-139).
- **Firma**: `X-Konpify-Signature: t=<marca>,v1=<hex>`, `v1 = HMAC-SHA256(secreto, "<marca>.<cuerpo>")`; también `X-Konpify-Topic` y `X-Konpify-Timestamp` (`src/lib/webhooks/entregar.ts` l. 66-75).
- **Cola**: `entregarPendientes()`, esperas 60 s / 5 min / 30 min / 2 h / 12 h. Sale al momento **solo si el código llama a `programarEntregaWebhooks()`**; si no, espera al cron diario de las 03:00.
- **Temas** ✔: `TEMAS_WEBHOOK` en `src/lib/webhooks/temas.ts` (16 temas; ninguno de entrega). Uno nuevo = añadirlo al array.
- **Emitir**: `privado.encolar_webhook(p_tienda uuid, p_tema text, p_carga jsonb)`. Deduplica por endpoint + tema + `payload->>'id'` mientras esté pendiente sin intentos.

### 1.6 MCP

- Servidor en `src/app/api/mcp/route.ts` → `registrarHerramientas(servidor, ctx)` en `src/lib/mcp/herramientas.ts`.
- Herramienta: `s.registerTool(nombre, { title, description, inputSchema, annotations: LECTURA|ESCRITURA|DELICADA }, seguro(async (a) => comoClave(ctx, async (tx) => …)))`. Lectura antes de la l. 403; escritura después.
- Delicadas: `pideConfirmacion(herramienta, args, resumen)` (l. 60), código HMAC sin estado que caduca a los 10 min.
- Auditoría: `registrar(tx, ctx, accion, recurso, id, detalle)`. Pruebas en `tests/db/mcp.test.mts`.

### 1.7 Cronología y avisos

- Tabla `public.events` (`pedidos.sql` l. 160) ✔: `subject_type in ('order','customer','product','collection')`, `author_type in ('staff','system','customer','stripe','api')`, `critical boolean`.
- Insertar: `privado.evento(p_tienda, p_tipo, p_sujeto, p_clase, p_mensaje, p_datos, p_autor, p_critico)`.
- **`critical` existe, pero el panel no lo pinta** ni hace sonar nada.
- **Avisos con sonido**: `src/components/panel/avisador-pedidos.tsx` sondea `GET /api/panel/avisos` cada 10 s. **Solo avisa de pedidos nuevos.**

### 1.8 Idempotencia

- No hay mecanismo genérico. Es por recurso: `orders.idempotency_key` y `checkouts.idempotency_key`, únicos por tienda. La cabecera se valida igual en las dos rutas (máx. 255, `^[\x21-\x7e]+$`).

### 1.9 Producción, migraciones, despliegue y pruebas

- Base: Neon `konpify-db` (Fráncfort), integración de Vercel.
- **Migrar**: `pnpm db:migrar` (`--ensayo` solo lista). Script `scripts/db/migrar-remoto.mts`, lee `.env.produccion.local` y registra en `_konpify.migraciones`.
- **Desplegar**: push a `main` de `themekonverso-commits/konpify` (Vercel). Orden: migrar primero, push después.
- **Migraciones** ✔: `supabase/migrations/AAAAMMDDHHMMSS_nombre.sql`; la última es `20261214120000_cupones_stripe.sql`.
- **Pruebas**: `pnpm test` (`node --test "tests/**/*.test.mts"`), con PGlite en memoria. Modelo: `tests/db/estado-entrega.test.mts`. También `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm build:comprobar`.
- Local: `pnpm dev --port 3080` con `KONPIFY_VISTA_PREVIA=1`.

### 1.10 RLS y estilo

- Toda tabla lleva `store_id`. Helpers `privado.es_miembro(store)` y `privado.es_dueno(store)`.
- Patrón: `revoke all` → `grant select` por columna → RLS → política `<tabla>_miembros_leen` → escrituras solo con funciones `security definer set search_path = ''`. FK compuestas `(order_id, store_id)` con `on delete cascade`.
- Errores: `P0001` (regla), `P0002` (no encontrado), `42501` (sin permiso).
- Contextos TS: `comoUsuario` (panel), `comoClave` (MCP), `comoApi` (anon), `comoServicio` (rutas con clave de servidor, llaman a `privado.*`).
- **Ajustes por tienda**: columnas de `stores` o tablas 1:1 (`store_order_sounds`, `payment_providers`). No hay jsonb de ajustes.

### 1.11 Panel

- Detalle: `src/app/(panel)/pedidos/[id]/page.tsx` + `acciones-pedido.tsx`. Tarjetas `<Tarjeta titulo>`; la columna derecha (l. ~278) tiene Entrega, Notas, Cliente y Etiquetas.
- Lista: `src/app/(panel)/pedidos/page.tsx` + `tabla-pedidos.tsx`. Filtros `FILTROS_PEDIDOS`, masivas con `accionMasivaPedidos`.
- Configuración: array `SECCIONES` en `src/app/(panel)/configuracion/page.tsx` + carpeta por sección.
- El panel usa **Clerk** (instancia propia de Konpify); `usuarioActual()` en `src/lib/auth/sesion.ts`.

### 1.12 Rutas de API

- Carpeta real ✔: `src/app/api/storefront/v1/…`. **No existe `/api/v1`.**
- Helpers en `src/lib/api/http.ts`: `ErrorApi`, `autenticar`, `manejadorEscritura(alcance, fn, maxBytes)`, `preflight`. Errores `{ error: { codigo, mensaje } }`.
- `manejadorEscritura` solo cubre POST y no recibe `params`: las rutas con `[id]` y los PUT se escriben a mano.

---

## 2. RutaVoz

- **Versiones**: next 16.5.0, react 19.3.1, @clerk/nextjs ^7.12, zustand ^5.1, maplibre-gl ^6.21, vitest ^5.1. Sin Playwright. 21 archivos de test.
- **Orden de paradas**: `optimizeStops(stops, cached, endMode)` (`src/lib/route.ts:16`) → `optimizeOrder()` (`src/lib/optimize.ts:50`): Held-Karp exacto hasta 12 paradas, después vecino más cercano + 2-opt. La matriz sale del worker (`routeMatrix`, `src/lib/graph/client.ts:48`). Horas con `computeEtas()` (`src/lib/eta.ts:11`).
- **Navegación**: `NavSession` (`src/lib/nav/session.ts:39`), `NavTracker` (`engine.ts:68`), pasos en `steps.ts:82`, voz con Web Speech `es-ES` (`voice.ts`). Recalcula cada 5 s si te sales. `NavigationView.tsx` (1.202 líneas) elige `GoogleNavMap` u `OfflineNavMap`.
- **Radares y límites**: `public/maps/sevilla-speed.json.gz` (103 radares, 8.311 vías), `src/lib/nav/speedData.ts`. Velocímetro rojo a límite + 2; aviso de radar visible desde 800 m y por voz **una vez a 400 m**.
- **Cobertura**: bbox `-6.6,36.8,-4.6,38.25` (toda la provincia). **Camas, San Juan, Tomares, Castilleja y Montequinto están dentro** del mapa, del Catastro (miles de portales cada uno) y de los radares. No hay que regenerar nada.
- **Clerk**: `src/proxy.ts` con `clerkMiddleware`; `ClerkProvider` en el layout; rutas `/sign-in` y `/sign-up`. Hoy no hay rutas `/api` ni uso de `auth()` en servidor.
- **Google Maps**: solo en `src/lib/googleMaps.ts:12-14`. Sin clave, sin conexión o con clave rechazada pasa solo al mapa propio.
- **Ya existe**: simulación de trayecto (`src/lib/nav/simulate.ts`, botón en `NavigationView.tsx:397`), Wake Lock (`:262`), manifest, `public/sw.js` y caché de mapas (`offlineAsset.ts`, `offlineMap.ts`).
- **`FailReasonSheet`**: props `{ title, onConfirm(reason), onCancel }`, motivos fijos + nota + dictado.
- **Sobra para reparto**: buscador de direcciones y lugares, OCR de etiquetas (tesseract), rutas guardadas por día, edición manual de paradas, modos bici y a pie.
- **Acoplamientos**: `NavigationView` lee el store `useRoute` directamente; el modelo `Stop` no tiene teléfono, cobro ni número de pedido; hace falta un punto de salida.
- **Al copiar**: no arrastrar `.env*`, `.clerk`, `.vercel`, `.next` ni `node_modules`; cambiar los nombres `rutavoz-*` de caché y localStorage.

---

## 3. Web de banana's

- Crea pedidos con `POST /orders` (efectivo, `cash_on_delivery`) o `POST /checkouts` (tarjeta) desde `api/pedido.js` (l. 176-227).
- Dirección a domicilio: `shipping_address { name, address1: "<calle> <número>", address2: "Bloque X, Piso Y, Puerta Z", zip, city, province, phone }`. **No guarda latitud ni longitud.**
- `custom_attributes`: `entrega`, `pago`, `nombre_bowl_<N>`, `notas_cliente`, `paga_con`, `cambio`.
- `note`: una línea por vaso con lo que lleva, el nombre en el vaso y la línea de pago en efectivo.
- Seguimiento (`api/seguimiento.js` + `pedido.html`): lee `delivery_status`, `delivery_times`, `financial_status`, `payment_method`. Mapa de estados: `null` recibido, `preparing`, `ready`, `on_the_way`, `delivered`.
- `ZONAS` (`index.html:2785`): 41001–41020 y 41092 Sevilla, 41900 Camas, 41920 San Juan de Aznalfarache, 41940 Tomares, 41950 Castilleja de la Cuesta, 41089 Montequinto.
- Marca: Fredoka (cuerpo) y Baloo 2 (titulares); `--fondo #023626`, `--verde #026746`, `--amarillo #FFC20E`, `--crema #FFF6E0`, `--tinta #0B2E22`.

---

## 4. Diferencias con el plan y decisión tomada

| # | El plan dice | El código dice | Decisión |
|---|---|---|---|
| 1 | API en `/api/v1/reparto` | Solo existe `/api/storefront/v1` | Carpeta nueva `src/app/api/v1/reparto`, con los helpers de `src/lib/api/http.ts` |
| 2 | Pruebas SQL con `BEGIN … ROLLBACK` | Pruebas TS con PGlite | `tests/db/reparto.test.mts`, al estilo de `estado-entrega.test.mts` |
| 3 | Ajustes por tienda (jsonb) | Columnas o tablas 1:1 | Tabla nueva `store_delivery_settings` |
| 4 | Cobro con método (efectivo, datáfono) | `registrar_cobro` no admite método | El método se guarda en `deliveries.collected_method` y en el suceso; el cobro usa la pasarela `manual` que ya existe. Ningún check se altera |
| 5 | Las funciones de reparto llaman a las que ya cambian el paso | `cambiar_estado_entrega` exige sesión del panel | Función nueva `privado.fijar_estado_entrega` sin esa comprobación; la pública no se toca |
| 6 | Solo pedidos de domicilio | La base de datos no lo sabe | Función SQL nueva `privado.pedido_es_domicilio` (misma regla que el panel) |
| 7 | Alcance `reparto` en la clave de servidor | Las claves viejas no ganan alcances | Tipo de alta `server_reparto` (clave `kp_srv_` solo con `reparto`), como ya se hace con `mcp_read` / `mcp_write` |
| 8 | Suceso `critical` visible y con sonido | El panel no pinta `critical` y solo avisa de pedidos nuevos | Fase 3: pintarlo en la cronología y ampliar `/api/panel/avisos` |
| 9 | Idempotencia reutilizada | No hay mecanismo genérico | Tabla nueva `delivery_idempotency` |
| 10 | La app navega al cliente | El pedido no trae coordenadas | La app sitúa la dirección con el índice del Catastro de RutaVoz (por eso el buscador de direcciones no se quita del todo) |
| 11 | Radar a 500 m y 200 m | RutaVoz avisa una vez a 400 m | Se cambia en la copia (fase 7) |
| 12 | Simulación y Wake Lock por hacer | Ya existen | Se reutilizan |
| 13 | Regenerar mapas si falta un municipio | Cubren toda la zona | No se regenera nada |
| 14 | Repo nuevo con `gh` | `gh` no tiene sesión en esta Mac | Bloqueo (ver `BLOQUEOS.md`); el push por el llavero sí funciona |
| 15 | Tipografía de la web | Fredoka y Baloo 2 de Google Fonts | Alojadas en la app con `next/font` (sin llamadas a Google en el móvil) |

---

## 5. Riesgos

1. **Dos fuentes de verdad.** El estado de `deliveries` y `orders.delivery_status` tienen que cambiar en la misma función; la web lee el segundo.
2. **«En camino» y «Entregado» preparan el pedido**, y `cancelar_pedido` rechaza los ya preparados: un pedido en reparto no se cancela, solo se reembolsa.
3. **`eliminar_pedidos` borra pedidos**: las tablas nuevas cuelgan con `on delete cascade` o el borrado fallará.
4. **Trigger `orders_webhook`** emite un solo tema por UPDATE: no pagar y preparar en la misma sentencia.
5. **Webhooks**: sin `programarEntregaWebhooks()` tras cada escritura, el aviso al repartidor llegaría a las 03:00. La deduplicación puede juntar dos `deliveries/updated` seguidos; la app siempre vuelve a leer la entrega, así que no pierde nada.
6. **Nombres**: la tabla `deliveries` convive con `webhook_deliveries` (la cola de webhooks). Son cosas distintas.
7. **Límite de peticiones** en memoria (600/min por clave): la consulta cada 10 s de varios repartidores pasa por una sola clave de servidor. Con 5 repartidores son 30/min; hay margen.
8. **PGlite** usa una sola conexión: no anidar transacciones en las pruebas.
9. **Producción**: no se ha ejecutado `pnpm db:migrar --ensayo`; no se sabe si hay migraciones pendientes ajenas. Se mira antes de migrar (fase 3).
10. **Respaldo en Neon**: `neonctl` no está instalado. En la fase 3 se crea la rama desde la consola de Neon o con su API; si no hay acceso, es bloqueo y no se migra.
11. **El `CLAUDE.md` de Konpify** pide confirmar cada bloque y dice «académico, no comercial». El encargo de esta app pide trabajar sin preguntar; se sigue el encargo y se corrige esa nota en la fase 10.
12. **Disco**: 6,5 GB libres. La copia de RutaVoz con `node_modules` ocupa cerca de 1 GB.
