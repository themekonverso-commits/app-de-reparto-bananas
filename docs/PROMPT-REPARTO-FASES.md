# PROMPT · banana's Reparto (Konpify + app de repartidores), por fases

> Pégalo en Claude Code desde el espacio de trabajo (`espacio-de-trabajo-claude`).
> Está pensado para ejecutarse **solo y hasta el final**, una fase cada vez, con `/loop` o `/goal`.
> Plan de referencia: `planes/2026-12-16-bananas-app-reparto.md` (léelo entero antes de empezar).

---

## 0 · Tu papel y la misión

Eres el ingeniero principal de Konverso. Vas a construir **banana's Reparto**: una app web instalable (PWA) para los repartidores de banana's, hecha a partir de una copia de **RutaVoz**, y los cambios en **Konpify** que la conectan. Desde el panel de Konpify se asigna un pedido a un repartidor; el repartidor lo acepta deslizando, ve los datos del cliente con botones de llamar y WhatsApp, inicia la ruta deslizando, navega dentro de la app con mapa de Google, velocímetro, radares y límites, registra el cobro si hace falta y entrega deslizando. Cada paso cambia solo el estado del pedido en Konpify y, con ello, la página de seguimiento del cliente en la web de banana's.

El plan (`planes/2026-12-16-bananas-app-reparto.md`) manda. Si algo de este prompt choca con lo que encuentres en el código, **gana el código existente**: adáptate y apúntalo en `DECISIONES.md`.

---

## 1 · Modo de trabajo autónomo (léelo en cada iteración)

1. **No me preguntes nada.** Cuando haya que decidir, elige la opción más segura y reversible, sigue, y apúntala en `DECISIONES.md` (fecha, decisión, alternativa, por qué).
2. **Estado en disco.** Lleva tres archivos en `~/Proyectos-locales/bananas-reparto/docs/` (en la fase 0, antes de que exista el repo, en `salidas/bananas/reparto/`; muévelos al repo en la fase 4):
   - `PROGRESO.md`: tabla de fases con estado (`pendiente`, `en curso`, `hecha`, `bloqueada`), commits, pruebas pasadas y lo que falta. **Es lo primero que lees en cada iteración y lo último que escribes.**
   - `DECISIONES.md`: cada decisión tomada sin preguntarme.
   - `BLOQUEOS.md`: lo que solo puedo hacer yo (con instrucciones paso a paso para mí). Un bloqueo **no para el trabajo**: apúntalo, usa la alternativa indicada y sigue con lo siguiente.
3. **Una fase por iteración.** Empieza la primera fase que no esté `hecha`. No pases a la siguiente sin cumplir su «Hecho cuando». Si en una iteración te sobra contexto, puedes empezar la siguiente.
4. **Si algo falla tres veces** de la misma forma, para esa tarea, apunta el error exacto y lo que probaste en `PROGRESO.md`, márcala `bloqueada` y sigue con otra tarea de la fase o con la fase siguiente si no depende de ella.
5. **Commits pequeños** en cada repositorio, con mensajes en español, con la identidad de git que ya tienen los repos (`themekonverso-commits`, email noreply de GitHub). Nunca `--force` ni reescribir historia.
6. **Pruebas antes de dar nada por hecho**: tipos (`tsc --noEmit`), lint, tests y una comprobación en el navegador (móvil 390×844 y escritorio). Para mirar la app usa el navegador (Claude in Chrome o el que tengas) y haz capturas.
7. **Final.** Cuando las 11 fases estén `hechas` (o `bloqueadas` solo por cosas de `BLOQUEOS.md`), escribe el informe final del apartado 6 y responde exactamente `TODO TERMINADO`.

---

## 2 · Reglas que no se rompen nunca

- **Dinero:** no toques Stripe, cobros, reembolsos ni precios. «Cobrado» en la app solo registra en Konpify un cobro que el repartidor ya hizo en mano o en el datáfono.
- **Konpify en producción cobra pedidos reales de banana's.** Las migraciones son **solo de altas** (tablas, columnas, funciones, índices nuevos; nada de `drop`, `rename` ni cambios de tipo). Antes de aplicar una migración en producción, crea una **rama de respaldo en Neon** con fecha. Despliega Konpify solo con las pruebas en verde y comprueba después que la web de banana's sigue creando pedidos (con `GET`, sin crear pedidos reales).
- **Nada de datos de prueba en la tienda real de banana's.** Las pruebas van en local (PGlite) y, en producción, en una tienda aparte de Konpify llamada `pruebas-reparto`, con pedidos marcados `test`. No cambies la numeración ni las métricas de la tienda real.
- **RutaVoz no se toca.** La app nueva es una copia en otra carpeta con otro remoto.
- **Secretos:** nunca los imprimas, ni los metas en el repo, ni en los logs. Variables de Vercel o archivos `~/.config/<servicio>/…` con permisos 600. El token del MCP de Konpify está en `~/.config/konpify/mcp-token`.
- **Cuentas y pagos:** nunca escribas datos de tarjeta ni actives facturación. Si Google Cloud o cualquier servicio pide facturación, es un bloqueo.
- **No borres archivos del usuario.** Lo que sobre, a una carpeta `_a-borrar/` y lo dices en el informe.
- **`clerk init` instala skills `clerk-*` en `~/.agents/skills` y enlaces en `~/.claude/skills`.** Si las instala, quítalas al terminar (ya pasó con RutaVoz).
- **Privacidad:** el nombre, el teléfono y la dirección del cliente solo salen hacia la app cuando la entrega está `aceptada` por ese repartidor, y dejan de servirse 2 horas después de `entregada` o `fallida`.

---

## 3 · Contexto y lecturas obligatorias (fase 0)

| Qué | Dónde |
|---|---|
| Plan de esta app | `planes/2026-12-16-bananas-app-reparto.md` |
| Konpify (código) | `~/Proyectos-locales/konpify` (`salidas/konpify` es un enlace). Lee su `CLAUDE.md`, `docs/MODELO-DATOS-Y-API.md`, `docs/API.md` y `docs/MCP.md` |
| Konpify (producción) | https://konpify.vercel.app · base de datos en **Neon** (cómo se aplican migraciones: en el `CLAUDE.md` de Konpify). Stack: Next.js 16 (`middleware` se llama `proxy`), Tailwind 4, shadcn/ui, Zod 4, pnpm. En local, PGlite con `KONPIFY_VISTA_PREVIA=1`, puerto 3080 |
| RutaVoz (base de la app) | `~/Proyectos-locales/rutavoz`. Lee `AGENTS.md` (Next.js 16.5 con cambios que rompen), su sección en el `CLAUDE.md` del espacio de trabajo, `src/lib/graph/`, `GoogleNavMap.tsx`, `GoogleMapView.tsx`, `FailReasonSheet.tsx`, `useMyLocation.ts`, `public/maps/` y `scripts/build-*.ts` |
| Web de banana's | `~/Proyectos-locales/bananas-web`: `api/pedido.js`, `api/_konpify.js`, `api/seguimiento.js`, `pedido.html` (seguimiento del cliente) |
| Marca banana's | `salidas/bananas/marca/` (logo), `salidas/bananas/mascota/mico-oficial.png`. Verde `#023626` y `#0F6B4E`, amarillo `#FFC20E` |
| APIMart | Clave en `~/.config/apimart/key-bananas` (`APIMART_API_KEY="$(cat …)"`), modelo `gpt-image-2.5-ext` |
| Datos de OpenStreetMap | `~/Proyectos-locales/scraping-sevilla/datos/crudo/andalucia-latest.osm.pbf` |
| Zona de reparto | CP 41001–41020 y 41092 (Sevilla), 41900 Camas, 41920 San Juan de Aznalfarache, 41940 Tomares, 41950 Castilleja de la Cuesta, 41089 Montequinto (la lista viva está en `ZONAS` de la web) |

---

## 4 · Las fases

### Fase 0 · Reconocimiento (sin escribir código de producto)

**Objetivo:** saber exactamente dónde encaja cada pieza antes de tocar nada.

1. Lee todo lo del apartado 3.
2. En Konpify, localiza y documenta con ruta y nombre de función:
   - dónde viven los pasos **Recibido → Preparando → Listo → En camino → Entregado** (tarjeta Entrega) y la función que los cambia; si cambiar a Entregado crea un `fulfillment`;
   - cómo se marca un pedido como pagado (`marcar_pedido_pagado` o equivalente) y si admite método (`efectivo`, `datáfono`); si no lo admite, cómo añadirlo sin romper lo que hay;
   - cómo se distingue un pedido de **domicilio** de uno de **recogida** (tarifa de envío);
   - cómo se crean claves de API, sus alcances (`scopes`) y cómo se validan;
   - cómo se firman y envían los webhooks de salida y su cola de reintentos;
   - cómo están hechas las herramientas del MCP y cómo se registra una nueva;
   - cómo funciona la cronología (`events`) y los avisos con sonido del panel;
   - dónde está la base de producción y cómo se han aplicado migraciones antes.
3. En RutaVoz: cómo se calcula el orden de paradas, cómo se navega, de dónde salen radares y límites, qué cubre el mapa (comprueba que la caja incluye Camas, San Juan, Tomares, Castilleja y Montequinto), cómo está montado Clerk y cómo se usan `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` y `NEXT_PUBLIC_GOOGLE_MAP_ID`.
4. Escribe `salidas/bananas/reparto/RECONOCIMIENTO.md` con todo lo anterior y una lista de **riesgos encontrados** y de **diferencias con el plan** (con la decisión que tomas en cada una).
5. Crea `PROGRESO.md`, `DECISIONES.md` y `BLOQUEOS.md` en `salidas/bananas/reparto/`.

**Hecho cuando:** `RECONOCIMIENTO.md` responde a cada punto con rutas reales y `PROGRESO.md` existe con las 11 fases.

---

### Fase 1 · Konpify: base de datos de reparto

**Objetivo:** repartidores, entregas y rutas con todas las reglas en Postgres.

1. Migración nueva (solo altas) con:
   - `couriers` (`store_id`, `name`, `phone`, `email` único por tienda sin distinguir mayúsculas, `clerk_user_id` único y anulable, `active`, `vehicle` por defecto `moto`, fechas);
   - `deliveries` (`store_id`, `order_id` único entre entregas no terminadas, `courier_id`, `route_id`, `position`, `status` en `asignada`, `aceptada`, `rechazada`, `en_camino`, `en_destino`, `entregada`, `fallida`, `cancelada`; `assigned_at`, `accepted_at`, `started_at`, `arrived_at`, `delivered_at`, `failed_at`; `reject_reason`, `fail_reason`; `collected_method` en `efectivo`/`datafono`, `collected_amount_cents`, `collected_at`; `assigned_by`);
   - `delivery_routes` (`store_id`, `courier_id`, `status` en `borrador`, `en_curso`, `terminada`; `started_at`, `finished_at`);
   - `delivery_idempotency` (clave, entrega, respuesta guardada) o reutiliza el mecanismo de idempotencia que ya tenga Konpify;
   - ajustes por tienda: `delivery_ready_on` (`aceptar` por defecto, o `recoger`) y `clerk_issuer` + `clerk_jwks_url` de la app de reparto;
   - RLS con el mismo patrón que el resto de Konpify.
2. Funciones de Postgres (una sola fuente de verdad de las transiciones):
   - `reparto_asignar(order, courier, actor)`: solo pedidos de domicilio, no cancelados, no entregados; si ya tenía repartidor, cancela la entrega anterior (`cancelada`) y crea otra; suceso en la cronología.
   - `reparto_desasignar`, `reparto_aceptar`, `reparto_rechazar(motivo)`, `reparto_iniciar_ruta(route)`, `reparto_llegar`, `reparto_cobrar(metodo, importe)`, `reparto_entregar`, `reparto_fallar(motivo)`, `reparto_reordenar(route, ids[])`.
   - Cada una valida el estado de origen (error claro si no toca), comprueba que la entrega es del repartidor que llama, escribe su suceso en `events` del pedido y **llama a las funciones que ya existen** para cambiar el paso de Entrega (`aceptar` → Listo si `delivery_ready_on = aceptar`; `iniciar_ruta` → En camino en todos los pedidos de la ruta; `entregar` → Entregado) y para marcar pagado (`cobrar`).
   - `reparto_entregar` falla si el pedido sigue pendiente de pago y no hay cobro registrado.
   - `reparto_fallar` deja el pedido en En camino y crea un suceso `critical`.
   - Al terminar la última entrega de una ruta, la ruta pasa a `terminada`.
3. Pruebas SQL con `BEGIN … ROLLBACK` (el estilo de Konpify): cada transición válida, cada transición inválida, que un repartidor no puede tocar entregas de otro, que no se entrega sin cobro un pedido pendiente, que los pasos de Entrega y el estado de pago cambian como en la tabla del plan, y aislamiento entre tiendas.

**Hecho cuando:** migración aplicada en local, todas las pruebas SQL en verde, commit en Konpify. (A producción se sube en la fase 3.)

---

### Fase 2 · Konpify: API de reparto, webhooks y MCP

1. **Autenticación del repartidor:** las rutas `/api/v1/reparto/*` exigen **las dos cosas**:
   - clave de servidor de Konpify con alcance nuevo `reparto` (identifica la tienda y la app);
   - cabecera `X-Courier-Token` con el token de sesión de Clerk del repartidor, verificado por Konpify con el JWKS de la tienda (`clerk_jwks_url`, con caché) y comprobando `iss`, `exp` y `azp`. De ahí sale el `clerk_user_id` → `courier`.
2. **Endpoints** (Zod en todo, `Idempotency-Key` en todo lo que escribe, errores `409 transicion_no_valida`, `403 no_es_tu_entrega`, `422 cobro_pendiente`):
   - `POST /reparto/vincular`: primera entrada; si el email verificado de Clerk coincide con un repartidor activo, guarda su `clerk_user_id`.
   - `GET /reparto/yo`.
   - `GET /reparto/entregas?estado=activas|hoy`: antes de aceptar solo barrio, CP, hora, número de artículos, total y si hay que cobrar; después, nombre, teléfono, dirección completa, nota, «paga con», cambio y líneas del pedido (nombre del vaso incluido). Pasadas 2 horas de `entregada` o `fallida`, sin datos personales.
   - `GET /reparto/entregas/{id}`.
   - `POST /reparto/entregas/{id}/aceptar | rechazar | llegar | cobrar | entregar | fallar`.
   - `GET /reparto/ruta`, `PUT /reparto/ruta/orden`, `POST /reparto/ruta/iniciar`.
3. **Webhooks de salida** con la firma que ya usa Konpify: `deliveries/assigned`, `deliveries/unassigned`, `deliveries/updated` (carga mínima: tema, id de entrega, id de repartidor, estado).
4. **MCP**: `listar_repartidores`, `asignar_repartidor` (pedido por número o id, repartidor por nombre o id; delicada: resumen y confirmación como las demás de escritura), `desasignar_repartidor`, `ver_entregas_en_curso`.
5. Tests de integración de cada endpoint, incluido que sin token de Clerk o con el de otro repartidor no se puede nada, y la idempotencia.
6. Documenta en `docs/API.md` (sección Reparto) y `docs/MCP.md`.

**Hecho cuando:** tests en verde y un recorrido completo (asignar → aceptar → iniciar → llegar → cobrar → entregar) hecho por API contra Konpify local con un token de Clerk de prueba. Commit.

---

### Fase 3 · Konpify: panel y paso a producción

1. **Configuración › Repartidores:** lista, alta (nombre, teléfono, email), editar, activar o desactivar. Nunca borrar si tiene entregas.
2. **Tarjeta «Repartidor»** en el detalle del pedido (solo pedidos a domicilio): elegir repartidor, cambiarlo, quitarlo, estado actual y hora de cada paso, motivo de rechazo o fallo, cobro registrado.
3. **Lista de pedidos:** columna y filtro «Repartidor» y acción masiva «Asignar repartidor» (crea o amplía su ruta en `borrador`).
4. **Avisos** con el sistema de sonido que ya existe cuando un repartidor rechaza o marca «No entregado». Sucesos en la cronología con texto legible.
5. **Ajustes de la tienda:** «Marcar Listo al» (aceptar / recoger) y datos de Clerk de la app de reparto.
6. Comprueba en el navegador (vista previa local) cada pantalla en escritorio y móvil.
7. **Producción:** rama de respaldo en Neon → aplica las migraciones de las fases 1 a 3 → despliega Konpify como indique su `CLAUDE.md` → crea la tienda `pruebas-reparto` con un producto y una tarifa de domicilio → comprueba con `GET` que la tienda banana's sigue respondiendo (catálogo y un pedido existente). Si algo falla, vuelve atrás con el despliegue anterior y apúntalo.

**Hecho cuando:** asignas un pedido de `pruebas-reparto` desde el panel de producción y la entrega aparece en `GET /reparto/entregas` del repartidor de prueba. Commit y despliegue.

---

### Fase 4 · App: base desde RutaVoz, marca y acceso

1. Copia RutaVoz a `~/Proyectos-locales/bananas-reparto` con su historia (`git clone` local), quita el remoto, crea el repositorio privado `themekonverso-commits/bananas-reparto` con `gh` y súbelo. Enlace `salidas/bananas-reparto` → la carpeta. Entrada `bananas-reparto` en `.claude/launch.json` (puerto 3100).
2. Quita lo que no sirve para reparto (alta manual de paradas, importaciones, lo que sea de uso general de RutaVoz) **sin tocar** el motor de rutas, el mapa, los radares, los límites ni la voz. Apunta qué quitas.
3. Marca banana's: colores, tipografía de la web de banana's, logo, iconos de la app y `manifest` (nombre «banana's Reparto», `display: standalone`, iconos 192 y 512 *maskable* con el mico).
4. **Clerk con su CLI** (`npx clerk@latest …`): app nueva «bananas-reparto» (instancia de desarrollo para empezar, como RutaVoz), entrada con Google y con email. Configura que solo entren invitados si el plan lo permite; si no, igual da: la app llama a `POST /reparto/vincular` y, si no es repartidor activo, solo enseña «Tu cuenta no está dada de alta en banana's». Guarda las claves en `.env.local` (fuera de git) y en Vercel. Pon `clerk_issuer` y `clerk_jwks_url` en los ajustes de Konpify de la tienda banana's y de `pruebas-reparto`. Quita las skills `clerk-*` si se instalaron.
5. **Servidor de la app** (rutas de Next.js): guarda la clave de servidor de Konpify con alcance `reparto` y reenvía cada llamada con el token de Clerk del usuario. El navegador nunca ve la clave de Konpify.
6. Vercel: proyecto `bananas-reparto` en el equipo `themekonverso-commits-projects`, variables de entorno (Clerk, Konpify, Google Maps) y primer despliegue con `npx vercel deploy --prod --yes --scope themekonverso-commits-projects`. Dominio `bananas-reparto.vercel.app`. El dominio `reparto.bananasfresh.es` va a `BLOQUEOS.md` (DNS en IONOS).

**Hecho cuando:** en producción, un repartidor de prueba entra con Clerk y ve su nombre; un usuario que no es repartidor ve el aviso y nada más.

---

### Fase 5 · App: bandeja, avisos, aceptar y ficha

1. **Bandeja** con las entregas `asignada`, `aceptada` y `en_camino`: tarjetas grandes (barrio, hora, número de vasos, total, etiqueta «Cobrar X € en efectivo» si toca).
2. **Avisos:** Web Push con claves VAPID (en Vercel) disparado por el webhook `deliveries/assigned` de Konpify (verifica la firma); con la app abierta, consulta cada 10 s y suena. Pide permiso de notificaciones con una pantalla que explique por qué, y avisa en iPhone de que hay que instalarla en la pantalla de inicio.
3. **Deslizador** reutilizable (`SlideToConfirm`): arrastre con el pulgar, umbral del 85 %, vibración al confirmar, vuelve atrás si se suelta antes, accesible con teclado y lector de pantalla, sin activarse con un toque. Textos: «Desliza para aceptar», «Desliza para iniciar ruta», «Desliza para entregar».
4. **Rechazar:** «No puedo llevarlo» con motivos rápidos y campo libre.
5. **Ficha del pedido** tras aceptar: nombre, dirección con piso y puerta, nota, lo que lleva cada vaso, «paga con» y cambio. Botones:
   - **Llamar:** `tel:+34…`;
   - **WhatsApp:** `https://wa.me/34…` (número limpio, con prefijo), con texto prellenado corto («Hola, soy el repartidor de banana's, voy con tu pedido»).
   - Debajo, en pequeño: «Si no tiene WhatsApp, usa Llamar».
6. Comprueba que aceptar pone el pedido en **Listo** en Konpify y en la página de seguimiento de la web (con un pedido de `pruebas-reparto`).

**Hecho cuando:** asignas desde el panel, llega el aviso al móvil (o la consulta lo detecta), se acepta deslizando, se ven los datos y Konpify muestra Listo.

---

### Fase 6 · App: ruta con varios pedidos

1. **Mi ruta:** lista de entregas aceptadas en orden, con hora estimada de llegada a cada una y distancia total.
2. **Orden propuesto** con el optimizador de RutaVoz, saliendo de la posición actual (o del punto de salida de banana's si no hay GPS; apúntalo como ajuste).
3. **Reordenar** arrastrando (y con botones subir/bajar para accesibilidad) → `PUT /reparto/ruta/orden`. Botón «Volver al orden óptimo».
4. Se pueden añadir a la ruta pedidos aceptados después de crearla.
5. **Desliza para iniciar ruta** → `POST /reparto/ruta/iniciar` → todos pasan a **En camino** y se abre la navegación hacia la primera parada.

**Hecho cuando:** con tres pedidos de prueba, el orden propuesto tiene sentido en el mapa, se puede cambiar, y al iniciar los tres salen «En camino» en Konpify y en la web.

---

### Fase 7 · App: navegación y mico en moto

1. **Clave de Google Maps.** Primero intenta reutilizar la de RutaVoz si en Google Cloud se puede restringir también al dominio de la app; si no, crea con Claude in Chrome (sesión de Google del usuario, `console.cloud.google.com`) una clave nueva `bananas-reparto-web`, restringida por referente HTTP (`https://bananas-reparto.vercel.app/*`, `https://reparto.bananasfresh.es/*`, `http://localhost:3100/*`) y solo a **Maps JavaScript API**, y un Map ID vectorial (para girar el mapa con el rumbo). Si pide activar facturación o aceptar condiciones de pago → `BLOQUEOS.md` y sigue con el mapa propio de RutaVoz. Nunca escribas datos de tarjeta.
2. **Navegación** reutilizando `GoogleNavMap` y el motor de RutaVoz: voz en español, siguiente maniobra grande, distancia y hora de llegada, recálculo al salirse, siguientes paradas abajo, modo «Coche o moto» fijo.
3. **Velocímetro** con la velocidad del GPS, **límite de la vía** (círculo rojo, se pone en rojo y vibra si se supera en más de 5 km/h) y **radares** con aviso visual y por voz a 500 m y 200 m. Todo con los datos de RutaVoz.
4. **Mapa sin conexión:** comprueba que la caja del mapa de coche, las direcciones del Catastro y los radares cubren toda la zona de reparto. Si falta algún municipio, regenera con los `scripts/build-*.ts` desde el `.osm.pbf` y sube la `version` de los recursos.
5. **Icono mico en moto** con APIMart (`gpt-image-2.5-ext`), con `mascota/mico-oficial.png` como referencia: el mico de banana's montado en una moto pequeña, **visto desde arriba** con la moto apuntando hacia arriba, estilo de la mascota, fondo liso para recortar. Genera 3 variantes, elige la que mejor se lea a 48 px, recórtala con Pillow, expórtala a WebP de 96 y 192 px y úsala como marcador de posición girado con el rumbo, con una sombra suave. Guarda las fuentes en `salidas/bananas/reparto/icono/` y apunta en `DECISIONES.md` cuál elegiste y por qué. Si la imagen no sale bien tras 3 intentos, usa un marcador vectorial con los colores de banana's y apúntalo.
6. **Pantalla encendida** con Wake Lock durante la navegación.

**Hecho cuando:** en el navegador, con una ruta simulada por Sevilla (usa la simulación de RutaVoz si existe; si no, crea una que mueva la posición por la ruta), se ven el mapa de Google, el mico girando, la voz, el velocímetro, el límite y un aviso de radar.

---

### Fase 8 · App: llegada, cobro y entrega

1. **He llegado:** botón grande en la navegación; a menos de 50 m del destino se propone solo. → `POST …/llegar`.
2. **Cobro** si el pedido está pendiente de pago: dos botones grandes, «Cobrado en efectivo» (enseña total, «paga con» y cambio) y «Cobrado con datáfono». → `POST …/cobrar`. No se puede deslizar «Entregar» antes.
3. **Desliza para entregar** → `POST …/entregar` → **animación «¡Pedido entregado!»** a pantalla completa (mico celebrando, confeti verde y amarillo, 1,5 s, respetando `prefers-reduced-motion`) → siguiente parada automáticamente, o «Ruta terminada» con resumen (entregas, efectivo cobrado, datáfono).
4. **No entregado** con el `FailReasonSheet` de RutaVoz adaptado → `POST …/fallar`.
5. Recorrido completo con un pedido en efectivo y otro pagado con tarjeta en `pruebas-reparto`: comprueba en Konpify los pasos, el estado de pago con su método y la cronología, y en la web de seguimiento los pasos del cliente.

**Hecho cuando:** los dos recorridos cuadran con la tabla de estados del plan.

---

### Fase 9 · Robustez

1. **Cola sin conexión:** las acciones se guardan en IndexedDB con su `Idempotency-Key`, se envían en orden al volver la señal y se reintentan con espera creciente; la interfaz muestra «Pendiente de enviar» y nunca deja hacer una acción que dependa de otra no confirmada.
2. **Service worker** para que la app abra sin conexión con la última ruta; caché del mapa como en RutaVoz.
3. **Caducidad:** los datos del cliente se borran del móvil al entregar (y como máximo a las 2 horas).
4. **Errores** en español y claros («Sin conexión, lo enviamos cuando vuelva la señal», «Este pedido ya no es tuyo»).
5. **Accesibilidad y tamaños:** objetivos táctiles de 48 px o más, contraste AA, funciona con letra grande.
6. Tests (Vitest) de la cola, del deslizador y del cliente de la API; e2e del recorrido con Playwright si el proyecto ya lo tiene.

**Hecho cuando:** con la red cortada en las herramientas del navegador, aceptar y entregar se quedan en cola y se envían bien al volver, sin duplicados en Konpify.

---

### Fase 10 · Prueba completa, despliegue y entrega

1. Recorrido de principio a fin en producción con `pruebas-reparto` y dos repartidores de prueba: asignar, rechazar y reasignar, ruta de 3 pedidos, reordenar, navegar (simulado), cobrar en efectivo y con datáfono, entregar, un «No entregado».
2. Revisa seguridad: ninguna clave en el navegador salvo las públicas (Clerk publicable, Google restringida), un repartidor no puede leer entregas de otro, sin token no hay datos, los datos personales caducan.
3. Despliega la app y Konpify en producción. Actualiza el `CLAUDE.md` del espacio de trabajo (sección nueva «banana's Reparto» y cambios en la de Konpify), el `CLAUDE.md` de Konpify y un `README.md` de la app.
4. Escribe `salidas/bananas/reparto/GUIA-REPARTIDOR.md` (cómo instalarla en Android y en iPhone, activar avisos y hacer un reparto) y `GUIA-PANEL.md` (cómo dar de alta repartidores y asignar).
5. No borres la tienda `pruebas-reparto`: déjala para futuras pruebas y dilo en el informe.

**Hecho cuando:** todo lo anterior está hecho y el informe final está escrito.

---

## 5 · Cosas que irán a `BLOQUEOS.md` (no esperes por ellas)

| Bloqueo | Alternativa mientras |
|---|---|
| Facturación de Google Cloud o condiciones de pago | Mapa propio de RutaVoz (MapLibre) |
| DNS de `reparto.bananasfresh.es` en IONOS y registros de Clerk de producción | `bananas-reparto.vercel.app` y la instancia de desarrollo de Clerk |
| Datos reales de los repartidores (nombre, teléfono, email) | Repartidores de prueba en `pruebas-reparto` |
| Probar en un móvil real (instalar, notificaciones, GPS en la calle) | Simulación en el navegador |

Escribe cada bloqueo con los pasos exactos que tengo que dar yo, en lenguaje sencillo.

---

## 6 · Informe final (lo último antes de `TODO TERMINADO`)

En `salidas/bananas/reparto/INFORME-FINAL.md` y resumido en tu respuesta:

- Qué quedó funcionando, con enlaces (app, panel) y commits por repositorio.
- Lo que tengo que hacer yo (contenido de `BLOQUEOS.md`), en orden.
- Decisiones importantes que tomaste sin preguntarme.
- Pruebas pasadas y lo que no se pudo probar (por ejemplo, GPS real o push en iPhone).
- Lo que propones para la versión 2 (apartado 11 del plan).

---

## 7 · Cómo lanzarlo

Con `/loop` (o `/goal`, si lo tienes), pasa este texto como tarea que se repite:

```
Lee salidas/bananas/reparto/PROMPT-REPARTO-FASES.md y el PROGRESO.md de banana's Reparto (en docs/ del repo bananas-reparto, o en salidas/bananas/reparto/ si aún no existe el repo). Ejecuta la siguiente fase pendiente siguiendo el modo autónomo, sin preguntarme nada. Actualiza PROGRESO.md al terminar. Si todas las fases están hechas y el informe final escrito, responde solo: TODO TERMINADO.
```
