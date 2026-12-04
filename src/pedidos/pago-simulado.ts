import { randomBytes } from 'node:crypto';
import type { PagoDto } from './dto/pago.dto.js';
import { TIENDA, soloDigitos } from './tienda.js';

export interface ResultadoPago {
  aprobado: boolean;
  motivo: string | null;
  referencia: string;
  ultimos4: string | null;
}

/**
 * Pasarela simulada (portada de lib/tienda.js): aprueba todo salvo la tarjeta de prueba de rechazo.
 * Solo devuelve la referencia y los últimos 4 dígitos; el número completo y el CVV nunca se guardan (RF-3.6).
 */
export function procesarPagoSimulado(pago: PagoDto): ResultadoPago {
  const referencia = 'PAY-' + randomBytes(5).toString('hex').toUpperCase();
  let ultimos4: string | null = null;
  let aprobado = true;
  let motivo: string | null = null;

  if (pago.metodo === 'tarjeta') {
    const d = soloDigitos(pago.numero);
    ultimos4 = d.slice(-4);
    if (d === TIENDA.tarjetaRechazada) {
      aprobado = false;
      motivo = 'El banco rechazó la transacción por fondos insuficientes.';
    }
  } else if (pago.metodo === 'nequi') {
    ultimos4 = soloDigitos(pago.celularNequi).slice(-4);
  }
  return { aprobado, motivo, referencia, ultimos4 };
}
