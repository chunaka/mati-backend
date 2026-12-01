import { Transform } from 'class-transformer';
import {
  IsIn,
  IsString,
  Matches,
  MinLength,
  ValidateIf,
} from 'class-validator';
import {
  METODOS_PAGO,
  TIENDA,
  soloDigitos,
  type MetodoPago,
} from '../tienda.js';
import { EsTarjetaLuhn, EsVencimientoVigente } from './validadores.js';

const digitos = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? soloDigitos(value) : value;

/** Datos del medio de pago. Solo se exigen los campos del método elegido. */
export class PagoDto {
  @IsIn(METODOS_PAGO, {
    message: 'Elige cómo quieres pagar (tarjeta, pse o nequi).',
  })
  metodo: MetodoPago;

  // tarjeta
  @ValidateIf((o: PagoDto) => o.metodo === 'tarjeta')
  @IsString({ message: 'Escribe el nombre como aparece en la tarjeta.' })
  @MinLength(3, { message: 'Escribe el nombre como aparece en la tarjeta.' })
  titular?: string;

  @ValidateIf((o: PagoDto) => o.metodo === 'tarjeta')
  @Transform(digitos)
  @EsTarjetaLuhn({ message: 'El número de la tarjeta no es válido.' })
  numero?: string;

  @ValidateIf((o: PagoDto) => o.metodo === 'tarjeta')
  @EsVencimientoVigente({
    message: 'Usa el formato MM/AA y una fecha que no haya pasado.',
  })
  vencimiento?: string;

  @ValidateIf((o: PagoDto) => o.metodo === 'tarjeta')
  @Matches(/^\d{3,4}$/, { message: 'El CVV son 3 o 4 dígitos.' })
  cvv?: string;

  // pse
  @ValidateIf((o: PagoDto) => o.metodo === 'pse')
  @IsIn([...TIENDA.bancosPse], { message: 'Elige tu banco de la lista.' })
  banco?: string;

  // nequi
  @ValidateIf((o: PagoDto) => o.metodo === 'nequi')
  @Transform(digitos)
  @Matches(/^3\d{9}$/, { message: 'Escribe el celular de tu cuenta Nequi.' })
  celularNequi?: string;
}
