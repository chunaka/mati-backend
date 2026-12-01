import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export const ESTADOS_PEDIDO = [
  'CREADO',
  'CONFIRMADO',
  'EN_DESPACHO',
  'ENTREGADO',
  'CANCELADO',
] as const;

const limpiar = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CambiarEstadoDto {
  @IsIn(ESTADOS_PEDIDO, { message: 'El estado de destino no es válido.' })
  hacia: (typeof ESTADOS_PEDIDO)[number];

  @IsOptional()
  @Transform(limpiar)
  @IsString({ message: 'La transportadora debe ser texto.' })
  @MaxLength(80, { message: 'La transportadora admite hasta 80 caracteres.' })
  transportadora?: string;

  @IsOptional()
  @Transform(limpiar)
  @IsString({ message: 'La guía debe ser texto.' })
  @MaxLength(80, { message: 'La guía admite hasta 80 caracteres.' })
  guia?: string;

  @IsOptional()
  @Transform(limpiar)
  @IsString({ message: 'La nota debe ser texto.' })
  @MaxLength(300, { message: 'La nota admite hasta 300 caracteres.' })
  nota?: string;
}
