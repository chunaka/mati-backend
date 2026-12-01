// Reglas de la tienda portadas de mati-landing/lib/tienda.js y contenido.js.
// Precios en COP enteros. El servidor es quien calcula los totales.

export const TIENDA = {
  envio: 12000, // costo del envío nacional
  envioGratisDesde: 150000, // subtotal desde el cual el envío es gratis
  maxPorProducto: 5, // unidades máximas de un producto por pedido
  bancosPse: [
    'Bancolombia',
    'Banco de Bogotá',
    'Davivienda',
    'BBVA',
    'Banco de Occidente',
    'Nequi',
    'Daviplata',
  ],
  tarjetaRechazada: '4000000000000002', // tarjeta de prueba que el pago simulado rechaza
} as const;

export const METODOS_PAGO = ['tarjeta', 'pse', 'nequi'] as const;
export type MetodoPago = (typeof METODOS_PAGO)[number];

export const soloDigitos = (s: unknown): string =>
  typeof s === 'string' || typeof s === 'number'
    ? String(s).replace(/\D/g, '')
    : '';

/** Algoritmo de Luhn: el dígito de control de las tarjetas reales. */
export function luhnValido(numero: unknown): boolean {
  const d = soloDigitos(numero);
  if (d.length < 13 || d.length > 19) return false;
  let suma = 0;
  for (let i = 0; i < d.length; i++) {
    let x = Number(d[d.length - 1 - i]);
    if (i % 2 === 1) {
      x *= 2;
      if (x > 9) x -= 9;
    }
    suma += x;
  }
  return suma % 10 === 0;
}

/** Vencimiento MM/AA. La tarjeta sirve hasta el último día de su mes. */
export function vencimientoValido(
  vencimiento: unknown,
  ahora = new Date(),
): boolean {
  const m = /^(\d{2})\s*\/\s*(\d{2})$/.exec(
    typeof vencimiento === 'string' ? vencimiento.trim() : '',
  );
  if (!m) return false;
  const mes = Number(m[1]);
  const anio = 2000 + Number(m[2]);
  if (mes < 1 || mes > 12) return false;
  return new Date(anio, mes, 1) > ahora;
}

export interface ProductoCatalogo {
  id: string;
  nombre: string;
  precio: number;
  precioPreventa: number | null;
}

export interface LineaPedido {
  productoId: string;
  cantidad: number;
}

/** Une líneas repetidas del mismo producto sumando sus cantidades. */
export function unirLineas(lineas: LineaPedido[]): LineaPedido[] {
  const cantidades = new Map<string, number>();
  for (const l of lineas)
    cantidades.set(
      l.productoId,
      (cantidades.get(l.productoId) ?? 0) + l.cantidad,
    );
  return [...cantidades].map(([productoId, cantidad]) => ({
    productoId,
    cantidad,
  }));
}

/** Mismo cálculo de calcularTotales() del front: precio de preventa si existe y envío gratis desde el umbral. */
export function calcularTotales(
  catalogo: Map<string, ProductoCatalogo>,
  lineas: LineaPedido[],
) {
  const items = lineas.map(({ productoId, cantidad }) => {
    const p = catalogo.get(productoId)!;
    return {
      productoId,
      nombre: p.nombre,
      cantidad,
      precioUnitario: p.precioPreventa ?? p.precio,
    };
  });
  const subtotal = items.reduce((s, i) => s + i.precioUnitario * i.cantidad, 0);
  const envio =
    subtotal === 0 || subtotal >= TIENDA.envioGratisDesde ? 0 : TIENDA.envio;
  return { items, subtotal, envio, total: subtotal + envio };
}
