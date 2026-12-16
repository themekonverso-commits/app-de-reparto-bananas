# banana's Reparto · Progreso

Última actualización: 2026-12-17 (fase 3 hecha; Konpify con reparto en producción).
Este archivo se muda a `~/Proyectos-locales/bananas-reparto/docs/` en la fase 4.

| Fase | Contenido | Estado | Commits | Pruebas | Falta |
|---|---|---|---|---|---|
| 0 | Reconocimiento | **hecha** | ninguno (solo documentos) | no aplica | nada |
| 1 | Konpify: base de datos de reparto | **hecha** (solo en local) | konpify `d832490` (sin push) | `pnpm test` 222/222 (14 nuevas), `tsc --noEmit` y `pnpm lint` limpios | aplicar en producción (fase 3) |
| 2 | Konpify: API, webhooks y MCP | **hecha** (solo en local) | konpify `a0834c7` (sin push) | `pnpm test` 229/229, `tsc` y lint limpios; recorrido por HTTP contra Konpify local: 41 comprobaciones | las herramientas MCP no se han llamado por HTTP (su SQL sí está probado); producción en la fase 3 |
| 3 | Konpify: panel y paso a producción | **hecha** (en producción) | konpify `7297037` y `e67389d`, en `main` y desplegados | `pnpm test` 229/229, `tsc`, lint y build limpios; panel visto a 1440 y 375 px; en producción: catálogo y portada de banana's 200, `GET /orders/{id}` de un pedido real OK, MCP con las 4 herramientas nuevas | la entrega de prueba aún no se ha leído por `GET /reparto/entregas` con un token real: falta la instancia de Clerk (fase 4) |
| 4 | App: base desde RutaVoz, marca y acceso | pendiente | | | todo |
| 5 | App: bandeja, avisos, aceptar y ficha | pendiente | | | todo |
| 6 | App: ruta con varios pedidos | pendiente | | | todo |
| 7 | App: navegación y mico en moto | pendiente | | | todo |
| 8 | App: llegada, cobro y entrega | pendiente | | | todo |
| 9 | Robustez | pendiente | | | todo |
| 10 | Prueba completa, despliegue y entrega | pendiente | | | todo |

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

## Siguiente paso (fase 4)

1. Copiar RutaVoz a `~/Proyectos-locales/bananas-reparto` (clon local, sin `.env*`, `.clerk`, `.vercel`, `.next` ni `node_modules`), quitar el remoto. El repositorio en GitHub depende del bloqueo 1 (`gh auth login`).
2. Quitar lo que sobra (OCR, rutas guardadas, edición manual, modos bici y a pie) sin tocar motor, mapa, radares ni voz. Renombrar cachés y claves `rutavoz-*`.
3. Marca banana's, manifest e iconos.
4. Clerk con su CLI: app `bananas-reparto`, plantilla de sesión con `email` y `email_verified`. Guardar emisor, JWKS y orígenes en los ajustes de reparto de `pruebas-reparto` (y de banana's cuando haya repartidores reales). Quitar las skills `clerk-*` si se instalan.
5. Rutas de servidor de la app que reenvían a Konpify con la clave `~/.config/konpify/pruebas-reparto-app` y el token del usuario; `POST /reparto/vincular` al entrar.
6. Vercel: proyecto `bananas-reparto`, variables y primer despliegue. Entonces sí: leer la entrega de prueba con un token real.
