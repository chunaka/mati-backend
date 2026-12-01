import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { NotificacionesService } from '../notificaciones/notificaciones.service.js';
import type { UsuarioSesion } from '../auth/usuario-sesion.js';
import type { CrearPedidoDto } from './dto/crear-pedido.dto.js';
import { PedidosService } from './pedidos.service.js';

const cliente: UsuarioSesion = { id: 'u1', email: 'a@b.co', rol: 'CLIENTE' };
const admin: UsuarioSesion = {
  id: 'admin',
  email: 'admin@mati.co',
  rol: 'ADMIN',
};

const catalogo = [
  {
    id: 'mati-premium',
    nombre: 'Mati Premium',
    precio: 180000,
    precioPreventa: 159000,
    stock: 50,
    activo: true,
  },
  {
    id: 'sonda-ph',
    nombre: 'Sonda',
    precio: 35000,
    precioPreventa: null,
    stock: null,
    activo: true,
  },
];

function dto(
  items: { productoId: string; cantidad: number }[],
  numero = '4242424242424242',
): CrearPedidoDto {
  return {
    items,
    comprador: {
      nombre: 'Ana Pérez',
      documento: '1234567',
      correo: 'ana@correo.co',
      celular: '3001234567',
      departamento: 'Antioquia',
      ciudad: 'Medellín',
      direccion: 'Calle 10 # 20-30',
    },
    pago: {
      metodo: 'tarjeta',
      titular: 'ANA',
      numero,
      vencimiento: '12/99',
      cvv: '123',
    },
  };
}

/** Fake de Prisma: un tx con las operaciones que usa el servicio. Lleva el stock en memoria. */
function montar(opciones: { stockActual?: number | null; pedido?: any } = {}) {
  const stock = new Map<string, number | null>(
    catalogo.map((p) => [p.id, p.stock]),
  );
  if (opciones.stockActual !== undefined)
    stock.set('mati-premium', opciones.stockActual);
  const notificaciones: any[] = [];
  const tx: any = {
    producto: {
      findMany: vi.fn(async () =>
        catalogo.map((p) => ({ ...p, stock: stock.get(p.id) })),
      ),
      findUnique: vi.fn(async ({ where }: any) => ({
        stock: stock.get(where.id),
      })),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const actual = stock.get(where.id);
        if (actual === null || actual === undefined) return { count: 0 };
        if (data.stock.decrement !== undefined) {
          if (actual < where.stock.gte) return { count: 0 };
          stock.set(where.id, actual - data.stock.decrement);
        } else {
          stock.set(where.id, actual + data.stock.increment);
        }
        return { count: 1 };
      }),
    },
    pedido: {
      findUnique: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => ({ id: 'p1', ...data })),
      update: vi.fn(async ({ data }: any) => ({
        id: 'p1',
        codigo: 'MT-ABC123',
        nombre: 'Ana Pérez',
        total: 1,
        ...data,
      })),
      findFirst: vi.fn(async () => opciones.pedido ?? null),
      updateMany: vi.fn(async () => ({ count: 1 })),
      findUniqueOrThrow: vi.fn(async () => ({ id: 'p1', estado: 'X' })),
    },
    historialPedido: { create: vi.fn(async () => ({})) },
    usuario: { findMany: vi.fn(async () => [{ id: 'admin' }]) },
    notificacion: {
      create: vi.fn(async ({ data }: any) => {
        notificaciones.push(data);
        return {
          id: 'n' + notificaciones.length,
          leida: false,
          creadoEn: new Date(),
          pedidoId: null,
          ...data,
        };
      }),
    },
  };
  // Réplica de $transaction: si el callback lanza, el stock vuelve al valor inicial (rollback).
  const inicial = new Map(stock);
  const prisma = {
    $transaction: vi.fn(async (fn: any) => {
      try {
        return await fn(tx);
      } catch (e) {
        for (const [k, v] of inicial) stock.set(k, v);
        notificaciones.length = 0;
        throw e;
      }
    }),
  };
  const enviar = vi.fn(async () => {});
  const servicio = new PedidosService(
    prisma as any,
    Object.assign(new NotificacionesService({} as any), {
      enviarCorreos: enviar,
    }),
  );
  return { servicio, tx, stock, notificaciones, enviar };
}

describe('PedidosService.crear', () => {
  it('calcula los totales en el servidor (envío bajo el umbral)', async () => {
    const { servicio, tx } = montar();
    await servicio.crear(
      cliente,
      dto([{ productoId: 'sonda-ph', cantidad: 2 }]),
    );
    const data = tx.pedido.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      subtotal: 70000,
      envio: 12000,
      total: 82000,
      estado: 'CREADO',
    });
    expect(data.items.create).toEqual([
      {
        productoId: 'sonda-ph',
        nombre: 'Sonda',
        cantidad: 2,
        precioUnitario: 35000,
      },
    ]);
  });

  it('usa el precio de preventa, envío gratis desde 150.000 y une líneas repetidas', async () => {
    const { servicio, tx, stock } = montar();
    await servicio.crear(
      cliente,
      dto([
        { productoId: 'mati-premium', cantidad: 1 },
        { productoId: 'mati-premium', cantidad: 1 },
      ]),
    );
    const data = tx.pedido.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ subtotal: 318000, envio: 0, total: 318000 });
    expect(stock.get('mati-premium')).toBe(48);
  });

  it('pago aprobado: CONFIRMADO, notifica al cliente y a los admins, sin guardar el número completo', async () => {
    const { servicio, tx, notificaciones, enviar } = montar();
    await servicio.crear(
      cliente,
      dto([{ productoId: 'mati-premium', cantidad: 1 }]),
    );
    expect(tx.pedido.update.mock.calls[0][0].data.estado).toBe('CONFIRMADO');
    expect(notificaciones.map((n) => n.usuarioId)).toEqual(['u1', 'admin']);
    const guardado = JSON.stringify(tx.pedido.create.mock.calls[0][0]);
    expect(guardado).not.toContain('4242424242424242');
    expect(tx.pedido.create.mock.calls[0][0].data.ultimos4).toBe('4242');
    expect(enviar).toHaveBeenCalledOnce();
  });

  it('pago rechazado: CANCELADO, stock devuelto y solo notifica al cliente', async () => {
    const { servicio, tx, stock, notificaciones } = montar();
    await servicio.crear(
      cliente,
      dto([{ productoId: 'mati-premium', cantidad: 3 }], '4000000000000002'),
    );
    expect(tx.pedido.update.mock.calls[0][0].data.estado).toBe('CANCELADO');
    expect(stock.get('mati-premium')).toBe(50);
    expect(notificaciones.map((n) => n.usuarioId)).toEqual(['u1']);
  });

  it('stock insuficiente: 409 y no queda ningún cambio', async () => {
    const { servicio, tx, stock, notificaciones, enviar } = montar({
      stockActual: 2,
    });
    await expect(
      servicio.crear(
        cliente,
        dto([{ productoId: 'mati-premium', cantidad: 3 }]),
      ),
    ).rejects.toThrow(ConflictException);
    expect(stock.get('mati-premium')).toBe(2);
    expect(tx.pedido.create).not.toHaveBeenCalled();
    expect(notificaciones).toHaveLength(0);
    expect(enviar).not.toHaveBeenCalled();
  });

  it('producto inexistente: 400', async () => {
    const { servicio } = montar();
    await expect(
      servicio.crear(cliente, dto([{ productoId: 'nada', cantidad: 1 }])),
    ).rejects.toThrow(BadRequestException);
  });
});

describe('PedidosService.transicionar', () => {
  const pedido = (estado: string, usuarioId = 'u1') => ({
    id: 'p1',
    codigo: 'MT-ABC123',
    estado,
    usuarioId,
    items: [{ productoId: 'mati-premium', cantidad: 2 }],
  });

  it('el cambio de estado crea la notificación del dueño y el historial con el actor', async () => {
    const { servicio, tx, notificaciones } = montar({
      pedido: pedido('CONFIRMADO'),
    });
    await servicio.transicionar(admin, 'p1', 'EN_DESPACHO', {
      transportadora: 'Servientrega',
      guia: 'G-1',
    });
    expect(tx.pedido.updateMany).toHaveBeenCalledWith({
      where: { id: 'p1', estado: 'CONFIRMADO' },
      data: {
        estado: 'EN_DESPACHO',
        transportadora: 'Servientrega',
        guia: 'G-1',
      },
    });
    expect(tx.historialPedido.create.mock.calls[0][0].data).toMatchObject({
      desde: 'CONFIRMADO',
      hacia: 'EN_DESPACHO',
      actorId: 'admin',
      actorRol: 'ADMIN',
    });
    expect(notificaciones).toHaveLength(1);
    expect(notificaciones[0]).toMatchObject({
      usuarioId: 'u1',
      pedidoId: 'p1',
    });
  });

  it('despachar sin guía: 400', async () => {
    const { servicio } = montar({ pedido: pedido('CONFIRMADO') });
    await expect(
      servicio.transicionar(admin, 'p1', 'EN_DESPACHO', {
        transportadora: 'X',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('transición inválida: 409 sin tocar nada', async () => {
    const { servicio, tx } = montar({ pedido: pedido('ENTREGADO') });
    await expect(
      servicio.transicionar(cliente, 'p1', 'CANCELADO'),
    ).rejects.toThrow(ConflictException);
    expect(tx.pedido.updateMany).not.toHaveBeenCalled();
    expect(tx.historialPedido.create).not.toHaveBeenCalled();
  });

  it('un cliente no puede despachar (409) ni tocar un pedido ajeno (404)', async () => {
    const a = montar({ pedido: pedido('CONFIRMADO') });
    await expect(
      a.servicio.transicionar(cliente, 'p1', 'EN_DESPACHO', {
        transportadora: 'x',
        guia: 'y',
      }),
    ).rejects.toThrow(ConflictException);
    const b = montar({ pedido: pedido('CONFIRMADO', 'otro') });
    await expect(
      b.servicio.transicionar(cliente, 'p1', 'CANCELADO'),
    ).rejects.toThrow(NotFoundException);
  });

  it('cancelar devuelve el stock y registra el reembolso simulado', async () => {
    const { servicio, tx, stock } = montar({
      pedido: pedido('CONFIRMADO'),
      stockActual: 10,
    });
    await servicio.transicionar(cliente, 'p1', 'CANCELADO');
    expect(stock.get('mati-premium')).toBe(12);
    expect(tx.historialPedido.create.mock.calls[0][0].data.nota).toMatch(
      /Reembolso simulado REF-/,
    );
  });

  it('carrera: si el estado ya cambió, 409', async () => {
    const { servicio, tx } = montar({ pedido: pedido('CONFIRMADO') });
    tx.pedido.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(
      servicio.transicionar(cliente, 'p1', 'CANCELADO'),
    ).rejects.toThrow(ConflictException);
  });
});
