import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CLAVE_ROLES } from './roles.decorator.js';
import type { PeticionAutenticada, Rol } from './usuario-sesion.js';

/** Va después de JwtGuard. Sin @Roles deja pasar a cualquier usuario autenticado. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requeridos = this.reflector.getAllAndOverride<Rol[] | undefined>(
      CLAVE_ROLES,
      [context.getHandler(), context.getClass()],
    );
    if (!requeridos?.length) return true;
    const { usuario } = context
      .switchToHttp()
      .getRequest<PeticionAutenticada>();
    if (!usuario || !requeridos.includes(usuario.rol)) {
      throw new ForbiddenException('No tienes permiso para esta acción.');
    }
    return true;
  }
}
