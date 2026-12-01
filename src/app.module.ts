import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module.js';
import { MaterasModule } from './materas/materas.module.js';
import { TelemetriaModule } from './telemetria/telemetria.module.js';
import { ProductosModule } from './productos/productos.module.js';
import { NotificacionesModule } from './notificaciones/notificaciones.module.js';
import { PedidosModule } from './pedidos/pedidos.module.js';
import { PrismaModule } from './prisma.module.js';
import { PrismaService } from './prisma.service.js';

@Module({
  imports: [
    AuthModule,
    MaterasModule,
    TelemetriaModule,
    ProductosModule,
    NotificacionesModule,
    PedidosModule,
    PrismaModule,
  ],
  providers: [PrismaService],
})
export class AppModule {}
