import {
  puedeTransicionar,
  TRANSICIONES,
  type ActorRol,
  type EstadoPedido,
} from './estados.js';

const ESTADOS: EstadoPedido[] = [
  'CREADO',
  'CONFIRMADO',
  'EN_DESPACHO',
  'ENTREGADO',
  'CANCELADO',
];
const ACTORES: ActorRol[] = ['SISTEMA', 'CLIENTE', 'ADMIN'];

describe('puedeTransicionar', () => {
  const validas = new Set<string>();
  for (const t of TRANSICIONES)
    for (const a of t.actores) validas.add(`${t.desde}>${t.hacia}>${a}`);

  it('permite exactamente las transiciones de la tabla del spec', () => {
    expect([...validas].sort()).toEqual(
      [
        'CREADO>CONFIRMADO>SISTEMA',
        'CREADO>CANCELADO>SISTEMA',
        'CONFIRMADO>EN_DESPACHO>ADMIN',
        'CONFIRMADO>CANCELADO>CLIENTE',
        'CONFIRMADO>CANCELADO>ADMIN',
        'EN_DESPACHO>ENTREGADO>ADMIN',
        'EN_DESPACHO>ENTREGADO>CLIENTE',
      ].sort(),
    );
  });

  it('todas las combinaciones desde/hacia/actor: las válidas dan true y el resto false', () => {
    for (const d of ESTADOS)
      for (const h of ESTADOS)
        for (const a of ACTORES) {
          expect(puedeTransicionar(d, h, a), `${d}>${h}>${a}`).toBe(
            validas.has(`${d}>${h}>${a}`),
          );
        }
  });

  it('ENTREGADO y CANCELADO son finales', () => {
    for (const h of ESTADOS)
      for (const a of ACTORES) {
        expect(puedeTransicionar('ENTREGADO', h, a)).toBe(false);
        expect(puedeTransicionar('CANCELADO', h, a)).toBe(false);
      }
  });
});
