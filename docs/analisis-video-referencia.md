# Análisis del vídeo de referencia (5 de diciembre de 2026)

Grabación de pantalla de 2 min 47 s (392×850) de la app de rutas de referencia.
Se extrajo un fotograma por cada cambio de pantalla (210 cambios, agrupados en 59 pantallas
distintas) y se revisaron todos. Cada función indica el segundo del vídeo donde se ve.

Estado en RutaVoz: ✅ ya lo tiene · 🟡 en parte · ❌ falta.

## 1. Mapa principal (0 s – 21 s)
| Función | Dónde | RutaVoz |
|---|---|---|
| Mapa con paradas numeradas y la ruta dibujada | 0 s | ✅ |
| Capa satélite (aviso «Satélite desactivado») | 16 – 17 s | ❌ |
| Botón «Ruta completa» / «Siguiente parada» (encuadre del mapa) | 19 – 20 s | 🟡 (solo en la navegación) |
| Botón para empezar a conducir a la siguiente parada | todo el vídeo | ✅ |
| Resumen arriba de la lista: «Finaliza a las 14:24 · 1 parada · 4,5 millas» | 0 s | 🟡 |
| Lista: hora prevista, número, dirección, **nota** debajo (p. ej. «AZUL», «DROP CUADRADO») | 0 s, 14 s | 🟡 (sin notas) |
| Etiqueta «ID 34» con ✓ cuando está hecha | 14 s | 🟡 |
| Punto final con bandera | 0 s | ✅ |
| «Marcar la ruta como completada» | 0 s | ❌ |

## 2. Ficha de una parada (9 – 13 s)
| Función | Dónde | RutaVoz |
|---|---|---|
| Navegar · Fallida · Entregada | 9 s | ✅ |
| Agregar notas | 9 s | ❌ → **se añade ahora** |
| ID con el orden original («Originally 34th») | 9 s | ❌ |
| Editar, duplicar y eliminar parada | 11 s | 🟡 (solo eliminar) |

## 3. Menú y rutas por fecha (21 – 33 s)
| Función | Dónde | RutaVoz |
|---|---|---|
| Cuenta de usuario y plan | 21 s | ❌ → **login con Clerk, se añade ahora** |
| Rutas guardadas por día («Hoy», «A comienzos de esta semana») | 21 s | ❌ |
| Crear ruta: nombre opcional, fecha (hoy, mañana, elegir) | 26 – 30 s | ❌ |
| «Elige paradas pasadas para trasladar» / «Copiar paradas de una ruta anterior» | 26 s, 33 s | ❌ |

## 4. Añadir paradas (35 – 66 s)
| Función | Dónde | RutaVoz |
|---|---|---|
| Buscador con tres botones: **Mapa**, **Escanear**, **Voz** | 36 s | 🟡 (escanear y voz sí; elegir en el mapa no) |
| Sugerencias mientras se escribe | 52 s | ✅ |
| «Seleccionar en el mapa» | 52 s | ❌ |
| **Tras añadir, se abre la ficha de la parada** con: | 60 – 64 s | ❌ → **se añade ahora** |
| · 8 colores para marcar la parada (color de la caja) | 60 s | → se añade |
| · Notas (con dictado y foto) | 60 s, 89 s | → se añade (notas con dictado) |
| · Tipo: Entrega / Recolección | 60 s | → se añade |
| · Paquetes − 1 + | 60 s | → se añade |
| · Orden: Primera / Auto / Última | 60 s | ❌ |
| · Hora de llegada (ventana) | 60 s | ❌ |
| · Tiempo estimado en la parada (1 min) | 60 s | ❌ |
| · Localizador (dónde está el paquete en la furgoneta) | 60 s | ❌ |
| · Cambiar dirección / Duplicar / Eliminar | 60 s | 🟡 |

## 5. Configurar y optimizar (65 – 125 s)
| Función | Dónde | RutaVoz |
|---|---|---|
| Empezar desde la ubicación actual | 65 s | ✅ |
| Viaje de ida y vuelta | 65 s | ✅ |
| Hora de inicio («Inicia ahora mismo») y de fin | 108 s | 🟡 (hay hora de salida) |
| Descanso: ventana (08:00 – 15:00) y duración (30 min) | 125 s | ❌ |
| «Guardar como predeterminado» | 108 s | ❌ |
| Optimizar con pantalla «Analizando tus paradas…» | 98 s | ✅ |
| Resultado: «0,2 millas, 1 min ahorrados» con Ajustar / Confirmar | 103 s | 🟡 |
| Compartir ruta en tiempo real | 124 s | ❌ |
| Cargar vehículo (orden de carga) | 124 s | ❌ |

## 6. Navegación (127 – 146 s)
| Función | Dónde | RutaVoz |
|---|---|---|
| Cartel con la calle y la distancia | 133 s | ✅ |
| Velocímetro, avisar de un peligro, ajustes, brújula | 133 s | ❌ (no hacen falta para repartir) |
| Abajo: parada, ID y nota, con Fallida / Entregada | 133 s | 🟡 (sin nota) |
| Aviso «Parada 1 marcada como entregada · Deshacer» | 146 s | 🟡 (deshacer está en la lista) |
| Punto de llegada: Navegar / Ruta finalizada | 146 s | ✅ |
| Modo oscuro de noche | 98 s en adelante | ❌ |

## 7. Fin de la ruta (149 – 166 s)
| Función | Dónde | RutaVoz |
|---|---|---|
| «¡Ruta finalizada!» con confeti y «Todas realizadas» | 163 s | ✅ (resumen de entregadas y no entregadas) |
| «Copiar paradas en una nueva ruta» / «Crear nueva ruta» | 165 s | ❌ |

## Lo que RutaVoz ya hace y la app del vídeo no muestra
- Mapa y cálculo de rutas propios, **sin conexión** (la del vídeo usa Google).
- Varias entregas en la misma calle como una sola parada, con lado de la calle por pares/impares.
- Escaneo de la etiqueta dentro del móvil, sin enviar la foto a ningún sitio.

## Propuesta de orden para lo que falta
1. **Ahora:** ficha de la parada al añadirla (notas, color, empresa, tipo, paquetes), notas visibles en la lista y en la navegación, y login con Clerk.
2. Rutas guardadas por fecha y «copiar paradas a una ruta nueva» (necesita guardar en la nube por usuario, lo que el login hace posible).
3. Orden Primera/Última, ventana de hora de llegada y tiempo por parada en el optimizador.
4. Elegir una parada en el mapa, duplicar y cambiar dirección.
5. Descanso, modo oscuro y capa satélite.
6. Compartir la ruta en tiempo real y orden de carga del vehículo.
