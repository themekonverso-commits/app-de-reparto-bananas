# banana's Reparto · Decisiones tomadas sin preguntar

Formato: fecha · decisión · alternativa descartada · por qué.

| # | Fecha | Decisión | Alternativa | Por qué |
|---|---|---|---|---|
| 1 | 2026-12-16 | La API de reparto va en `src/app/api/v1/reparto` (carpeta nueva) | Meterla en `/api/storefront/v1/reparto` | El plan pide `/api/v1/reparto`; no es API de tienda y el proxy de Konpify ya deja fuera todo `api/` |
| 2 | 2026-12-16 | Pruebas de base de datos en TypeScript con PGlite (`tests/db/reparto.test.mts`) | Archivos SQL con `BEGIN … ROLLBACK` | Konpify no tiene pruebas SQL; así entran en `pnpm test` |
| 3 | 2026-12-16 | Ajustes de reparto en una tabla 1:1 `store_delivery_settings` | Columnas nuevas en `stores` | `stores` concede permisos columna a columna; una tabla aparte no toca nada de lo que hay |
| 4 | 2026-12-16 | El método de cobro (efectivo o datáfono) se guarda en `deliveries` y en el suceso; el cobro en sí usa la pasarela `manual` existente | Ampliar el check de `order_transactions.gateway` | Cambiar un check es quitar y volver a poner una restricción en una tabla que cobra pedidos reales; el plan solo permite altas |
| 5 | 2026-12-16 | Función nueva `privado.fijar_estado_entrega` para cambiar el paso desde la API; `public.cambiar_estado_entrega` no se modifica | Reescribir la función pública | La pública exige sesión del panel y la usa producción |
| 6 | 2026-12-16 | «Es a domicilio» se decide en SQL con `privado.pedido_es_domicilio` (tiene dirección y la tarifa no contiene «recog») | Columna nueva en `orders` | Misma regla que ya usa el panel, sin tocar la creación de pedidos |
| 7 | 2026-12-16 | Clave de la app: tipo de alta `server_reparto`, que crea una `kp_srv_` solo con el alcance `reparto` | Añadir `reparto` a todas las claves de servidor nuevas | La clave de la web de banana's no debe poder tocar entregas, ni la de la app crear pedidos |
| 8 | 2026-12-16 | Los sucesos del repartidor van con autor `api` y su id en `data.courier_id`; el sujeto sigue siendo `order` | Añadir `courier` y `delivery` a los checks de `events` | No altera restricciones existentes |
| 9 | 2026-12-16 | La app sitúa cada dirección con el índice del Catastro de RutaVoz; del buscador se conserva solo lo necesario para eso | Guardar coordenadas desde la web de banana's | La web no se toca en esta versión y el Catastro cubre toda la zona |
| 10 | 2026-12-16 | Se trabaja sin pedir confirmación entre bloques, como pide el encargo, aunque el `CLAUDE.md` de Konpify pida lo contrario | Parar en cada bloque | El encargo es la instrucción más reciente del usuario; producción solo se toca en la fase 3 con respaldo |
| 11 | 2026-12-16 | Fredoka y Baloo 2 servidas por la propia app (`next/font`) | Cargarlas de Google Fonts | Funciona sin conexión y no llama a terceros desde el móvil |
| 12 | 2026-12-16 | Los modos bici y a pie y sus dos mapas (6,6 MB) se quitan de la app; el modo queda fijo en coche o moto | Dejarlos ocultos | El plan pide modo fijo y así la descarga del mapa pesa menos |
| 13 | 2026-12-16 | Las funciones del repartidor son `privado.reparto_*` y reciben tienda, repartidor y entrega; las del panel son `public.*` | Una sola familia de funciones con un parámetro «actor» | Es la separación que ya usa Konpify entre panel (sesión) y API (clave de servidor) |
| 14 | 2026-12-16 | El reparto solo hace avanzar el paso de Entrega del pedido, nunca lo hace retroceder | Fijar siempre el paso que toque | Si la tienda ya puso «En camino» a mano, aceptar no debe devolverlo a «Listo» |
| 15 | 2026-12-16 | Una entrega aceptada con la ruta ya en curso entra en esa misma ruta; «iniciar ruta» se puede repetir para sacar las nuevas | Abrir una segunda ruta | El plan pide poder añadir pedidos después; un repartidor tiene una sola ruta abierta |
| 16 | 2026-12-16 | Rechazar se permite con la entrega asignada o aceptada (antes de salir); después solo vale «No entregado» | Permitir rechazar en cualquier momento | Con el pedido ya en la calle, lo que procede es una incidencia |
| 17 | 2026-12-16 | El cobro tiene que ser por el total del pedido; no hay cobro parcial ni propina | Aceptar cualquier importe | `registrar_cobro` de Konpify solo sabe pagar el total |
| 18 | 2026-12-16 | Columna `picked_up_at` y función `reparto_recoger` («Lo tengo en mano») | Marcar «Listo» al iniciar la ruta | Es lo que pide el plan para el ajuste «Marcar Listo al recoger» |
| 19 | 2026-12-16 | Cancelar un pedido cancela su entrega viva (trigger nuevo sobre `orders`) | Dejar la entrega asignada | El repartidor no debe ver ni aceptar un pedido cancelado |
| 20 | 2026-12-16 | No se hace push de Konpify hasta la fase 3 | Push tras cada fase | El push despliega producción; primero respaldo en Neon y migración |
| 21 | 2026-12-16 | El token de Clerk se verifica con `node:crypto` (RS256), sin añadir la librería `jose` | Añadir `jose` | Konpify no la tiene como dependencia directa y la verificación son 60 líneas con pruebas |
| 22 | 2026-12-16 | El email para vincular sale de los claims `email` y `email_verified` del token; la plantilla de sesión de Clerk de la app tendrá que incluirlos (fase 4) | Que el servidor de la app mande el email en el cuerpo | Konpify no debe fiarse de lo que diga la app, solo de lo que firma Clerk |
| 23 | 2026-12-16 | Lo que ve el repartidor de cada entrega se decide en una función SQL (`privado.reparto_entrega_json`) | Filtrar los campos en TypeScript | Una sola regla de privacidad, con prueba en la base de datos |
| 24 | 2026-12-16 | Una sola ruta dinámica `entregas/[id]/[accion]` para las 7 acciones | Una carpeta por acción | Mismas comprobaciones en todas y menos código repetido |
| 25 | 2026-12-16 | `KONPIFY_REPARTO_JWKS_PRUEBA` permite probar en local sin una instancia de Clerk; se ignora en producción | Montar ya una instancia de Clerk | La instancia real llega en la fase 4; así la API se prueba hoy de punta a punta |
| 26 | 2026-12-16 | `/vincular` no exige `Idempotency-Key` | Exigirla | Repetirlo no cambia nada y aún no hay repartidor al que atar la clave |
| 27 | 2026-12-16 | Sin poder crear la rama de respaldo en Neon, no se migra producción | Hacer una copia con `pg_dump` y migrar | La regla del encargo pide rama en Neon; un volcado bajaría datos de clientes reales a este Mac sin que lo hayas pedido |
| 28 | 2026-12-16 | El filtro de la lista por repartidor mira la última entrega de cada pedido; «Sin repartidor» son los pedidos a domicilio por repartir sin entrega viva | Filtro por cualquier entrega histórica | Es lo que sirve para repartir: qué lleva cada uno y qué queda libre |
| 29 | 2026-12-16 | Un repartidor nunca se borra: solo se desactiva | Botón de eliminar | Sus entregas quedan en el historial de los pedidos |
| 30 | 2026-12-17 | La app en local habla con el Konpify de producción, tienda `pruebas-reparto` | Apuntarla al Konpify local (PGlite) | PGlite solo admite una conexión y el token real de Clerk no se puede validar con la clave de prueba local |
| 31 | 2026-12-17 | Los modos bici y a pie se quitan de la pantalla y sus mapas del repo; el tipo `TravelMode` se queda y apunta al mapa de coche | Borrar el tipo en todo el motor | Menos cambios sobre el motor de RutaVoz, que no hay que romper |
| 32 | 2026-12-17 | Clerk en instancia de desarrollo (`pk_test`), como RutaVoz | Instancia de producción | La de producción exige un dominio propio con DNS (bloqueo 4) |
| 33 | 2026-12-17 | Los repartidores de prueba usan emails `+clerk_test@example.com` | `@pruebas-reparto.test` | Clerk rechaza los dominios `.test`; los `+clerk_test` son sus emails de prueba oficiales |
| 34 | 2026-12-17 | `/api/reparto` es pública para el proxy de Clerk y la propia ruta comprueba la sesión | `auth.protect()` en el proxy | `protect()` devuelve un 404 sin cuerpo y la app necesita un 401 claro para pedir que vuelvas a entrar |
| 35 | 2026-12-17 | Los documentos de estado viven en `docs/` del repo; en `salidas/bananas/reparto/` quedan enlaces | Dejarlos en iCloud | Lo pedía la fase 4 y así viajan con el código |
| 36 | 2026-12-17 | Sin remoto en GitHub: Vercel se despliega con la CLI | Esperar a `gh auth login` | No bloquea nada; el repo se sube cuando haya sesión |
| 37 | 2026-12-17 | La app publicada usa la clave de `pruebas-reparto` | Clave de la tienda banana's | La tienda real aún no tiene repartidores ni datos de Clerk; se cambia la variable en la fase 10 |
| 38 | 2026-12-17 | Los iconos salen del mico oficial que ya existía, sin generar imágenes | Generar un icono nuevo con APIMart | Coste cero y misma mascota; el mico en moto se genera en la fase 7 |
| 39 | 2026-12-17 | El doble `vincular` al entrar se evita en el cliente (una sola petición en vuelo) | Cambiar la función SQL en producción | Dos peticiones simultáneas de la primera vinculación podían dar un 403 falso; no merece otra migración |
| 40 | 2026-12-17 | Las suscripciones de Web Push se guardan en los metadatos privados del usuario de Clerk | Montar una base de datos para la app | La app no tiene base propia y son pocos repartidores; cero servicios nuevos |
| 41 | 2026-12-17 | El aviso push no lleva datos del pedido («Pedido nuevo · abre la app») | Poner zona o importe | Pasa por los servidores de Apple y Google; la regla de privacidad pide no sacar datos antes de aceptar |
| 42 | 2026-12-17 | El asunto VAPID es la URL de la app, no un email | `mailto:` del negocio | No mandar direcciones de correo a servicios externos sin que lo pidas |
| 43 | 2026-12-17 | Antes de aceptar la tarjeta dice «N artículos»; los vasos se cuentan cuando llega el detalle | Decir siempre «vasos» | Konpify solo da el total de artículos antes de aceptar, y un pedido lleva también toppings y salsas como líneas |
| 44 | 2026-12-17 | La zona se nombra con una tabla propia de códigos postales (aproximada) | Solo código postal | «Triana · 41010» se lee más rápido en moto; el código postal sigue a la vista |
| 45 | 2026-12-17 | El secreto del webhook se copió del panel al portapapeles y de ahí a Vercel, sin leerlo en pantalla | Leerlo de la página | No dejar secretos en el historial de la conversación |
| 46 | 2026-12-17 | La tienda de pruebas marca «Listo» al aceptar (valor por defecto) | Al recoger | Es lo que pide comprobar la fase 5 y lo que tendrá banana's salvo que lo cambies |
| 47 | 2026-12-17 | Un teléfono español de 9 cifras recibe el 34; los que traen prefijo se respetan | Poner siempre 34 | La web admite clientes con móvil extranjero |
| 48 | 2026-12-17 | Las direcciones se sitúan con el índice del Catastro que la app ya lleva | Geocodificar en Konpify o con un servicio externo | Funciona sin conexión, no cuesta nada y no manda direcciones de clientes a terceros |
| 49 | 2026-12-17 | Las entregas se convierten en paradas del `useRoute` de RutaVoz | Escribir un motor de ruta propio para reparto | El mapa, el optimizador y la navegación de RutaVoz funcionan tal cual sobre ese estado |
| 50 | 2026-12-17 | La ruta sale de la posición actual; sin GPS, del punto de salida de la tienda; sin ninguno, del centro de Sevilla | Obligar a dar permiso de ubicación | Lo pide la fase 6; la pantalla dice de dónde sale |
| 51 | 2026-12-17 | El orden se vuelve a proponer solo mientras no lo cambies a mano y no hayas salido | Reoptimizar siempre | Un pedido nuevo no debe deshacer el orden que el repartidor eligió, ni cambiar el destino en marcha |
| 52 | 2026-12-17 | Hora estimada con 3 minutos por puerta | 2 min (RutaVoz) | Hay que subir, entregar y a veces cobrar |
| 53 | 2026-12-17 | Una dirección que no está en el mapa va al final con aviso, pero sigue en la ruta | Sacarla de la ruta | El pedido hay que entregarlo igual |
| 54 | 2026-12-17 | Mico en moto: variante 1 de 3 | Variantes 2 y 3 | Sombrero más grande y silueta más ancha: se distingue mejor a 48 px sobre el mapa |
| 55 | 2026-12-17 | El mico es una imagen WebP dentro del marcador (96 y 192 px) y el resto de iconos siguen disponibles | Vectorizarlo o quitar los demás | Es un dibujo 3D que no se puede trazar bien; dejar la flecha por si alguien la prefiere no cuesta nada |
| 56 | 2026-12-17 | El velocímetro avisa a partir de +5 km/h sobre el límite | +2 km/h (RutaVoz) | Lo pide la fase 7 y evita avisos por el baile del GPS |
| 57 | 2026-12-17 | No se crea la clave de Google Maps: la navegación va con el mapa propio | Crear la clave en el proyecto que estaba activo (fidelia) | Ese proyecto es el de Fidelía (Google Wallet en producción) y Maps exige cuenta de facturación; no es una decisión que me toque |
| 58 | 2026-12-17 | Borré la clave que Google creó sola en el proyecto fidelia al abrir la consola | Dejarla y avisar | La creé yo sin querer segundos antes, no tenía restricción de sitio y su valor salió en pantalla; el borrado se puede deshacer 30 días |
