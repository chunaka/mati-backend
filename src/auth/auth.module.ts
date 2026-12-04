import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthService } from './auth.service.js';
import { AuthController } from './auth.controller.js';
import { JwtGuard } from './jwt.guard.js';
import { RolesGuard } from './roles.guard.js';
import { secretoJwt } from './secreto-jwt.js';
import { PrismaService } from '../prisma.service.js';

@Module({
  imports: [
    JwtModule.register({
      secret: secretoJwt(),
      signOptions: { expiresIn: '30d' },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, PrismaService, JwtGuard, RolesGuard],
  exports: [AuthService, JwtModule, JwtGuard, RolesGuard],
})
export class AuthModule {}
