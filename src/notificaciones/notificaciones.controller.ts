import {
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtGuard } from '../auth/jwt.guard.js';
import { UsuarioActual } from '../auth/usuario.decorator.js';
import type { UsuarioSesion } from '../auth/usuario-sesion.js';
import { NotificacionesService } from './notificaciones.service.js';

@Controller('notificaciones')
@UseGuards(JwtGuard)
export class NotificacionesController {
  constructor(private notificaciones: NotificacionesService) {}

  @Get()
  listar(@UsuarioActual() usuario: UsuarioSesion) {
    return this.notificaciones.listar(usuario.id);
  }

  @Post('leidas')
  @HttpCode(200)
  marcarTodas(@UsuarioActual() usuario: UsuarioSesion) {
    return this.notificaciones.marcarTodasLeidas(usuario.id);
  }

  @Post(':id/leida')
  @HttpCode(200)
  marcarLeida(
    @UsuarioActual() usuario: UsuarioSesion,
    @Param('id') id: string,
  ) {
    return this.notificaciones.marcarLeida(usuario.id, id);
  }
}
