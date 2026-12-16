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

## Variables de entorno

| Variable | Para qué |
| --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | App de Clerk `bananas-reparto` |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL`, `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | `/sign-in` y `/sign-up` |
| `KONPIFY_API_URL` | `https://konpify.vercel.app` |
| `KONPIFY_CLAVE_REPARTO` | Clave «App de reparto» de la tienda (secreta) |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`, `NEXT_PUBLIC_GOOGLE_MAP_ID` | Opcionales. Sin ellas se usa el mapa propio |

Hoy la clave es la de la tienda de pruebas `pruebas-reparto`. Para pasar a la tienda real: crear una clave «App de reparto» en la tienda banana's, guardar en ella los datos de Clerk y cambiar la variable en Vercel.

## Pruebas

```bash
npm test            # Vitest
npx tsc --noEmit
npx eslint src
```

No lances `npm run build` con el servidor de desarrollo encendido: comparten `.next`.

Usuarios de prueba (instancia de desarrollo de Clerk): `reparto1+clerk_test@example.com` y `reparto2+clerk_test@example.com`, dados de alta como repartidores en `pruebas-reparto`. El código de verificación de los emails `+clerk_test` es siempre 424242.

## Qué viene de RutaVoz y qué se quitó

Se conservan el motor de rutas, el mapa sin conexión, las direcciones del Catastro, los radares, la voz y la simulación de ruta. Se quitaron el lector de etiquetas (OCR), las rutas guardadas, la edición manual de paradas, el buscador de negocios y los modos bici y a pie. Los mapas se generan igual que en RutaVoz (`scripts/build-*.ts`).
