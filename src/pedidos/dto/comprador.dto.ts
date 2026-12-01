import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { soloDigitos } from '../tienda.js';

const limpiar = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const digitos = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? soloDigitos(value) : value;

export class CompradorDto {
  @Transform(limpiar)
  @IsString({ message: 'Escribe el nombre de quien recibe.' })
  @MinLength(3, { message: 'El nombre debe tener al menos 3 caracteres.' })
  nombre: string;

  @Transform(digitos)
  @Matches(/^\d{6,10}$/, {
    message: 'El documento (CC) debe tener entre 6 y 10 dígitos.',
  })
  documento: string;

  @Transform(limpiar)
  @IsEmail({}, { message: 'Escribe un correo válido.' })
  correo: string;

  @Transform(digitos)
  @Matches(/^3\d{9}$/, {
    message: 'Escribe un celular de 10 dígitos que empiece por 3.',
  })
  celular: string;

  @Transform(limpiar)
  @IsString({ message: 'Escribe el departamento.' })
  @MinLength(3, { message: 'Escribe el departamento.' })
  departamento: string;

  @Transform(limpiar)
  @IsString({ message: 'Escribe la ciudad.' })
  @MinLength(3, { message: 'Escribe la ciudad.' })
  ciudad: string;

  @Transform(limpiar)
  @IsString({ message: 'Escribe la dirección completa.' })
  @MinLength(6, { message: 'Escribe la dirección completa.' })
  direccion: string;

  @IsOptional()
  @Transform(limpiar)
  @IsString({ message: 'Las notas deben ser texto.' })
  @MaxLength(200, { message: 'Las notas admiten hasta 200 caracteres.' })
  notas?: string;
}
