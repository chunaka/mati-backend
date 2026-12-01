import {
  BadRequestException,
  ValidationPipe,
  type ValidationError,
} from '@nestjs/common';

/** Aplana los errores anidados a { "comprador.celular": "mensaje" }. */
export function aplanarErrores(
  errores: ValidationError[],
  prefijo = '',
): Record<string, string> {
  const salida: Record<string, string> = {};
  for (const e of errores) {
    const ruta = prefijo ? `${prefijo}.${e.property}` : e.property;
    if (e.constraints?.whitelistValidation)
      salida[ruta] = `El campo "${ruta}" no se admite.`;
    else if (e.constraints) salida[ruta] = Object.values(e.constraints)[0];
    if (e.children?.length)
      Object.assign(salida, aplanarErrores(e.children, ruta));
  }
  return salida;
}

/**
 * ValidationPipe global. Un 400 devuelve
 * { statusCode: 400, message: "<primer error>", errores: { campo: "mensaje" } }.
 */
export function crearValidationPipe() {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errores) => {
      const porCampo = aplanarErrores(errores);
      const [primero] = Object.values(porCampo);
      return new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        message: primero ?? 'Los datos enviados no son válidos.',
        errores: porCampo,
      });
    },
  });
}
