# Spec 03 · Tareas — Pedidos transaccionales

Estado: **APROBADO (2026-12-01)**.

## Plan de ejecución multiagente
- **Director (Opus):** revisa cada fase, integra el trabajo y valida contra los criterios de aceptación.
- **Agente Backend:** fases B1 a B5, en secuencia.
- **Agente Frontend:** fases F1 a F4. Empieza cuando el contrato de la API (B3) esté listo.
- **Agente Verificador:** fase V.

## Backend
- [x] **B1 Esquema y migración** (RF-1.2, RF-2.1, RNF-2)
  - Enums `Rol` y `EstadoPedido`. Modelos `Producto`, `Pedido`, `ItemPedido`, `HistorialPedido` y `Notificacion`. Renombrar `rol` a `perfilDemo`.
  - Migración `pedidos` y seed con upsert (productos desde `contenido.js`, admin y demos).
  - *Verifica:* `prisma migrate dev` y el seed corren sin error.
- [x] **B2 Auth con roles** (RF-1, RNF-5)
  - `JwtGuard`, `RolesGuard`, `@Roles` y `@UsuarioActual`. El JWT incluye `rol`. `JWT_SECRET` es obligatorio. `/auth/perfil` usa el guard. Login demo para el admin.
  - *Verifica:* tests del guard (401 sin token, 403 para CLIENTE en ruta ADMIN).
- [x] **B3 Productos y DTOs** (RF-2, RF-3.2, RNF-3)
  - `GET /productos`. `ValidationPipe` global. DTOs del pedido.
  - *Verifica:* un DTO inválido responde 400 con mensajes en español.
- [x] **B4 Pedidos** (RF-3, RF-4, RF-5.3)
  - `estados.ts`, `pago-simulado.ts` y `PedidosService.crear/transicionar` con `$transaction`. Endpoints de cliente y de admin.
  - *Verifica:* tests de la máquina de estados (todas las transiciones válidas e inválidas), de stock insuficiente (409 sin cambios), del pago rechazado (CANCELADO y stock devuelto) y de los totales calculados en el servidor.
- [x] **B5 Notificaciones** (RF-6)
  - Módulo y endpoints. Creación dentro de las transacciones. Correo con nodemailer si existe `SMTP_HOST`; si no, se registra en el log.
  - *Verifica:* un test comprueba que el cambio de estado crea la notificación del dueño.
- [x] **B7 Importar cuentas del JSON** (RF-9)
  - Script `importar:json` y login con hash scrypt legado que se vuelve a cifrar con bcrypt.
  - *Verifica:* un test de login con hash scrypt; el script se corre dos veces sin duplicar datos.
- [x] **B6 Despliegue**
  - Dockerfile con `migrate deploy`. README con las variables nuevas.

## Frontend
- [x] **F1 Sesión contra el backend** (RF-1.1)
  - `lib/api.js`, `lib/sesion.js` y las acciones de registro, ingreso y demo. Quitar usuarios y pedidos del JSON. Las plantas siguen funcionando.
  - *Verifica:* registro, login, demo y logout funcionan; `/plantas` carga.
- [x] **F2 Tienda y checkout** (RF-2.2, RF-3)
  - Catálogo desde la API. El checkout añade correo, documento y departamento. La acción `pagar` llama al backend y muestra los errores 400/409.
  - *Verifica:* `node --test` pasa. Una compra queda en PostgreSQL.
- [x] **F3 Seguimiento y notificaciones** (RF-5, RF-6.3)
  - Línea de tiempo real, botones de Cancelar y Confirmar recepción. Página `/notificaciones` y campana en `NavApp`.
- [x] **F4 Panel admin** (RF-7)
  - Bandeja con filtro y contadores. Detalle con transiciones y el formulario de despacho (transportadora y guía).

## Documentación y verificación
- [x] **D1** `docs/workflow-operativo.md` (RF-8): diagrama de estados, quién hace qué, SLA, cancelaciones y rechazos.
- [x] **V Verificación end-to-end** (RNF-6). Se recorre el guion de demo en el navegador (Playwright):
  1. el cliente compra con una tarjeta válida y el pedido queda CONFIRMADO;
  2. el admin lo despacha con guía y queda EN_DESPACHO;
  3. el cliente ve la notificación y confirma la recepción, y queda ENTREGADO;
  4. una compra con la tarjeta de rechazo queda CANCELADA y el stock se restaura;
  5. un cliente que entra a `/admin` recibe 403.
