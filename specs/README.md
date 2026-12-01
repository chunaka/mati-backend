# Specs (Spec-Driven Development)

Cada cambio relevante parte de un spec aprobado antes de escribir código:

1. `requirements.md`: qué y por qué (requisitos con criterios de aceptación).
2. `design.md`: cómo (modelo de datos, API, decisiones).
3. `tasks.md`: plan de implementación trazable a los requisitos.

Los specs abarcan este backend y el frontend ([mati-landing](https://github.com/chunaka/mati-landing)).

## Control de versiones

- `main`/`master` es la rama estable. Cada fase se trabaja en una rama `feat/...` o `docs/...` y entra por PR.
- Se hacen **commits atómicos**: un cambio lógico por commit, que compila y pasa las pruebas.
- Los mensajes siguen Conventional Commits en español y citan el requisito, p. ej.
  `feat(pedidos): crear pedido en transacción con descuento de stock (RF-3.4)`.
