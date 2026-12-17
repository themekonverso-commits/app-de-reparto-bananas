# banana's Reparto · Informe final

Fecha: 17 de diciembre de 2026. Las 11 fases (0–10) están hechas. La app y Konpify están publicados y probados de principio a fin **con la tienda de pruebas**. La tienda real de banana's no se ha tocado: encenderla es el primer punto de lo que te toca a ti.

## 1. Qué funciona

| Qué | Dónde |
| --- | --- |
| App de repartidores (instalable en el móvil) | https://bananas-reparto.vercel.app |
| Panel (repartidores, asignar, seguir el reparto) | https://konpify.vercel.app › Configuración › Repartidores y tarjeta «Repartidor» de cada pedido |
| Guía para el repartidor | `GUIA-REPARTIDOR.md` |
| Guía para el panel | `GUIA-PANEL.md` |

**En la app:** entrar con el email dado de alta · bandeja con aviso sonoro y notificación · deslizar para aceptar, o rechazar con motivo · ficha con Llamar y WhatsApp · ruta con el orden más corto, que se puede cambiar · navegación por voz con el mico en moto, radares y aviso de velocidad · «He llegado», cobro en efectivo o con datáfono, deslizar para entregar y celebración · «No entregado» con motivo · resumen de la ruta con el efectivo y el datáfono · funciona sin conexión y envía lo pendiente al volver la señal.

**En Konpify:** repartidores, entregas y rutas en la base de datos · API de reparto con clave propia y sesión del repartidor · avisos (webhooks) a la app · 4 herramientas para Claude · panel con alta de repartidores, asignación (también en bloque), columna, filtro y avisos cuando un repartidor rechaza o no entrega · el pedido cambia solo de paso y de estado de pago, y el cliente lo ve en su seguimiento.

**Commits**

| Repositorio | Commits |
| --- | --- |
| `konpify` (GitHub, `main`, desplegado) | `d832490` base de datos · `a0834c7` API, webhooks y MCP · `7297037` panel · `e67389d`, `adb722c`, `d271feb`, `66c58e3`, `cb59613`, `19801e7` tienda de pruebas |
| `bananas-reparto` (local, sin GitHub todavía) | 20 commits sobre la copia de RutaVoz, del primero de marca (`dcda8aa`) al último; publicado en Vercel con la CLI |
| RutaVoz y la web de banana's | sin cambios |

Migraciones de Konpify en producción: dos, solo de altas (`20261215120000_reparto.sql`, `20261215130000_reparto_api.sql`), con rama de respaldo en Neon antes de aplicarlas.

## 2. Lo que tienes que hacer tú, en orden

El detalle y los pasos exactos están en `BLOQUEOS.md`.

1. **Encender el reparto en la tienda real.** Pásame nombre, email y teléfono de cada repartidor y la dirección exacta del local, y dime «enciende el reparto en banana's». Hasta entonces la app solo ve la tienda de pruebas.
2. **Probarla en tu móvil.** Instalarla, activar avisos y comprobar que suena y llega la notificación con la app cerrada, el GPS y la voz. Es lo único que no se ha podido probar.
3. **`gh auth login`** en la terminal (o crear tú el repo privado `bananas-reparto`), para subir el código a GitHub.
4. **Dominio `reparto.bananasfresh.es`** (opcional): con él creo la instancia de producción de Clerk y desaparece el aviso «Development mode» al entrar.
5. **Mapa de Google** (opcional): necesita un proyecto de Google Cloud con facturación. La navegación ya funciona con el mapa propio.

## 3. Decisiones importantes que tomé sin preguntarte

Las 71 están en `DECISIONES.md`. Las que más te afectan:

- **«Cobrado» solo apunta.** La app registra en Konpify un cobro que el repartidor ya hizo; no cobra, no devuelve y no toca Stripe. El importe es siempre el total del pedido, sin cobros parciales ni propina.
- **No se puede entregar sin cobrar** un pedido pendiente de pago. Lo impide la app y lo vuelve a impedir Konpify.
- **Privacidad:** el repartidor solo ve nombre, teléfono y dirección cuando acepta el pedido. Al entregar se borran de su móvil, y Konpify deja de servirlos a las 2 horas. Los avisos push no llevan datos del cliente.
- **Sin cobertura, un paso por pedido.** Lo que hace se guarda y se envía solo, pero el siguiente paso de ese pedido espera a la confirmación. Evita dar por entregado algo que Konpify luego rechace; a cambio, en una puerta sin señal puede tocar esperar.
- **Un repartidor nunca se borra, solo se desactiva**, para conservar el historial.
- **Rechazar** solo se puede antes de salir; después es «No entregado». Un pedido no entregado no cambia el pago.
- **Mapa propio en vez de Google.** No creé la clave: el proyecto de Google Cloud que se abre con tu sesión es el de Fidelía y Maps pide facturación. Al abrir esa consola Google creó sola una clave en ese proyecto; la borré en el momento (se puede restaurar 30 días) y no cambié nada más.
- **Clerk en modo desarrollo**, como RutaVoz, hasta tener dominio.
- **Tienda `pruebas-reparto` en producción** para todas las pruebas, con pedidos marcados como de prueba. **No la borres:** sirve para ensayar. Tiene 16 pedidos de prueba y dos repartidores de prueba.
- Se quitaron de la copia de RutaVoz los modos bici y a pie, el lector de etiquetas, las rutas guardadas y el buscador de negocios.

## 4. Pruebas

**Pasadas**

- Konpify: 229 tests, tipos, lint y build; recorrido de la API por HTTP (41 comprobaciones); panel a 1440 y 375 px.
- App: 151 tests (cola sin conexión, copia local, deslizador, cliente de la API, rutas, formato, firma de avisos), tipos y lint.
- **Recorrido final en producción** con dos repartidores de prueba: asignar → el repartidor 1 rechaza («Estoy lejos») → reasignar al 2 → acepta 3 pedidos → ruta de 3 → cambia el orden → inicia la ruta → navegación simulada → cobra con datáfono y entrega → cobra en efectivo (paga con 20 €, cambio 12,50 €) y entrega → «No entregado: no contesta» → resumen: 2 entregas, 7,50 € en efectivo, 7,50 € con datáfono, 1 sin entregar. Konpify coincide en los tres pedidos.
- **Sin conexión**, en local y en producción: aceptar, cobrar y entregar quedan en cola, sobreviven a cerrar la app y salen una sola vez al volver la red.
- **Seguridad:** un repartidor no ve ni puede tocar las entregas de otro (403); sin sesión no hay datos (401); sin la clave o sin el token, Konpify responde 401; antes de aceptar solo llegan código postal y ciudad; ninguna clave secreta en los archivos que descarga el navegador ni en git; la caducidad de 2 horas está cubierta por un test de base de datos (en producción los pedidos cerrados aún no tenían 2 horas).
- Tras cada despliegue, la web de banana's y su catálogo siguieron respondiendo. No se creó ningún pedido en la tienda real.

**Un fallo encontrado y corregido en la prueba final:** con la navegación en marcha, la pantalla de «¡Pedido entregado!» no se cerraba. El pedido sí quedaba entregado. Corregido, publicado y repetido el recorrido.

**No se pudo probar**

- Nada en un móvil real: instalación, notificación con la app cerrada (sobre todo en iPhone), sonido, vibración, voz, GPS en la calle, pantalla encendida y avisos de radar en marcha.
- Arrastrar paradas con el dedo (se probó con las flechas).
- La página de seguimiento del cliente con estos pedidos (no enseña los de la tienda de pruebas); el cambio de paso del pedido sí se comprobó en Konpify.
- El mapa de Google.

## 5. Propuestas para la versión 2

1. Ver al repartidor en un mapa desde Konpify y en la página de seguimiento del cliente.
2. Foto o firma como prueba de entrega.
3. Tiempos y estadísticas por repartidor, y liquidación del efectivo al final del turno.
4. Aviso automático por WhatsApp al cliente cuando el pedido sale.
5. App nativa con la navegación oficial de Google (tiene coste por destino).

Y dos que han salido del trabajo:

6. Permitir encadenar llegar, cobrar y entregar sin cobertura, si en la calle resulta que esperar molesta.
7. Pruebas automáticas de extremo a extremo en el repositorio, para no repetir el recorrido a mano en cada cambio.
