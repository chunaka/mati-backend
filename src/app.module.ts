import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module.js';
import { MaterasModule } from './materas/materas.module.js';
import { TelemetriaModule } from './telemetria/telemetria.module.js';
import { ProductosModule } from './productos/productos.module.js';
import { PrismaService } from './prisma.service.js';

@Module({
  imports: [AuthModule, MaterasModule, TelemetriaModule, ProductosModule],
  providers: [PrismaService],
})
export class AppModule {}
