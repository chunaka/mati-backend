import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtGuard } from '../auth/jwt.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { UsuarioActual } from '../auth/usuario.decorator.js';
import type { UsuarioSesion } from '../auth/usuario-sesion.js';
import { CambiarEstadoDto } from './dto/cambiar-estado.dto.js';
import { CrearPedidoDto } from './dto/crear-pedido.dto.js';
import { PedidosService } from './pedidos.service.js';

@Controller('pedidos')
@UseGuards(JwtGuard)
export class PedidosController {
  constructor(private pedidos: PedidosService) {}

  @Post()
  crear(@UsuarioActual() usuario: UsuarioSesion, @Body() dto: CrearPedidoDto) {
    return this.pedidos.crear(usuario, dto);
  }

  @Get('mios')
  mios(@UsuarioActual() usuario: UsuarioSesion) {
    return this.pedidos.mios(usuario.id);
  }

  @Get(':id')
  detalle(@UsuarioActual() usuario: UsuarioSesion, @Param('id') id: string) {
    return this.pedidos.detalle(usuario, id);
  }

  @Post(':id/cancelar')
  @HttpCode(200)
  cancelar(@UsuarioActual() usuario: UsuarioSesion, @Param('id') id: string) {
    return this.pedidos.transicionar(usuario, id, 'CANCELADO');
  }

  @Post(':id/recibido')
  @HttpCode(200)
  recibido(@UsuarioActual() usuario: UsuarioSesion, @Param('id') id: string) {
    if (usuario.rol !== 'CLIENTE') {
      throw new ForbiddenException(
        'Solo el cliente dueño confirma la recepción; el admin usa el panel de operación.',
      );
    }
    return this.pedidos.transicionar(usuario, id, 'ENTREGADO');
  }
}

@Controller('admin/pedidos')
@UseGuards(JwtGuard, RolesGuard)
@Roles('ADMIN')
export class AdminPedidosController {
  constructor(private pedidos: PedidosService) {}

  @Get()
  bandeja(@Query('estado') estado?: string) {
    return this.pedidos.bandeja(estado);
  }

  @Post(':id/estado')
  @HttpCode(200)
  cambiarEstado(
    @UsuarioActual() usuario: UsuarioSesion,
    @Param('id') id: string,
    @Body() dto: CambiarEstadoDto,
  ) {
    const { hacia, ...datos } = dto;
    return this.pedidos.transicionar(usuario, id, hacia, datos);
  }
}
