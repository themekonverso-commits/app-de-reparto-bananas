# banana's Reparto · Lo que solo puedes hacer tú

Ninguno de estos puntos para el trabajo: cada uno tiene una alternativa que ya se usa mientras tanto.

## 1. Iniciar sesión en GitHub desde la terminal (hace falta ya: fase 4)

`gh` no tiene sesión en esta Mac, así que no puedo crear el repositorio `bananas-reparto`.

Opción A (la rápida): abre una terminal y ejecuta

```bash
gh auth login
```

Elige GitHub.com → HTTPS → «Login with a web browser» y entra con la cuenta `themekonverso-commits`.

Opción B: crea tú el repositorio privado `bananas-reparto` en https://github.com/new (sin README) y dímelo.

**Mientras tanto:** la app vive en un repositorio local sin remoto; los commits se hacen igual.

## 2. Datos de los repartidores

- [ ] Nombre, teléfono y email de cada repartidor.

**Mientras tanto:** repartidores de prueba en la tienda `pruebas-reparto`.

## 3. Google Maps (solo si pide facturación)

Si al crear la clave Google Cloud pide activar la facturación o aceptar condiciones de pago, tendrás que hacerlo tú: yo nunca escribo datos de tarjeta. Los pasos exactos se apuntarán aquí en la fase 7 si llega el caso.

**Mientras tanto:** el mapa propio de RutaVoz.

## 4. Dominio `reparto.bananasfresh.es`

- [ ] Registros DNS en IONOS (los valores exactos se apuntarán aquí en la fase 4, cuando Vercel y Clerk los den).

**Mientras tanto:** `bananas-reparto.vercel.app` y la instancia de desarrollo de Clerk.

## 5. Probar en tu móvil

- [ ] Instalar la app en la pantalla de inicio, aceptar las notificaciones y hacer un reparto de prueba en la calle.

**Mientras tanto:** simulación en el navegador.
