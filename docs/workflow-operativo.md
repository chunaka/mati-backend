# Workflow operativo de pedidos (RF-8)

Este documento explica cómo gestiona Mati un pedido desde que entra hasta que se cierra la entrega. Usa como referencia la máquina de estados de `src/pedidos/estados.ts`.

## Estados

```mermaid
stateDiagram-v2
  [*] --> CREADO: Cliente paga en /tienda/pagar
  CREADO --> CONFIRMADO: Sistema · pago aprobado
  CREADO --> CANCELADO: Sistema · pago rechazado (devuelve stock)
  CONFIRMADO --> EN_DESPACHO: Admin · registra transportadora y guía
  CONFIRMADO --> CANCELADO: Cliente o admin · reembolso simulado (devuelve stock)
  EN_DESPACHO --> ENTREGADO: Admin, o cliente con "Confirmar que lo recibí"
  ENTREGADO --> [*]
  CANCELADO --> [*]
```

| Estado | Significado | Responsable del siguiente paso | SLA sugerido |
|---|---|---|---|
| CREADO | El pedido se registró y el stock quedó reservado. El pago está en proceso. | Sistema (automático, en la misma operación) | Inmediato |
| CONFIRMADO | El pago fue aprobado y el pedido está en la bandeja de operación. | Administrador | Despachar en ≤ 2 días hábiles |
| EN_DESPACHO | Se entregó a la transportadora y tiene número de guía. | Transportadora / cliente | Entregar en ≤ 5 días hábiles |
| ENTREGADO | El cliente recibió el producto. Estado final. | — | — |
| CANCELADO | El pago fue rechazado o el pedido se canceló antes del despacho. Estado final. | — | — |

## Procedimiento diario del administrador

1. Entrar a **Operación** (`/admin/pedidos`). Los contadores por estado son la bandeja de trabajo.
2. Filtrar por **CONFIRMADO** y atender primero los más antiguos (FIFO).
3. Por cada pedido:
   - revisar los datos de envío y los productos;
   - alistar y empacar;
   - entregar a la transportadora.
4. En el detalle del pedido, elegir **Despachar** y registrar la transportadora y el número de guía (los dos son obligatorios). El cliente recibe una notificación con la guía.
5. Revisar los pedidos **EN_DESPACHO** que llevan más de 5 días hábiles. Hay dos casos:
   - si la transportadora confirma la entrega, marcar **Entregado**;
   - si no, contactar al cliente con el celular y el correo del pedido.

## Excepciones

- **Pago rechazado:** el sistema cancela el pedido, devuelve el cupo y avisa al cliente. El cliente puede intentarlo de nuevo con otro medio de pago. El administrador no tiene que hacer nada.
- **Cancelación:**
  - Se puede cancelar solo mientras el pedido está CONFIRMADO, es decir, antes del despacho.
  - La puede hacer el cliente desde su pedido o el administrador.
  - El cupo se devuelve y se registra un reembolso simulado.
- **Pedido ya despachado:** no se puede cancelar (el sistema responde 409). Se maneja como devolución, por fuera del sistema.
- **Sin cupo:** si al pagar ya no queda stock, el pedido no se crea y no se cobra nada.

## Trazabilidad y notificaciones

- Cada cambio de estado queda en `historial_pedido`, con el estado anterior y el nuevo, quién lo hizo (SISTEMA, CLIENTE o ADMIN), una nota y la fecha. El cliente ve ese historial como la línea de tiempo de su pedido.
- Cada cambio genera una notificación dentro de la app para el cliente (la campana) y, si hay SMTP configurado, también un correo.
- Cada pedido confirmado avisa a los administradores.
