export type EstadoPedido =
  'CREADO' | 'CONFIRMADO' | 'EN_DESPACHO' | 'ENTREGADO' | 'CANCELADO';
export type ActorRol = 'SISTEMA' | 'CLIENTE' | 'ADMIN';

/** Máquina de estados (RF-4): desde, hacia y quién puede hacerla. */
export const TRANSICIONES: ReadonlyArray<{
  desde: EstadoPedido;
  hacia: EstadoPedido;
  actores: readonly ActorRol[];
}> = [
  { desde: 'CREADO', hacia: 'CONFIRMADO', actores: ['SISTEMA'] },
  { desde: 'CREADO', hacia: 'CANCELADO', actores: ['SISTEMA'] },
  { desde: 'CONFIRMADO', hacia: 'EN_DESPACHO', actores: ['ADMIN'] },
  { desde: 'CONFIRMADO', hacia: 'CANCELADO', actores: ['CLIENTE', 'ADMIN'] },
  { desde: 'EN_DESPACHO', hacia: 'ENTREGADO', actores: ['ADMIN', 'CLIENTE'] },
];

export function puedeTransicionar(
  desde: EstadoPedido,
  hacia: EstadoPedido,
  actorRol: ActorRol,
): boolean {
  return TRANSICIONES.some(
    (t) =>
      t.desde === desde && t.hacia === hacia && t.actores.includes(actorRol),
  );
}
