import { scryptSync, timingSafeEqual } from 'node:crypto';

// Las cuentas importadas del JSON del front (RF-9) guardan su hash como `scrypt:<sal>:<hash>`.
const PREFIJO = 'scrypt:';

export const esHashLegado = (hash: string): boolean => hash.startsWith(PREFIJO);

/** Verifica una contraseña contra un hash `scrypt:<sal>:<hash>` (el formato de lib/usuarios.js del front). */
export function coincideScrypt(
  contrasena: string,
  hashGuardado: string,
): boolean {
  const [sal, hash] = hashGuardado.slice(PREFIJO.length).split(':');
  if (!sal || !hash) return false;
  const esperado = Buffer.from(hash, 'hex');
  const calculado = scryptSync(contrasena, sal, 64);
  return (
    esperado.length === calculado.length && timingSafeEqual(esperado, calculado)
  );
}
