import { BadRequestException } from '@nestjs/common';
import { crearValidationPipe } from '../../validacion.js';
import { CrearPedidoDto } from './crear-pedido.dto.js';

const pipe = crearValidationPipe();
const validar = (cuerpo: unknown) =>
  pipe.transform(cuerpo, { type: 'body', metatype: CrearPedidoDto });

const valido = () => ({
  items: [{ productoId: 'mati-premium', cantidad: 2 }],
  comprador: {
    nombre: 'Ana Pérez',
    documento: '1.234.567',
    correo: 'ana@correo.co',
    celular: '300 123 4567',
    departamento: 'Antioquia',
    ciudad: 'Medellín',
    direccion: 'Calle 10 # 20-30',
  },
  pago: {
    metodo: 'tarjeta',
    titular: 'ANA PEREZ',
    numero: '4242 4242 4242 4242',
    vencimiento: '12/99',
    cvv: '123',
  },
});

async function errores(cuerpo: unknown) {
  try {
    await validar(cuerpo);
  } catch (e) {
    expect(e).toBeInstanceOf(BadRequestException);
    return (e as BadRequestException).getResponse() as {
      message: string;
      errores: Record<string, string>;
    };
  }
  throw new Error('Debió responder 400');
}

describe('CrearPedidoDto', () => {
  it('acepta un pedido válido y normaliza documento, celular y tarjeta', async () => {
    const dto = (await validar(valido())) as CrearPedidoDto;
    expect(dto.comprador.documento).toBe('1234567');
    expect(dto.comprador.celular).toBe('3001234567');
    expect(dto.pago.numero).toBe('4242424242424242');
  });

  it('400 con mensajes en español por campo', async () => {
    const cuerpo = valido();
    cuerpo.comprador.celular = '123';
    cuerpo.comprador.nombre = 'Al';
    cuerpo.items[0].cantidad = 9;
    const r = await errores(cuerpo);
    expect(r.errores['comprador.celular']).toBe(
      'Escribe un celular de 10 dígitos que empiece por 3.',
    );
    expect(r.errores['comprador.nombre']).toMatch(/al menos 3/);
    expect(r.errores['items.0.cantidad']).toBe(
      'Máximo 5 unidades por producto.',
    );
    expect(typeof r.message).toBe('string');
  });

  it('rechaza tarjeta con Luhn inválido y vencimiento pasado', async () => {
    const cuerpo = valido();
    cuerpo.pago.numero = '4242 4242 4242 4241';
    cuerpo.pago.vencimiento = '01/20';
    const r = await errores(cuerpo);
    expect(r.errores['pago.numero']).toBe(
      'El número de la tarjeta no es válido.',
    );
    expect(r.errores['pago.vencimiento']).toMatch(/MM\/AA/);
  });

  it('PSE exige banco de la lista y Nequi un celular', async () => {
    const a = valido();
    a.pago = { metodo: 'pse', banco: 'Banco Inventado' } as any;
    expect((await errores(a)).errores['pago.banco']).toBe(
      'Elige tu banco de la lista.',
    );
    const b = valido();
    b.pago = { metodo: 'nequi', celularNequi: '555' } as any;
    expect((await errores(b)).errores['pago.celularNequi']).toMatch(/Nequi/);
  });

  it('carrito vacío y campos desconocidos dan 400', async () => {
    const vacio = valido();
    vacio.items = [];
    expect((await errores(vacio)).errores['items']).toBe(
      'Tu carrito está vacío.',
    );
    const extra: any = valido();
    extra.total = 1;
    expect((await errores(extra)).errores['total']).toBe(
      'El campo "total" no se admite.',
    );
  });
});
