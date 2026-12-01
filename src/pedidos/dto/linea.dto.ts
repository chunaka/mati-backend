import { IsInt, IsString, Max, Min } from 'class-validator';
import { TIENDA } from '../tienda.js';

export class LineaDto {
  @IsString({ message: 'Indica el producto.' })
  productoId: string;

  @IsInt({ message: 'La cantidad debe ser un número entero.' })
  @Min(1, { message: 'La cantidad mínima es 1.' })
  @Max(TIENDA.maxPorProducto, {
    message: `Máximo ${TIENDA.maxPorProducto} unidades por producto.`,
  })
  cantidad: number;
}
