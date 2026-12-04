// Importa usuarios y pedidos del JSON del front (mati-landing/data/usuarios.json) a PostgreSQL (RF-9).
//
//   npm run importar:json -- <ruta a usuarios.json>
//
// - Conserva el id de cada usuario nuevo y su hash scrypt (se guarda como `scrypt:<sal>:<hash>`;
//   en el primer login se vuelve a cifrar con bcrypt).
// - Es idempotente: un usuario ya existente (por correo) no se modifica y un pedido ya importado
//   (por código) no se vuelve a crear. No descuenta stock.
// - Las plantas (materas) del JSON no se importan: siguen donde estaban.
import { readFile } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';

const ruta = process.argv[2];
if (!ruta) {
  console.error('Uso: npm run importar:json -- <ruta a usuarios.json>');
  process.exit(1);
}

const prisma = new PrismaClient();

// pagado -> CONFIRMADO; rechazado y cancelado -> CANCELADO.
const ESTADO = { pagado: 'CONFIRMADO', rechazado: 'CANCELADO', cancelado: 'CANCELADO' };

const NOTA = {
  pagado: 'Pago aprobado (importado)',
  rechazado: 'Pago rechazado (importado)',
  cancelado: 'Cancelado por el cliente (importado)',
};

const ACTOR = { pagado: 'SISTEMA', rechazado: 'SISTEMA', cancelado: 'CLIENTE' };

// Entradas del historial: CREADO y luego cada estado antiguo. Si no había historial, se deduce del estado.
function armarHistorial(p, usuarioId) {
  const antiguos = p.historial?.length ? p.historial : [{ estado: p.estado, fecha: p.creado }];
  const filas = [
    { desde: null, hacia: 'CREADO', actorId: null, actorRol: 'SISTEMA', nota: 'Pedido creado (importado)', creadoEn: new Date(p.creado) },
  ];
  let anterior = 'CREADO';
  for (const h of antiguos) {
    const hacia = ESTADO[h.estado];
    if (!hacia) continue;
    const cliente = ACTOR[h.estado] === 'CLIENTE';
    filas.push({
      desde: anterior,
      hacia,
      actorId: cliente ? usuarioId : null,
      actorRol: ACTOR[h.estado],
      nota: NOTA[h.estado],
      creadoEn: new Date(h.fecha || p.creado),
    });
    anterior = hacia;
  }
  return filas;
}

function ultimos4(pago = {}) {
  if (pago.ultimos4) return String(pago.ultimos4);
  const digitos = String(pago.celular || '').replace(/\D/g, '');
  return digitos ? digitos.slice(-4) : null;
}

async function main() {
  const datos = JSON.parse(await readFile(ruta, 'utf8'));
  const resumen = { usuariosNuevos: 0, usuariosExistentes: 0, pedidosNuevos: 0, pedidosExistentes: 0, omitidos: 0 };

  // id del JSON -> usuario en la BD (por correo, para no chocar con las cuentas demo del seed).
  const usuarios = new Map();
  for (const u of datos.usuarios || []) {
    const correo = String(u.correo).trim().toLowerCase();
    const existente = await prisma.usuario.findUnique({ where: { correo } });
    if (existente) {
      usuarios.set(u.id, existente);
      resumen.usuariosExistentes++;
      continue;
    }
    const creado = await prisma.usuario.create({
      data: {
        id: u.id,
        nombre: u.nombre,
        correo,
        contrasenaHash: `scrypt:${u.contrasena}`,
        perfilDemo: u.demo ? (u.rol ?? null) : null,
        esDemo: Boolean(u.demo),
        tipoDemo: u.demo ? (u.tipo ?? null) : null,
        creadoEn: u.creado ? new Date(u.creado) : undefined,
      },
    });
    usuarios.set(u.id, creado);
    resumen.usuariosNuevos++;
  }

  for (const p of datos.pedidos || []) {
    const usuario = usuarios.get(p.usuarioId);
    if (!usuario || !ESTADO[p.estado]) {
      console.warn(`  - pedido ${p.id} omitido (usuario o estado desconocido)`);
      resumen.omitidos++;
      continue;
    }
    if (await prisma.pedido.findUnique({ where: { codigo: p.id } })) {
      resumen.pedidosExistentes++;
      continue;
    }
    const envio = p.datosEnvio || {};
    const pago = p.pago || {};
    await prisma.pedido.create({
      data: {
        codigo: p.id,
        usuarioId: usuario.id,
        estado: ESTADO[p.estado],
        subtotal: p.subtotal,
        envio: p.envio,
        total: p.total,
        // El JSON antiguo no pedía documento ni departamento.
        nombre: envio.nombre || usuario.nombre,
        documento: '',
        correo: usuario.correo,
        celular: envio.telefono || '',
        departamento: '',
        ciudad: envio.ciudad || '',
        direccion: envio.direccion || '',
        notas: envio.notas || null,
        metodoPago: pago.metodo || 'tarjeta',
        referenciaPago: pago.referencia || null,
        ultimos4: ultimos4(pago),
        creadoEn: new Date(p.creado),
        items: {
          create: (p.lineas || []).map((l) => ({
            productoId: l.id,
            nombre: l.nombre,
            precioUnitario: l.precioUnitario,
            cantidad: l.cantidad,
          })),
        },
        historial: { create: armarHistorial(p, usuario.id) },
      },
    });
    resumen.pedidosNuevos++;
  }

  console.log('Importación terminada:', resumen);
}

main()
  .catch((e) => {
    console.error('Error al importar:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
