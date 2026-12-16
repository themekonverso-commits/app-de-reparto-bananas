# banana's Reparto · Lo que solo puedes hacer tú

Ninguno de estos puntos para el trabajo: cada uno tiene una alternativa que ya se usa mientras tanto.

## 1. Iniciar sesión en GitHub desde la terminal (la app ya funciona sin esto; sirve para subir el repo a GitHub)

`gh` no tiene sesión en esta Mac, así que no puedo crear el repositorio `bananas-reparto`.

Opción A (la rápida): abre una terminal y ejecuta

```bash
gh auth login
```

Elige GitHub.com → HTTPS → «Login with a web browser» y entra con la cuenta `themekonverso-commits`.

Opción B: crea tú el repositorio privado `bananas-reparto` en https://github.com/new (sin README) y dímelo.

**Mientras tanto:** la app vive en un repositorio local sin remoto; los commits se hacen igual.

## 2. Encender el reparto en la tienda real de banana's (lo más importante)

Hoy la app está conectada a la tienda de pruebas `pruebas-reparto`. No he tocado la tienda real: no tiene repartidores ni ajustes de reparto. Para empezar a repartir de verdad:

1. Pásame de cada repartidor: **nombre, email y teléfono** (el email es con el que entrará en la app).
2. Dime **«enciende el reparto en banana's»**. Con eso hago, en este orden:
   - doy de alta a los repartidores en Konpify › Configuración › Repartidores (también puedes hacerlo tú, ver `GUIA-PANEL.md`);
   - guardo en la tienda banana's los ajustes de reparto (punto de salida: el local de San Pablo; dime la dirección exacta) y los datos de la app;
   - creo la clave «App de reparto» de banana's y el aviso (webhook) hacia la app;
   - cambio en Vercel las dos variables (`KONPIFY_CLAVE_REPARTO` y `KONPIFY_WEBHOOK_SECRET`) y publico.
3. Hacemos un pedido real de prueba entre los dos antes de dárselo a los repartidores.

**Mientras tanto:** todo funciona con la tienda de pruebas y dos repartidores de prueba.

## 3. Mapa de Google en la navegación (opcional)

La navegación funciona con el mapa propio (el de RutaVoz sin Google: gira con el rumbo y va sin conexión). Para tener además el mapa de Google hace falta una clave que no he creado, por dos motivos:

- Tu sesión de Google Cloud abre por defecto el proyecto **fidelia** (el de Google Wallet de Fidelía). No voy a crear claves ahí. No vi el proyecto donde está la clave de RutaVoz.
- Maps JavaScript API exige una cuenta de facturación activa en el proyecto.

Si lo quieres:

1. Dime en qué proyecto de Google Cloud está la clave de RutaVoz (o crea uno «bananas-reparto» con facturación).
2. Crea una clave restringida a los sitios `https://bananas-reparto.vercel.app/*`, `https://reparto.bananasfresh.es/*` y `http://localhost:3096/*`, y solo a «Maps JavaScript API». Crea también un Map ID de tipo vectorial.
3. Pásame la clave y el Map ID (son públicos, van en el navegador) y los pongo en Vercel como `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` y `NEXT_PUBLIC_GOOGLE_MAP_ID`. El código ya los usa si existen.

## 4. Dominio `reparto.bananasfresh.es`

La app ya está publicada en https://bananas-reparto.vercel.app con Clerk en modo desarrollo (se ve el aviso «Development mode» al entrar). Para quitarlo hace falta un dominio propio:

1. Dime si el DNS de `bananasfresh.es` está en Cloudflare, GoDaddy u otro, o crea tú un CNAME `reparto` → `cname.vercel-dns.com`.
2. Con el dominio activo, creo la instancia de producción de Clerk (pide 5 registros DNS más) y cambio las claves en Vercel.

Mientras tanto se puede usar tal cual: funciona igual.

## 5. Probar en tu móvil

Hay cosas que solo se pueden comprobar con un teléfono de verdad:

1. Abre https://bananas-reparto.vercel.app en el móvil. En iPhone: Compartir › «Añadir a pantalla de inicio» y ábrela desde el icono. En Android: menú › «Instalar aplicación».
2. Para probar sin tocar la tienda real necesito tu email dado de alta como repartidor en la tienda `pruebas-reparto` (dímelo y lo añado), o entra con `reparto2+clerk_test@example.com` y el código 424242.
3. Pulsa «Activar avisos» y acepta el permiso.
4. Dime «asigna uno»: te asigno un pedido de prueba y miramos si **suena y llega el aviso con la app cerrada**.

Sin comprobar hasta entonces: el aviso push, el sonido, la vibración real, el uso sin conexión y el GPS.
