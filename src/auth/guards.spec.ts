import {
  ForbiddenException,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { JwtGuard } from './jwt.guard.js';
import { Roles } from './roles.decorator.js';
import { RolesGuard } from './roles.guard.js';
import { secretoJwt } from './secreto-jwt.js';

const contexto = (
  req: object,
  handler: () => void = () => {},
): ExecutionContext =>
  ({
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => handler,
    getClass: () => class {},
  }) as unknown as ExecutionContext;

describe('JwtGuard', () => {
  const jwt = new JwtService({ secret: 'prueba' });
  const guard = new JwtGuard(jwt);

  it('401 sin token', () => {
    expect(() => guard.canActivate(contexto({ headers: {} }))).toThrow(
      UnauthorizedException,
    );
  });

  it('401 con token inválido', () => {
    const req = { headers: { authorization: 'Bearer basura' } };
    expect(() => guard.canActivate(contexto(req))).toThrow(
      UnauthorizedException,
    );
  });

  it('deja el usuario en req.usuario con un token válido', () => {
    const token = jwt.sign({ sub: 'u1', email: 'a@b.co', rol: 'ADMIN' });
    const req: Record<string, any> = {
      headers: { authorization: `Bearer ${token}` },
    };
    expect(guard.canActivate(contexto(req))).toBe(true);
    expect(req.usuario).toEqual({ id: 'u1', email: 'a@b.co', rol: 'ADMIN' });
  });
});

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());

  class Ruta {
    @Roles('ADMIN')
    soloAdmin() {}
    libre() {}
  }
  const metodo = (nombre: keyof Ruta) =>
    Object.getOwnPropertyDescriptor(Ruta.prototype, nombre)!
      .value as () => void;
  const ctx = (rol: string | null, metodo: () => void) =>
    contexto(
      { usuario: rol ? { id: 'u', email: 'e', rol } : undefined },
      metodo,
    );

  it('403 para un CLIENTE en una ruta de ADMIN', () => {
    expect(() =>
      guard.canActivate(ctx('CLIENTE', metodo('soloAdmin'))),
    ).toThrow(ForbiddenException);
  });

  it('deja pasar al ADMIN', () => {
    expect(guard.canActivate(ctx('ADMIN', metodo('soloAdmin')))).toBe(true);
  });

  it('sin @Roles deja pasar a cualquier autenticado', () => {
    expect(guard.canActivate(ctx('CLIENTE', metodo('libre')))).toBe(true);
  });
});

describe('secretoJwt', () => {
  it('falla si falta JWT_SECRET', () => {
    const anterior = process.env.JWT_SECRET;
    delete process.env.JWT_SECRET;
    expect(() => secretoJwt()).toThrow(/JWT_SECRET/);
    process.env.JWT_SECRET = 'x';
    expect(secretoJwt()).toBe('x');
    if (anterior === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = anterior;
  });
});
