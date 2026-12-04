/** JWT_SECRET es obligatorio: sin él la app no arranca (RNF-5). */
export function secretoJwt(): string {
  const secreto = process.env.JWT_SECRET;
  if (!secreto) {
    throw new Error(
      'Falta la variable de entorno JWT_SECRET. Defínela antes de arrancar el backend.',
    );
  }
  return secreto;
}
