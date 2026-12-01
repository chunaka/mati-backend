import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { createTransport } from 'nodemailer';
import { PrismaService } from '../prisma.service.js';

/** Lo mínimo de `tx` (cliente de transacción) que necesitamos para crear la notificación. */
export interface ClienteNotificacion {
  notificacion: {
    create(args: {
      data: {
        usuarioId: string;
        pedidoId?: string;
        titulo: string;
        mensaje: string;
      };
    }): Promise<NotificacionCreada>;
  };
}

export interface NotificacionCreada {
  id: string;
  usuarioId: string;
  pedidoId: string | null;
  titulo: string;
  mensaje: string;
  leida: boolean;
  creadoEn: Date;
}

@Injectable()
export class NotificacionesService {
  private readonly log = new Logger('Notificaciones');

  constructor(private prisma: PrismaService) {}

  /** Se llama DENTRO de la transacción del pedido (RF-6.1/6.2). Luego se envían los correos con enviarCorreos. */
  crear(
    tx: ClienteNotificacion,
    datos: {
      usuarioId: string;
      pedidoId?: string;
      titulo: string;
      mensaje: string;
    },
  ) {
    return tx.notificacion.create({ data: datos });
  }

  /**
   * Se llama DESPUÉS del commit (RF-6.4). Con SMTP_HOST envía el correo; sin él lo escribe en el log.
   * Nunca lanza: si el correo falla, el pedido no se revierte.
   */
  async enviarCorreos(notificaciones: NotificacionCreada[]): Promise<void> {
    if (!notificaciones.length) return;
    try {
      const usuarios = await this.prisma.usuario.findMany({
        where: {
          id: { in: [...new Set(notificaciones.map((n) => n.usuarioId))] },
        },
        select: { id: true, correo: true },
      });
      const correos = new Map(usuarios.map((u) => [u.id, u.correo]));
      const transporte = process.env.SMTP_HOST
        ? createTransport({
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT) || 587,
            secure: Number(process.env.SMTP_PORT) === 465,
            auth: process.env.SMTP_USER
              ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
              : undefined,
          })
        : null;

      for (const n of notificaciones) {
        const para = correos.get(n.usuarioId);
        if (!para) continue;
        if (!transporte) {
          this.log.log(
            `[correo simulado] a ${para}: ${n.titulo} - ${n.mensaje}`,
          );
          continue;
        }
        try {
          await transporte.sendMail({
            from: process.env.SMTP_FROM || 'Mati <no-reply@mati.co>',
            to: para,
            subject: n.titulo,
            text: n.mensaje,
          });
        } catch (e) {
          this.log.error(
            `No se pudo enviar el correo a ${para}: ${(e as Error).message}`,
          );
        }
      }
    } catch (e) {
      this.log.error(`Fallo al preparar los correos: ${(e as Error).message}`);
    }
  }

  async listar(usuarioId: string) {
    const [notificaciones, noLeidas] = await Promise.all([
      this.prisma.notificacion.findMany({
        where: { usuarioId },
        orderBy: { creadoEn: 'desc' },
        take: 100,
      }),
      this.prisma.notificacion.count({ where: { usuarioId, leida: false } }),
    ]);
    return { noLeidas, notificaciones };
  }

  async marcarLeida(usuarioId: string, id: string) {
    const { count } = await this.prisma.notificacion.updateMany({
      where: { id, usuarioId },
      data: { leida: true },
    });
    if (count === 0)
      throw new NotFoundException('No encontramos esa notificación.');
    return { ok: true };
  }

  async marcarTodasLeidas(usuarioId: string) {
    const { count } = await this.prisma.notificacion.updateMany({
      where: { usuarioId, leida: false },
      data: { leida: true },
    });
    return { ok: true, marcadas: count };
  }
}
