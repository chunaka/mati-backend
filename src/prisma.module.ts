import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

/** Una sola instancia (y un solo pool de conexiones) para los módulos nuevos. */
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
