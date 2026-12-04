import { Transform } from 'class-transformer';
import { IsEmail, IsString, MinLength } from 'class-validator';

const limpiar = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class RegistroDto {
  @Transform(limpiar)
  @IsString({ message: 'Escribe tu nombre.' })
  @MinLength(2, { message: 'Escribe tu nombre.' })
  nombre: string;

  @Transform(limpiar)
  @IsEmail({}, { message: 'Escribe un correo válido.' })
  correo: string;

  @IsString({ message: 'Escribe una contraseña.' })
  @MinLength(8, { message: 'La contraseña debe tener mínimo 8 caracteres.' })
  contrasena: string;
}

export class LoginDto {
  @IsString({ message: 'Escribe tu correo.' })
  @MinLength(1, { message: 'Escribe tu correo.' })
  correo: string;

  @IsString({ message: 'Escribe tu contraseña.' })
  @MinLength(1, { message: 'Escribe tu contraseña.' })
  contrasena: string;
}
