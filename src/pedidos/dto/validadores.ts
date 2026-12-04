import { registerDecorator, type ValidationOptions } from 'class-validator';
import { luhnValido, vencimientoValido } from '../tienda.js';

function validador(
  nombre: string,
  prueba: (valor: unknown) => boolean,
  opciones?: ValidationOptions,
) {
  return (objeto: object, propiedad: string) =>
    registerDecorator({
      name: nombre,
      target: objeto.constructor,
      propertyName: propiedad,
      options: opciones,
      validator: { validate: prueba },
    });
}

export const EsTarjetaLuhn = (opciones?: ValidationOptions) =>
  validador('esTarjetaLuhn', luhnValido, opciones);
export const EsVencimientoVigente = (opciones?: ValidationOptions) =>
  validador('esVencimientoVigente', (v) => vencimientoValido(v), opciones);
