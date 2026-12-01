import { Controller, Post, Body, Get, Param, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { JwtGuard } from './jwt.guard.js';
import { UsuarioActual } from './usuario.decorator.js';
import type { UsuarioSesion } from './usuario-sesion.js';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('registro')
  async registrar(
    @Body() body: { nombre: string; correo: string; contrasena: string },
  ) {
    return this.authService.registrar(
      body.nombre,
      body.correo,
      body.contrasena,
    );
  }

  @Post('login')
  async login(@Body() body: { correo: string; contrasena: string }) {
    return this.authService.login(body.correo, body.contrasena);
  }

  /** `tipo` es un perfil demo de cliente, o `admin` para entrar como administrador. */
  @Post('demo/:tipo')
  async loginDemo(@Param('tipo') tipo: string) {
    return this.authService.loginDemo(tipo);
  }

  @Get('perfil')
  @UseGuards(JwtGuard)
  async perfil(@UsuarioActual() usuario: UsuarioSesion) {
    return this.authService.perfil(usuario.id);
  }
}
