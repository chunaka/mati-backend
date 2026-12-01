import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { PeticionAutenticada } from './usuario-sesion.js';

/** Inyecta el usuario autenticado (`req.usuario`) en el parámetro del handler. */
export const UsuarioActual = createParamDecorator(
  (_dato: unknown, ctx: ExecutionContext) => {
    return ctx.switchToHttp().getRequest<PeticionAutenticada>().usuario;
  },
);
