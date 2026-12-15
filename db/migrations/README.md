# Migraciones

Las genera Drizzle desde `apps/api/src/database/schema.ts` y las aplica el API:

```bash
pnpm db:migrate        # aplica las pendientes (crea las tablas la primera vez)
pnpm db:reset          # solo desarrollo: borra la base, migra y carga los datos de prueba
pnpm --filter @escuela/api db:generate --name <cambio>   # después de editar schema.ts
```

- `0000_inicial.sql`: 28 tablas del modelo `escuela_digital` (usuarios y roles, cursos, programas, contenido, matrículas, sesiones y asistencia, evaluaciones e intentos, certificados, anuncios), los CHECK, los tokens de sesión y recuperación, los códigos de verificación y la auditoría.
- `0001_consultas_identidad.sql`: caché de respuestas de RENIEC/SUNAT (apiperu.pe).

Las reglas que el modelo original resolvía con triggers y `sp_registrar_intento` (cupo, prerrequisitos, resultado de la matrícula, emisión y anulación de certificados, intentos por evaluación) las aplica el API dentro de transacciones, con bloqueo de fila donde hay concurrencia (cupo e intentos). Así se prueban con las pruebas e2e y no dependen de MySQL.

Cada cambio a la base es una migración nueva; no se editan las ya aplicadas. `meta/` lo usa Drizzle para calcular la siguiente.
