import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { NotificacionesModule } from '../notificaciones/notificaciones.module.js';
import {
  AdminPedidosController,
  PedidosController,
} from './pedidos.controller.js';
import { PedidosService } from './pedidos.service.js';

@Module({
  imports: [AuthModule, NotificacionesModule],
  controllers: [PedidosController, AdminPedidosController],
  providers: [PedidosService],
})
export class PedidosModule {}
