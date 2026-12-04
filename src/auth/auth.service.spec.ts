import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { randomBytes, scryptSync } from 'node:crypto';
import { AuthService } from './auth.service.js';

/** Igual que cifrar() de lib/usuarios.js del front, con el prefijo `scrypt:` de la importación. */
const hashLegado = (contrasena: string) => {
  const sal = randomBytes(16).toString('hex');
  return `scrypt:${sal}:${scryptSync(contrasena, sal, 64).toString('hex')}`;
};

const usuarioBase = {
  id: 'u1',
  nombre: 'Ana',
  correo: 'ana@correo.co',
  rol: 'CLIENTE' as const,
  perfilDemo: null,
  esDemo: false,
  tipoDemo: null,
  materas: [],
};

function montar(contrasenaHash: string) {
  const prisma = {
    usuario: {
      findUnique: vi.fn().mockResolvedValue({ ...usuarioBase, contrasenaHash }),
      update: vi.fn().mockResolvedValue({}),
    },
  };
  const jwt = new JwtService({ secret: 'prueba' });
  return { prisma, servicio: new AuthService(prisma as any, jwt), jwt };
}

describe('AuthService.login con hash scrypt legado', () => {
  it('acepta la contraseña, la vuelve a cifrar con bcrypt y firma el JWT con el rol', async () => {
    const { prisma, servicio, jwt } = montar(hashLegado('secreto123'));
    const r = await servicio.login('Ana@Correo.co', 'secreto123');

    expect(jwt.verify(r.token)).toMatchObject({
      sub: 'u1',
      email: 'ana@correo.co',
      rol: 'CLIENTE',
    });
    const nuevo = prisma.usuario.update.mock.calls[0][0].data
      .contrasenaHash as string;
    expect(nuevo.startsWith('scrypt:')).toBe(false);
    expect(await bcrypt.compare('secreto123', nuevo)).toBe(true);
  });

  it('rechaza una contraseña incorrecta sin tocar el hash', async () => {
    const { prisma, servicio } = montar(hashLegado('secreto123'));
    await expect(servicio.login('ana@correo.co', 'otra-cosa')).rejects.toThrow(
      UnauthorizedException,
    );
    expect(prisma.usuario.update).not.toHaveBeenCalled();
  });

  it('un hash bcrypt normal sigue funcionando y no se reescribe', async () => {
    const { prisma, servicio } = montar(await bcrypt.hash('secreto123', 4));
    await expect(
      servicio.login('ana@correo.co', 'secreto123'),
    ).resolves.toHaveProperty('token');
    expect(prisma.usuario.update).not.toHaveBeenCalled();
  });
});
