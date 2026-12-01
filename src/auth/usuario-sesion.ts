import type { Request } from 'express';

export type Rol = 'CLIENTE' | 'ADMIN';

/** Lo que el JwtGuard deja en `req.usuario`. */
export interface UsuarioSesion {
  id: string;
  email: string;
  rol: Rol;
}

export type PeticionAutenticada = Request & { usuario: UsuarioSesion };
