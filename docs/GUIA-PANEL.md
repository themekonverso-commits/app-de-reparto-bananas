# banana's Reparto · Guía del panel (Konpify)

Cómo dar de alta repartidores y repartir pedidos desde https://konpify.vercel.app.

## 1. Dar de alta un repartidor

1. Entra en Konpify con la tienda **banana's** abierta.
2. **Configuración › Repartidores › Añadir repartidor.**
3. Rellena **Nombre**, **Email con el que entra en la app**, **Teléfono** (opcional) y **Vehículo**.
4. Guarda y pásale al repartidor la `GUIA-REPARTIDOR.md`.

El email es la llave: el repartidor tiene que entrar en la app **con ese mismo email**. Hasta que entre por primera vez verás «Aún no ha entrado en la app».

Para que un repartidor deje de recibir pedidos, márcalo como **Desactivado**. No hace falta borrarlo.

## 2. Pago a los repartidores

En **Configuración › Repartidores › Pago a los repartidores** fijas lo que gana cada repartidor por pedido **entregado** (hoy, 2,99 €). Se guarda en cada entrega al hacerla: si lo cambias, lo ya ganado no cambia. Los «No entregado» no se pagan. No tiene que ver con lo que paga el cliente por el envío.

En la lista de repartidores ves lo que ha ganado cada uno en los últimos 30 días. El repartidor lo ve en su app, en **Ganancias**.

## 3. Ajustes de reparto (una sola vez)

En la misma pantalla, **Ajustes de reparto** (solo el dueño de la tienda):

- **Marcar el pedido como «Listo»:** cuando el repartidor acepta, o cuando lo recoge en el local.
- **Punto de salida de las rutas:** el nombre y las coordenadas del local. Las rutas se calculan desde ahí cuando el repartidor no tiene GPS.
- **Cuentas de la app de reparto (Clerk):** emisor, dirección del JWKS y direcciones de la app. Son datos técnicos que conectan la app con la tienda; no los cambies sin motivo.

## 4. Asignar un pedido

**Desde el pedido:** abre el pedido › tarjeta **Repartidor** › **Asignar repartidor** › elige. Verás «Repartidor asignado: le llega el aviso a su app».

**Varios a la vez:** en **Pedidos**, marca los pedidos › **Repartidor…** › elige el repartidor.

En la lista de pedidos hay una columna **Repartidor** y un filtro (**Repartidor: todos**, uno concreto o **Sin repartidor**).

## 5. Seguir el reparto

En la tarjeta **Repartidor** del pedido y en su cronología ves cada paso: asignado, aceptado, en camino, en la puerta, cobrado (efectivo o datáfono) y entregado. El paso de **Entrega** y el **estado del pago** del pedido cambian solos, y el cliente lo ve en su página de seguimiento.

- **Si el repartidor rechaza** el pedido, aparece en rojo con el motivo y suena un aviso. Usa **Asignar a otro repartidor**.
- **Si no se entrega**, aparece «No entregado» con el motivo. El pago se queda como estaba. Decide con el cliente y vuelve a asignarlo si toca.
- **Cambiar de repartidor** a mitad: tarjeta Repartidor › **Cambiar de repartidor**. Al anterior le desaparece el pedido.

## 6. El dinero

«Cobrado en efectivo» y «Cobrado con datáfono» **solo apuntan** en Konpify un cobro que el repartidor ya ha hecho. La app no cobra, no devuelve y no toca Stripe. Al final del turno, el repartidor ve en su app cuánto efectivo lleva: cuádralo con los pedidos del día.

## 7. Con Claude (MCP de Konpify)

También puedes pedirlo por chat: «¿qué repartidores hay?», «¿qué entregas están en curso?», «asigna el pedido #1234 a Juan», «quítale el pedido #1234». Las herramientas son `listar_repartidores`, `ver_entregas_en_curso`, `asignar_repartidor` y `desasignar_repartidor`.

## 8. Tienda de pruebas

Existe una tienda aparte, **pruebas-reparto**, con dos repartidores de prueba y pedidos marcados como de prueba. Sirve para ensayar sin tocar banana's. No la borres.
