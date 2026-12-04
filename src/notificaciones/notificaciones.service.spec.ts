import { NotFoundException } from '@nestjs/common';
import {
  NotificacionesService,
  type NotificacionCreada,
} from './notificaciones.service.js';

const noti = (usuarioId = 'u1'): NotificacionCreada => ({
  id: 'n1',
  usuarioId,
  pedidoId: 'p1',
  titulo: 'Pedido confirmado',
  mensaje: 'Gracias',
  leida: false,
  creadoEn: new Date(),
});

describe('NotificacionesService', () => {
  it('crear persiste con el cliente de la transacción', async () => {
    const tx = { notificacion: { create: vi.fn().mockResolvedValue(noti()) } };
    const servicio = new NotificacionesService({} as any);
    await servicio.crear(tx, {
      usuarioId: 'u1',
      pedidoId: 'p1',
      titulo: 't',
      mensaje: 'm',
    });
    expect(tx.notificacion.create).toHaveBeenCalledWith({
      data: { usuarioId: 'u1', pedidoId: 'p1', titulo: 't', mensaje: 'm' },
    });
  });

  it('sin SMTP_HOST solo escribe en el log y no falla', async () => {
    delete process.env.SMTP_HOST;
    const prisma = {
      usuario: {
        findMany: vi.fn().mockResolvedValue([{ id: 'u1', correo: 'a@b.co' }]),
      },
    };
    await expect(
      new NotificacionesService(prisma as any).enviarCorreos([noti()]),
    ).resolves.toBeUndefined();
  });

  it('si la consulta del correo falla, no lanza', async () => {
    const prisma = {
      usuario: { findMany: vi.fn().mockRejectedValue(new Error('bd caída')) },
    };
    await expect(
      new NotificacionesService(prisma as any).enviarCorreos([noti()]),
    ).resolves.toBeUndefined();
  });

  it('marcarLeida responde 404 si la notificación no es del usuario', async () => {
    const prisma = {
      notificacion: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
    };
    await expect(
      new NotificacionesService(prisma as any).marcarLeida('u1', 'x'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
