import { SetMetadata } from '@nestjs/common';
import type { Rol } from './usuario-sesion.js';

export const CLAVE_ROLES = 'roles';

/** Restringe una ruta a los roles indicados (requiere JwtGuard y RolesGuard). */
export const Roles = (...roles: Rol[]) => SetMetadata(CLAVE_ROLES, roles);
