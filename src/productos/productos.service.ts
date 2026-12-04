import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service.js';

@Injectable()
export class ProductosService {
  constructor(private prisma: PrismaService) {}

  /** Catálogo activo con el stock disponible (null = ilimitado). */
  listar() {
    return this.prisma.producto.findMany({
      where: { activo: true },
      orderBy: { precio: 'desc' },
      select: {
        id: true,
        nombre: true,
        precio: true,
        precioPreventa: true,
        stock: true,
      },
    });
  }
}
