import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma.service.js';
import bcrypt from 'bcryptjs';
import { coincideScrypt, esHashLegado } from './hash-legado.js';

const incluirMaterasLogin = {
  materas: {
    include: {
      alertas: { where: { activa: true } },
      mediciones: { orderBy: { creadoEn: 'desc' as const }, take: 24 },
    },
  },
};

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  /** Firma el JWT con sub, email y rol, y arma la respuesta de sesión. */
  private sesion(usuario: {
    id: string;
    nombre: string;
    correo: string;
    rol: 'CLIENTE' | 'ADMIN';
    perfilDemo: string | null;
    esDemo: boolean;
    tipoDemo: string | null;
    materas?: unknown[];
  }) {
    const token = this.jwtService.sign({
      sub: usuario.id,
      email: usuario.correo,
      rol: usuario.rol,
    });
    return {
      token,
      usuario: {
        id: usuario.id,
        nombre: usuario.nombre,
        correo: usuario.correo,
        rol: usuario.rol,
        perfilDemo: usuario.perfilDemo,
        esDemo: usuario.esDemo,
        tipoDemo: usuario.tipoDemo,
        materas: usuario.materas ?? [],
      },
    };
  }

  async registrar(nombre: string, correo: string, contrasena: string) {
    const email = correo.trim().toLowerCase();
    const existe = await this.prisma.usuario.findUnique({
      where: { correo: email },
    });
    if (existe) {
      throw new ConflictException('Ya existe una cuenta con este correo.');
    }

    const contrasenaHash = await bcrypt.hash(contrasena, 10);
    const usuario = await this.prisma.usuario.create({
      data: { nombre: nombre.trim(), correo: email, contrasenaHash },
    });
    return this.sesion(usuario);
  }

  async login(correo: string, contrasena: string) {
    const email = correo.trim().toLowerCase();
    const usuario = await this.prisma.usuario.findUnique({
      where: { correo: email },
      include: incluirMaterasLogin,
    });

    if (!usuario) {
      throw new UnauthorizedException('Correo o contraseña incorrectos.');
    }

    let valida: boolean;
    if (esHashLegado(usuario.contrasenaHash)) {
      // Cuenta importada del JSON: se verifica con scrypt y, si coincide, se vuelve a cifrar con bcrypt (RF-9.2).
      valida = coincideScrypt(contrasena, usuario.contrasenaHash);
      if (valida) {
        await this.prisma.usuario.update({
          where: { id: usuario.id },
          data: { contrasenaHash: await bcrypt.hash(contrasena, 10) },
        });
      }
    } else {
      valida = await bcrypt.compare(contrasena, usuario.contrasenaHash);
    }
    if (!valida) {
      throw new UnauthorizedException('Correo o contraseña incorrectos.');
    }

    return this.sesion(usuario);
  }

  async loginDemo(tipo: string = 'viajero') {
    const usuario =
      tipo === 'admin'
        ? await this.prisma.usuario.findFirst({
            where: { rol: 'ADMIN' },
            include: incluirMaterasLogin,
          })
        : await this.prisma.usuario.findFirst({
            where: { tipoDemo: tipo, esDemo: true },
            include: incluirMaterasLogin,
          });

    if (!usuario) {
      throw new BadRequestException(
        `No se encontró cuenta demo para el tipo [${tipo}]`,
      );
    }
    return this.sesion(usuario);
  }

  async perfil(usuarioId: string) {
    const usuario = await this.prisma.usuario.findUnique({
      where: { id: usuarioId },
      include: incluirMaterasLogin,
    });
    if (!usuario) throw new UnauthorizedException('La cuenta ya no existe.');
    const { contrasenaHash: _omitida, ...publico } = usuario;
    return publico;
  }
}
