import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import {
  NotificacionesService,
  type NotificacionCreada,
} from '../notificaciones/notificaciones.service.js';
import { PrismaService } from '../prisma.service.js';
import type { UsuarioSesion } from '../auth/usuario-sesion.js';
import type { CambiarEstadoDto } from './dto/cambiar-estado.dto.js';
import type { CrearPedidoDto } from './dto/crear-pedido.dto.js';
import {
  puedeTransicionar,
  type ActorRol,
  type EstadoPedido,
} from './estados.js';
import { procesarPagoSimulado } from './pago-simulado.js';
import {
  TIENDA,
  calcularTotales,
  unirLineas,
  type ProductoCatalogo,
} from './tienda.js';

const ESTADOS: EstadoPedido[] = [
  'CREADO',
  'CONFIRMADO',
  'EN_DESPACHO',
  'ENTREGADO',
  'CANCELADO',
];

/** Todo pedido se devuelve con sus ítems y su historial (más antiguo primero). */
const incluir = {
  items: true,
  historial: { orderBy: { creadoEn: 'asc' as const } },
};

type DatosDespacho = Pick<CambiarEstadoDto, 'transportadora' | 'guia' | 'nota'>;

@Injectable()
export class PedidosService {
  constructor(
    private prisma: PrismaService,
    private notificaciones: NotificacionesService,
  ) {}

  /** Crea el pedido, descuenta el stock y simula el pago en UNA transacción (RF-3). */
  async crear(usuario: UsuarioSesion, dto: CrearPedidoDto) {
    const creadas: NotificacionCreada[] = [];

    const pedido = await this.prisma.$transaction(async (tx) => {
      // 1. Catálogo y totales calculados en el servidor (lo que mande el cliente se ignora).
      const lineas = unirLineas(dto.items);
      const productos = await tx.producto.findMany({
        where: { id: { in: lineas.map((l) => l.productoId) }, activo: true },
      });
      const catalogo = new Map<string, ProductoCatalogo>(
        productos.map((p) => [p.id, p]),
      );
      for (const l of lineas) {
        const producto = catalogo.get(l.productoId);
        if (!producto)
          throw new BadRequestException(
            `El producto "${l.productoId}" no existe.`,
          );
        if (l.cantidad > TIENDA.maxPorProducto) {
          throw new BadRequestException(
            `Máximo ${TIENDA.maxPorProducto} unidades de ${producto.nombre} por pedido.`,
          );
        }
      }
      const totales = calcularTotales(catalogo, lineas);

      // 2. Descuento condicional de stock: si no alcanza, 409 y la transacción se revierte entera.
      for (const l of lineas) {
        const producto = productos.find((p) => p.id === l.productoId)!;
        if (producto.stock === null) continue;
        const { count } = await tx.producto.updateMany({
          where: { id: l.productoId, stock: { gte: l.cantidad } },
          data: { stock: { decrement: l.cantidad } },
        });
        if (count === 0) {
          const actual = await tx.producto.findUnique({
            where: { id: l.productoId },
            select: { stock: true },
          });
          const quedan = actual?.stock ?? 0;
          throw new ConflictException(
            quedan === 0
              ? `Sin cupo: se agotó la preventa de ${producto.nombre}.`
              : `Sin cupo: de ${producto.nombre} solo quedan ${quedan} en preventa.`,
          );
        }
      }

      // 3. Pedido en CREADO con sus ítems (precio congelado) y el primer historial.
      const pago = procesarPagoSimulado(dto.pago);
      const { comprador } = dto;
      const creado = await tx.pedido.create({
        data: {
          codigo: await this.codigoUnico(tx),
          usuarioId: usuario.id,
          estado: 'CREADO',
          subtotal: totales.subtotal,
          envio: totales.envio,
          total: totales.total,
          nombre: comprador.nombre,
          documento: comprador.documento,
          correo: comprador.correo,
          celular: comprador.celular,
          departamento: comprador.departamento,
          ciudad: comprador.ciudad,
          direccion: comprador.direccion,
          notas: comprador.notas || null,
          metodoPago: dto.pago.metodo,
          referenciaPago: pago.referencia,
          ultimos4: pago.ultimos4,
          items: { create: totales.items },
          historial: {
            create: {
              hacia: 'CREADO',
              actorRol: 'SISTEMA',
              nota: 'Pedido creado',
            },
          },
        },
      });

      // 4. Resultado del pago: CONFIRMADO, o CANCELADO devolviendo el stock.
      const hacia: EstadoPedido = pago.aprobado ? 'CONFIRMADO' : 'CANCELADO';
      const nota = pago.aprobado
        ? `Pago aprobado (${pago.referencia})`
        : `Pago rechazado: ${pago.motivo}`;
      if (!pago.aprobado) await this.devolverStock(tx, totales.items);
      const final = await tx.pedido.update({
        where: { id: creado.id },
        data: {
          estado: hacia,
          historial: {
            create: { desde: 'CREADO', hacia, actorRol: 'SISTEMA', nota },
          },
        },
        include: incluir,
      });

      // 5. Notificaciones: al cliente siempre; a los administradores si se confirmó.
      creadas.push(
        await this.notificaciones.crear(tx, {
          usuarioId: usuario.id,
          pedidoId: final.id,
          titulo: pago.aprobado
            ? `Pedido ${final.codigo} confirmado`
            : `Pago rechazado en el pedido ${final.codigo}`,
          mensaje: pago.aprobado
            ? 'Recibimos tu pago. Tu Mati quedó reservada en la preventa.'
            : 'El pago no se aprobó y no se te cobró nada. Puedes intentarlo de nuevo.',
        }),
      );
      if (pago.aprobado) {
        const admins = await tx.usuario.findMany({
          where: { rol: 'ADMIN' },
          select: { id: true },
        });
        for (const a of admins) {
          creadas.push(
            await this.notificaciones.crear(tx, {
              usuarioId: a.id,
              pedidoId: final.id,
              titulo: `Nuevo pedido ${final.codigo}`,
              mensaje: `${final.nombre} compró por $${final.total.toLocaleString('es-CO')}. Está listo para despachar.`,
            }),
          );
        }
      }
      return final;
    });

    void this.notificaciones.enviarCorreos(creadas);
    return pedido;
  }

  /** Cambia el estado validando la máquina de estados, el dueño y las carreras (RF-4). */
  async transicionar(
    actor: UsuarioSesion,
    pedidoId: string,
    hacia: EstadoPedido,
    datos: DatosDespacho = {},
  ) {
    const creadas: NotificacionCreada[] = [];
    const actorRol: ActorRol = actor.rol;

    const pedido = await this.prisma.$transaction(async (tx) => {
      const actual = await tx.pedido.findFirst({
        where: { OR: [{ id: pedidoId }, { codigo: pedidoId }] },
        include: { items: true },
      });
      // Un cliente solo ve sus pedidos: uno ajeno es 404 (RF-5.3).
      if (!actual || (actor.rol !== 'ADMIN' && actual.usuarioId !== actor.id)) {
        throw new NotFoundException('No encontramos ese pedido.');
      }
      const desde = actual.estado as EstadoPedido;
      if (!puedeTransicionar(desde, hacia, actorRol)) {
        throw new ConflictException(
          `No se puede pasar el pedido de ${desde} a ${hacia}.`,
        );
      }
      if (hacia === 'EN_DESPACHO' && (!datos.transportadora || !datos.guia)) {
        throw new BadRequestException(
          'La transportadora y el número de guía son obligatorios para despachar.',
        );
      }

      // Condicionado al estado leído: si otro lo cambió en medio, no se pisa (409).
      const { count } = await tx.pedido.updateMany({
        where: { id: actual.id, estado: desde },
        data: {
          estado: hacia,
          ...(hacia === 'EN_DESPACHO'
            ? { transportadora: datos.transportadora, guia: datos.guia }
            : {}),
        },
      });
      if (count === 0)
        throw new ConflictException(
          'El pedido cambió de estado, vuelve a intentarlo.',
        );

      let nota = datos.nota || null;
      if (hacia === 'CANCELADO') {
        await this.devolverStock(tx, actual.items);
        const reembolso = 'REF-' + randomBytes(5).toString('hex').toUpperCase();
        nota = [nota, `Reembolso simulado ${reembolso}`]
          .filter(Boolean)
          .join('. ');
      }
      if (hacia === 'EN_DESPACHO')
        nota =
          nota || `Despachado con ${datos.transportadora}, guía ${datos.guia}`;
      await tx.historialPedido.create({
        data: {
          pedidoId: actual.id,
          desde,
          hacia,
          actorId: actor.id,
          actorRol,
          nota,
        },
      });

      creadas.push(
        await this.notificaciones.crear(tx, {
          usuarioId: actual.usuarioId,
          pedidoId: actual.id,
          ...textoNotificacion(actual.codigo, hacia, datos),
        }),
      );
      return tx.pedido.findUniqueOrThrow({
        where: { id: actual.id },
        include: incluir,
      });
    });

    void this.notificaciones.enviarCorreos(creadas);
    return pedido;
  }

  mios(usuarioId: string) {
    return this.prisma.pedido.findMany({
      where: { usuarioId },
      orderBy: { creadoEn: 'desc' },
      include: incluir,
    });
  }

  /** Detalle por id o por código. Dueño o admin; si no, 404. */
  async detalle(usuario: UsuarioSesion, id: string) {
    const pedido = await this.prisma.pedido.findFirst({
      where: { OR: [{ id }, { codigo: id }] },
      include: incluir,
    });
    if (
      !pedido ||
      (usuario.rol !== 'ADMIN' && pedido.usuarioId !== usuario.id)
    ) {
      throw new NotFoundException('No encontramos ese pedido.');
    }
    return pedido;
  }

  /** Bandeja del admin: contadores por estado y la lista (filtrable por estado). */
  async bandeja(estado?: string) {
    if (estado && !ESTADOS.includes(estado as EstadoPedido)) {
      throw new BadRequestException('El estado del filtro no es válido.');
    }
    const [pedidos, grupos] = await Promise.all([
      this.prisma.pedido.findMany({
        where: estado ? { estado: estado as EstadoPedido } : undefined,
        orderBy: { creadoEn: 'desc' },
        include: incluir,
      }),
      this.prisma.pedido.groupBy({ by: ['estado'], _count: { _all: true } }),
    ]);
    const contadores = Object.fromEntries(ESTADOS.map((e) => [e, 0])) as Record<
      EstadoPedido,
      number
    >;
    for (const g of grupos)
      contadores[g.estado as EstadoPedido] = g._count._all;
    return { contadores, pedidos };
  }

  /** Devuelve el stock de las líneas de un pedido; solo a los productos con stock limitado. */
  private async devolverStock(
    tx: Pick<PrismaService, 'producto'>,
    items: { productoId: string; cantidad: number }[],
  ) {
    for (const i of items) {
      await tx.producto.updateMany({
        where: { id: i.productoId, stock: { not: null } },
        data: { stock: { increment: i.cantidad } },
      });
    }
  }

  private async codigoUnico(
    tx: Pick<PrismaService, 'pedido'>,
  ): Promise<string> {
    for (let intento = 0; intento < 10; intento++) {
      const codigo = 'MT-' + randomBytes(3).toString('hex').toUpperCase();
      if (
        !(await tx.pedido.findUnique({
          where: { codigo },
          select: { id: true },
        }))
      )
        return codigo;
    }
    throw new ConflictException(
      'No pudimos generar el código del pedido, intenta de nuevo.',
    );
  }
}

function textoNotificacion(
  codigo: string,
  hacia: EstadoPedido,
  datos: DatosDespacho,
) {
  switch (hacia) {
    case 'EN_DESPACHO':
      return {
        titulo: `Tu pedido ${codigo} va en camino`,
        mensaje: `Lo despachamos con ${datos.transportadora}, guía ${datos.guia}.`,
      };
    case 'ENTREGADO':
      return {
        titulo: `Pedido ${codigo} entregado`,
        mensaje: 'Tu pedido fue entregado. ¡Que lo disfrutes!',
      };
    case 'CANCELADO':
      return {
        titulo: `Pedido ${codigo} cancelado`,
        mensaje: 'El pedido se canceló y el reembolso quedó registrado.',
      };
    default:
      return {
        titulo: `Pedido ${codigo}: ${hacia}`,
        mensaje: `Tu pedido pasó a ${hacia}.`,
      };
  }
}
