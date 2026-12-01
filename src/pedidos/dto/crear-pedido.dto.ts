import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, ValidateNested } from 'class-validator';
import { CompradorDto } from './comprador.dto.js';
import { LineaDto } from './linea.dto.js';
import { PagoDto } from './pago.dto.js';

export class CrearPedidoDto {
  @IsArray({ message: 'Envía las líneas del pedido.' })
  @ArrayMinSize(1, { message: 'Tu carrito está vacío.' })
  @ValidateNested({ each: true })
  @Type(() => LineaDto)
  items: LineaDto[];

  @ValidateNested()
  @Type(() => CompradorDto)
  comprador: CompradorDto;

  @ValidateNested()
  @Type(() => PagoDto)
  pago: PagoDto;
}
