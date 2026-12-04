import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { PeticionAutenticada } from './usuario-sesion.js';

/** Verifica el Bearer token y deja `req.usuario = { id, email, rol }`. */
@Injectable()
export class JwtGuard implements CanActivate {
  constructor(private jwtService: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<PeticionAutenticada>();
    const cabecera = req.headers.authorization;
    if (!cabecera || !cabecera.startsWith('Bearer ')) {
      throw new UnauthorizedException('Token no proporcionado.');
    }
    try {
      const payload = this.jwtService.verify(cabecera.slice(7));
      req.usuario = { id: payload.sub, email: payload.email, rol: payload.rol };
    } catch {
      throw new UnauthorizedException('Token inválido o expirado.');
    }
    return true;
  }
}
