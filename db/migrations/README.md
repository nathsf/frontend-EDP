# Migraciones

Las genera Drizzle desde `apps/api/src/database/schema.ts` y las aplica el API:

```bash
pnpm db:migrate        # aplica las pendientes (crea las tablas la primera vez)
pnpm db:reset          # solo desarrollo: borra la base, migra y carga los datos de prueba
pnpm --filter @escuela/api db:generate --name <cambio>   # después de editar schema.ts
```

- `0000_inicial.sql`: 28 tablas del modelo `escuela_digital` (usuarios y roles, cursos, programas, contenido, matrículas, sesiones y asistencia, evaluaciones e intentos, certificados, anuncios), los CHECK, los tokens de sesión y recuperación, los códigos de verificación y la auditoría.
- `0001_consultas_identidad.sql`: caché de respuestas de RENIEC/SUNAT (apiperu.pe).
- `0002_procedimientos_almacenados.sql`: procedimientos de matrícula, cupo, estados e intentos ([guía](../procedimientos.md)).
- `0003_cronograma_pagos.sql`: plan de pagos por programa, cronogramas por estudiante, cuotas y pagos.
- `0004_acceso_cursos_pago.sql`: marca para deshabilitar a mano los cursos de un programa por pagos pendientes.
- `0005_pagos_por_curso.sql`: los planes y cronogramas de pago pueden ser de un programa o de un curso.
- `0006_frecuencia_pagos.sql`: frecuencia de las cuotas del plan (cada 15 días o cada mes).

Las reglas de cupo, prerrequisitos, estados, resultado de la matrícula e intentos están en procedimientos almacenados. La emisión y anulación de certificados y la calificación las hace el API, dentro de la misma transacción.

Drizzle no genera procedimientos desde `schema.ts`. Para cambiar uno, crea una migración vacía con `pnpm --filter @escuela/api db:generate --custom --name <cambio>` y vuelve a crearlo ahí con `DROP PROCEDURE IF EXISTS` y `CREATE PROCEDURE`. No uses `DELIMITER`: separa las sentencias con `--> statement-breakpoint`.

Cada cambio a la base es una migración nueva; no se editan las ya aplicadas. `meta/` lo usa Drizzle para calcular la siguiente.
