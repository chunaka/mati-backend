# Spec 01 · Requisitos — Pedidos transaccionales

Estado: **APROBADO (2026-12-01)**.

## 1. Diagnóstico (estado actual)

| Tema                        | Hoy                                                                                                                   | Problema frente a la crítica                                                 |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Persistencia                | Usuarios, sesiones y pedidos en `data/usuarios.json` del servidor Next.                                               | No hay base de datos ni backend en el flujo de compra.                       |
| Backend NestJS + PostgreSQL | Solo IoT (usuarios, materas, telemetría). `lib/api.js` del front existe pero **nadie lo usa**.                        | El "backend transaccional" no existe para comercio.                          |
| Productos                   | Estáticos en `lib/contenido.js`, cupos calculados en memoria.                                                         | Sin inventario/cupo persistido ni bloqueo atómico.                           |
| Estados del pedido          | `pagado`, `rechazado`, `cancelado`. La línea de tiempo (Pagado → En preparación → Enviado → Entregado) es decorativa. | No hay ciclo creado → confirmado → en despacho → entregado.                  |
| Roles                       | `rol` es texto de marketing ("Familia con Niños").                                                                    | No hay administrador/operador.                                               |
| Notificaciones              | Ninguna.                                                                                                              | El cliente no se entera de qué pasó con su pedido.                           |
| Validación backend          | Sin DTOs ni pipes; endpoints sin guard.                                                                               | No hay validación formal del comprador en el servidor que registra la orden. |

**Se conserva:** landing, simulador de matera, catálogo, carrito en `localStorage`, formulario de checkout y sus validaciones (Luhn, celular, etc.), pago simulado.

## 2. Alcance

**Dentro:** compra de punta a punta persistida en PostgreSQL vía NestJS, estados y trazabilidad, notificaciones, rol administrador, panel de operación.

**Fuera (para evitar sobreingeniería):** pasarela de pago real (sigue simulada y se documenta así), colas/outbox/microservicios, facturación electrónica, multi-bodega, cálculo de envío por ciudad, migrar plantas/materas IoT (siguen como están).

## 3. Actores

- **Cliente**: compra, sigue su pedido, cancela y confirma la recepción.
- **Administrador (operador)**: ve todos los pedidos y los mueve por el flujo operativo.
- **Sistema**: valida, reserva el cupo, simula el pago, registra el historial y emite notificaciones.

## 4. Requisitos funcionales (con criterios de aceptación)

### RF-1 Cuentas y roles
- RF-1.1 El registro, el login y la sesión se hacen contra el backend (tabla `usuarios` en PostgreSQL). El front guarda el JWT en una cookie httpOnly.
- RF-1.2 Todo usuario tiene `rol ∈ {CLIENTE, ADMIN}`. Por defecto es `CLIENTE`.
- RF-1.3 El seed crea un administrador y las cuentas demo existentes. La pantalla de ingreso ofrece "Entrar como administrador (demo)".
- RF-1.4 Un CLIENTE que llama a un endpoint de administración recibe **403**. Sin token recibe **401**.

### RF-2 Catálogo persistido
- RF-2.1 Los productos (`mati-premium`, `mati-estandar`, `mati-sensor`, `sonda-ph`) viven en la tabla `productos` con precio, precio de preventa y **stock** (el cupo de preventa; `null` significa ilimitado).
- RF-2.2 `GET /api/productos` devuelve el catálogo con el stock disponible. La tienda lo muestra.

### RF-3 Crear pedido (transacción)
- RF-3.1 `POST /api/pedidos` (cliente autenticado) recibe las líneas `{productoId, cantidad}`, los datos del comprador/envío y el medio de pago.
- RF-3.2 El backend **valida** (rechaza con 400 y mensajes en español):
  - nombre ≥ 3 caracteres; celular colombiano `^3\d{9}$`; correo válido; documento (CC) de 6 a 10 dígitos; departamento, ciudad ≥ 3 y dirección ≥ 6;
  - cantidad entera de 1 a `maxPorProducto` y productos existentes.
  - pago: tarjeta (Luhn, vencimiento futuro, CVV), PSE (banco de la lista) o Nequi (celular).
- RF-3.3 **Los precios y totales los calcula el servidor.** Lo que mande el cliente se ignora.
- RF-3.4 En **una sola transacción de BD** se hace todo lo siguiente: descontar el stock (falla todo si no alcanza: 409 "Sin cupo"), crear el pedido en `CREADO` con sus ítems, registrar el pago y escribir el historial y la notificación.
- RF-3.5 Luego se simula el pago:
  - Si se aprueba, el pedido pasa a `CONFIRMADO`.
  - Si se rechaza, pasa a `CANCELADO` con el motivo "Pago rechazado" y **se devuelve el stock**.
  - En ambos casos queda en el historial.
- RF-3.6 Del medio de pago solo se guardan el método, la referencia `PAY-…` y los últimos 4 dígitos. Nunca el número completo ni el CVV.
- RF-3.7 El código del pedido es legible (`MT-XXXXXX`) y único.

### RF-4 Estados y transiciones (máquina de estados)

```
CREADO ──pago aprobado──▶ CONFIRMADO ──admin──▶ EN_DESPACHO ──admin o cliente──▶ ENTREGADO
  │                          │
  └──pago rechazado──▶ CANCELADO ◀──cliente o admin──┘
```

| Desde | Hacia | Quién | Efecto |
|---|---|---|---|
| CREADO | CONFIRMADO | Sistema (pago aprobado) | — |
| CREADO | CANCELADO | Sistema (pago rechazado) | Devuelve el stock |
| CONFIRMADO | EN_DESPACHO | Admin | Datos de despacho obligatorios: transportadora y n.º de guía |
| CONFIRMADO | CANCELADO | Cliente o admin | Devuelve el stock y registra un reembolso simulado |
| EN_DESPACHO | ENTREGADO | Admin, o el cliente con "Confirmar que lo recibí" | Cierra el pedido |

- RF-4.1 Cualquier transición que no esté en la tabla responde **409** y no modifica nada.
- RF-4.2 Cada transición escribe en `historial_pedido` quién la hizo (`usuarioId` y rol), el estado anterior, el nuevo, una nota y la fecha. Todo en la misma transacción que el cambio de estado.

### RF-5 Seguimiento del cliente
- RF-5.1 `/pedidos` lista los pedidos del cliente con su estado actual.
- RF-5.2 `/pedidos/[id]` muestra:
  - una línea de tiempo **real**, construida desde el historial, con fechas y quién hizo cada paso;
  - productos, totales, pago y envío;
  - la guía de despacho, si existe;
  - los botones válidos según el estado: Cancelar o Confirmar recepción.
- RF-5.3 Un cliente solo puede ver sus propios pedidos. Si pide uno ajeno recibe 404.

### RF-6 Notificaciones
- RF-6.1 Cada cambio de estado crea una `Notificacion` para el cliente dueño del pedido, en la misma transacción.
- RF-6.2 Cada pedido nuevo confirmado crea una notificación para los administradores.
- RF-6.3 La barra de navegación muestra una campana con el contador de notificaciones no leídas. `/notificaciones` las lista y permite marcarlas como leídas.
- RF-6.4 Cada notificación también se envía por correo (nodemailer) si existen las variables `SMTP_*`. Si no existen, se registra en el log. Si el envío falla, no se revierte nada.

### RF-7 Panel de operación (administrador)
- RF-7.1 `/admin/pedidos` muestra:
  - una tabla con todos los pedidos (código, cliente, fecha, total, estado);
  - un filtro por estado;
  - contadores por estado (bandeja de trabajo).
- RF-7.2 `/admin/pedidos/[id]` muestra el detalle completo, el historial y los botones de las transiciones permitidas para el admin. El despacho pide la transportadora y la guía.
- RF-7.3 Las rutas `/admin/*` redirigen a `/ingresar` sin sesión y muestran 403 a un cliente.

### RF-8 Workflow operativo documentado
- RF-8.1 Un documento `docs/workflow-operativo.md` explica:
  - el procedimiento desde que entra un pedido hasta que se cierra;
  - quién hace cada paso;
  - los SLA sugeridos;
  - qué hacer ante una cancelación o un rechazo.

## 5. Requisitos no funcionales
- RNF-1 Las operaciones que tocan stock o estado usan `prisma.$transaction`. El descuento de stock es condicional (`stock >= cantidad`) para evitar sobreventa con compras concurrentes.
- RNF-2 La BD se versiona con **migraciones Prisma** (`prisma migrate`) y el contenedor aplica `migrate deploy` al arrancar.
- RNF-3 Hay validación en el backend con un `ValidationPipe` global. Los mensajes van en español.
- RNF-4 Hay pruebas unitarias enfocadas (Vitest) para la máquina de estados, la creación del pedido (stock insuficiente, rechazo de pago, totales) y el guard de roles. Se mantienen los tests del front.
- RNF-5 El JWT se firma con `JWT_SECRET` obligatorio, sin valor por defecto, e incluye `rol`.
- RNF-6 La demo debe poder recorrerse completa en menos de 3 minutos:
  1. el cliente compra;
  2. el admin despacha;
  3. el cliente confirma la recepción;
  4. se ven las notificaciones de ambos lados.

### RF-9 Conservación de cuentas existentes
- RF-9.1 Un script `npm run importar:json -- <ruta a usuarios.json>` copia a PostgreSQL los usuarios y pedidos del JSON del front. Conserva el mismo `id` de usuario, de modo que las plantas siguen asociadas a su dueño.
- RF-9.2 Las contraseñas se importan con su hash scrypt original (prefijo `scrypt:`). Al primer login exitoso se vuelven a cifrar con bcrypt. Nadie tiene que cambiar su contraseña.
- RF-9.3 Los pedidos antiguos se mapean así: `pagado` pasa a `CONFIRMADO` y `rechazado`/`cancelado` pasan a `CANCELADO`, con su historial. El script es idempotente (upsert) y no descuenta stock.

## 6. Decisiones (2026-12-01)
- **P1 Correo:** dentro de la app (obligatorio) y por correo con SMTP opcional (RF-6.4).
- **P2 Rol:** un solo rol `ADMIN`, que también opera.
- **P3 Datos actuales:** se conservan mediante la importación (RF-9).
- **P4 Validación:** `class-validator` + `class-transformer` con `ValidationPipe`, el estándar de NestJS.
