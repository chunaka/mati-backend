# Spec 02 · Diseño — Pedidos transaccionales

Estado: **APROBADO (2026-12-01)**.

## 1. Arquitectura

```
Navegador ──▶ Next.js (server actions, cookie httpOnly con JWT) ──fetch /api──▶ NestJS ──Prisma──▶ PostgreSQL
```

- **NestJS es la fuente de verdad.** Se encarga de usuarios, productos, pedidos, historial y notificaciones.
- **Next deja de persistir** usuarios, sesiones y pedidos. Las server actions solo llaman al backend con el JWT de la cookie. Ya existe el rewrite `/api` y `lib/api.js`, que se reutiliza.
- Plantas/IoT: no se tocan, salvo que dejan de leer el usuario del JSON y lo leen de la sesión del backend.

## 2. Modelo de datos (Prisma, cambios)

```prisma
enum Rol { CLIENTE ADMIN }
enum EstadoPedido { CREADO CONFIRMADO EN_DESPACHO ENTREGADO CANCELADO }

model Usuario {            // existente
  // ...
  rol         Rol     @default(CLIENTE)   // antes String libre
  perfilDemo  String?                     // antes "rol" con texto de marketing
  pedidos        Pedido[]
  notificaciones Notificacion[]
}

model Producto {
  id             String  @id            // 'mati-premium', etc.
  nombre         String
  precio         Int                    // COP
  precioPreventa Int?
  stock          Int?                   // null = ilimitado
  activo         Boolean @default(true)
  @@map("productos")
}

model Pedido {
  id            String       @id @default(uuid())
  codigo        String       @unique     // MT-XXXXXX
  usuarioId     String
  estado        EstadoPedido @default(CREADO)
  subtotal      Int
  envio         Int
  total         Int
  // comprador / envío (copia al momento de comprar)
  nombre String; documento String; correo String; celular String
  departamento String; ciudad String; direccion String; notas String?
  // pago simulado
  metodoPago String; referenciaPago String?; ultimos4 String?
  // despacho
  transportadora String?; guia String?
  creadoEn DateTime @default(now()); actualizadoEn DateTime @updatedAt
  items     ItemPedido[]
  historial HistorialPedido[]
  @@index([estado, creadoEn])
  @@map("pedidos")
}

model ItemPedido {          // precio congelado al comprar
  id String @id @default(uuid())
  pedidoId String; productoId String
  nombre String; precioUnitario Int; cantidad Int
  @@map("items_pedido")
}

model HistorialPedido {
  id String @id @default(uuid())
  pedidoId String
  desde EstadoPedido?; hacia EstadoPedido
  actorId String?; actorRol String   // 'SISTEMA' | 'CLIENTE' | 'ADMIN'
  nota String?
  creadoEn DateTime @default(now())
  @@map("historial_pedido")
}

model Notificacion {
  id String @id @default(uuid())
  usuarioId String; pedidoId String?
  titulo String; mensaje String
  leida Boolean @default(false)
  creadoEn DateTime @default(now())
  @@index([usuarioId, leida])
  @@map("notificaciones")
}
```

Se crea la migración inicial `prisma migrate dev --name pedidos` (hasta hoy no había carpeta `migrations`). El seed pasa de `deleteMany` total a `upsert` de productos, admin y demos.

**Importación (RF-9):** `prisma/importar-json.js` lee el JSON del front y hace `upsert` de los usuarios (conserva el `id`; guarda el hash como `scrypt:<sal>:<hash>`) y de los pedidos. `AuthService.login` reconoce el prefijo `scrypt:`, verifica con `crypto.scryptSync` y vuelve a cifrar con bcrypt.

## 3. Backend (NestJS) — módulos nuevos

```
src/
  auth/        + jwt.guard.ts, roles.guard.ts, roles.decorator.ts, usuario.decorator.ts
  productos/   productos.module|controller|service.ts
  pedidos/     pedidos.module|controller|service.ts, estados.ts, pago-simulado.ts, dto/*.ts
  notificaciones/ notificaciones.module|controller|service.ts
```

- **Guards propios y pequeños** (sin passport, que ya está instalado pero no se usa y se retira):
  - `JwtGuard` verifica el token y pone `req.usuario = {id, rol}`.
  - `RolesGuard` lee `@Roles('ADMIN')`.
- **`estados.ts`**: una tabla `TRANSICIONES` (desde → hacia → quién puede) y una función pura `puedeTransicionar(desde, hacia, actorRol)`. La probamos aislada.
- **`pago-simulado.ts`**: se mueve desde `lib/tienda.js`. Conserva la regla de la tarjeta de prueba rechazada.
- **`PedidosService.crear(usuario, dto)`**, en un solo `prisma.$transaction(async tx => …)`:
  1. carga los productos y calcula los totales en el servidor;
  2. por cada línea con stock, ejecuta `tx.producto.updateMany({where:{id, stock:{gte:cant}}, data:{stock:{decrement:cant}}})`. Si `count===0`, lanza 409;
  3. crea el pedido en `CREADO`, sus ítems y la entrada de historial (SISTEMA, "Pedido creado");
  4. simula el pago. Si se aprueba, pasa a `CONFIRMADO`. Si se rechaza, pasa a `CANCELADO` y devuelve el stock. En ambos casos escribe el historial;
  5. crea las notificaciones (cliente y, si se confirmó, cada admin).
- **`PedidosService.transicionar(actor, pedidoId, hacia, datos?)`**, también en una transacción:
  1. valida la transición con `puedeTransicionar` y que el actor sea el dueño o un admin;
  2. ejecuta el `update` condicionado al estado actual (`where:{id, estado: desde}`) para evitar carreras;
  3. escribe el historial y la notificación;
  4. si el pedido se cancela, devuelve el stock.
- **Notificaciones por correo (RF-6.4)**: `NotificacionesService.crear()` persiste la notificación y, después del commit, llama a `enviarCorreo()` con nodemailer si existe `SMTP_HOST`. Si no existe, escribe en el log. Si el correo falla, el pedido no se revierte.

### Endpoints (todos bajo `/api`)

| Método | Ruta | Guard | Descripción |
|---|---|---|---|
| POST | /auth/registro, /auth/login, /auth/demo/:tipo | — | Existentes. El JWT ahora incluye `rol`. |
| GET | /auth/perfil | Jwt | Existente, pasa a usar el guard. |
| GET | /productos | — | Catálogo con stock |
| POST | /pedidos | Jwt | Crear pedido (RF-3) |
| GET | /pedidos/mios | Jwt | Pedidos del cliente |
| GET | /pedidos/:id | Jwt | Dueño o admin (si no, 404) |
| POST | /pedidos/:id/cancelar | Jwt | Cliente dueño o admin |
| POST | /pedidos/:id/recibido | Jwt | Cliente dueño (EN_DESPACHO → ENTREGADO) |
| GET | /admin/pedidos?estado= | Jwt+ADMIN | Bandeja con contadores por estado |
| POST | /admin/pedidos/:id/estado | Jwt+ADMIN | `{hacia, transportadora?, guia?, nota?}` |
| GET | /notificaciones | Jwt | Lista con el conteo de no leídas |
| POST | /notificaciones/:id/leida, /notificaciones/leidas | Jwt | Marcar una o todas como leídas |

Validación: `ValidationPipe({whitelist:true, forbidNonWhitelisted:true, transform:true})` global, con DTOs `CrearPedidoDto`, `CompradorDto`, `PagoDto`, `LineaDto` y `CambiarEstadoDto`.

## 4. Frontend (Next.js) — cambios

| Archivo | Cambio |
|---|---|
| `lib/api.js` | Cliente único `api(ruta, {token, ...})` que lanza un error con el mensaje del backend. |
| `lib/sesion.js` | La cookie `mati_sesion` guarda el JWT. Expone `usuarioActual()` (vía `/auth/perfil`) y `exigirAdmin()`. |
| `lib/usuarios.js`, `lib/pedidos.js` | Se eliminan la lógica de usuarios y pedidos sobre el JSON. `usuarios.js` queda solo con lo que usan las plantas. |
| `app/acciones.js` | `registrar`, `ingresar`, `entrarDemo`, `pagar`, `cancelar` pasan a llamar al backend. Se añaden `confirmarRecibido`, `cambiarEstado` (admin) y `marcarLeidas`. |
| `components/Checkout.js` | Añade los campos correo (precargado de la cuenta), documento y departamento. Las validaciones del cliente se mantienen como ayuda; manda el servidor. |
| `components/Tienda.js` | El stock y los precios vienen de `GET /productos`. |
| `app/(app)/pedidos/[id]/page.js` | La línea de tiempo se construye desde `historial`. Muestra la guía y los botones según el estado. |
| `app/(app)/notificaciones/page.js` | **Nueva.** Lista de notificaciones. |
| `components/NavApp.js` | Campana con contador, y enlace "Operación" si el usuario es ADMIN. |
| `app/(app)/admin/pedidos/page.js`, `[id]/page.js` | **Nuevas.** Bandeja y detalle del administrador. |
| `lib/tienda.js` | `ESTADOS`/`PASOS_PEDIDO` se alinean con el enum. Las funciones de validación se conservan (sus tests también). |

## 5. Despliegue
- `Dockerfile` del backend: `CMD npx prisma migrate deploy && node dist/main.js`. El seed se corre a mano una vez.
- Variables nuevas:
  - backend: `JWT_SECRET` (obligatoria) y, si se aprueba P1, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`;
  - front: `API_URL` (ya existe).
- Ya no hace falta el volumen `DATA_DIR` para pedidos ni usuarios.

## 6. Decisiones descartadas (antisobreingeniería)
- Colas/outbox/BullMQ: el volumen de la preventa no lo justifica. La notificación se escribe en la misma transacción.
- Pasarela de pago real: queda fuera del alcance. El pago simulado deja una referencia trazable.
- Repositorios/CQRS: se usa Prisma directo en los services, como el código existente.
- Tests e2e con BD real: se usan pruebas unitarias enfocadas con Prisma mockeado, más un guion de demo manual.
