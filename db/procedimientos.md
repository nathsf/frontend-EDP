# Procedimientos almacenados

Las reglas de matrícula, cupo, estados e intentos viven en MySQL. Se crean con la migración `0002_procedimientos_almacenados.sql` (`pnpm db:migrate`) y el API los llama desde `apps/api/src/database/procedimientos.ts`.

| Procedimiento                                                                 | Qué hace                                                                                        | Lo usa                                                                 |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `sp_matricular_estudiante(id_estudiante, id_curso, por_admin, OUT matricula)` | Matricula o reactiva; valida estado del curso, duplicado, prerrequisitos y cupo                 | `POST /matriculas`, `POST /cursos/:id/matriculas`                      |
| `sp_validar_prerrequisitos(id_estudiante, id_curso)`                          | Rechaza si falta aprobar algún curso prerrequisito                                              | `sp_matricular_estudiante`                                             |
| `sp_validar_cupo(id_curso)`                                                   | Bloquea el curso, cuenta las matrículas activas y rechaza si no hay vacantes                    | `sp_matricular_estudiante`, `sp_cambiar_estado_matricula` al reactivar |
| `sp_cambiar_estado_matricula(id_matricula, nuevo_estado)`                     | Suspende, retira o reactiva según las transiciones permitidas                                   | `PATCH /matriculas/:id/estado`                                         |
| `sp_finalizar_matricula(id_matricula, nota_final, OUT resultado)`             | Guarda la nota y calcula APROBADO o DESAPROBADO                                                 | `PATCH /matriculas/:id/finalizar`                                      |
| `sp_publicar_curso(id_curso)`                                                 | Pasa de BORRADOR a PUBLICADO si tiene docente responsable, módulo y lección                     | `POST /cursos/:id/publicar`                                            |
| `sp_cancelar_curso(id_curso)`                                                 | Cancela un curso que no terminó                                                                 | `POST /cursos/:id/cancelar`                                            |
| `sp_registrar_intento(id_evaluacion, id_matricula, OUT intento)`              | Abre un intento o devuelve el que sigue en curso; valida matrícula, publicación, horario y tope | `POST /evaluaciones/:id/intentos`                                      |

Los permisos por rol, el código de verificación por correo, la calificación y el certificado siguen en el API.

## Errores

Cada regla se rechaza con `SIGNAL`, y el SQLSTATE indica el motivo. El API lo traduce en `common/errores.ts`.

| SQLSTATE | Motivo                   | Código del API              |
| -------- | ------------------------ | --------------------------- |
| 45000    | Regla de negocio         | `REGLA_NEGOCIO`             |
| 45404    | No encontrado            | `NO_ENCONTRADO`             |
| 45409    | Ya matriculado           | `DUPLICADO`                 |
| 45001    | Cupo lleno               | `CUPO_LLENO`                |
| 45002    | Faltan prerrequisitos    | `PRERREQUISITOS_PENDIENTES` |
| 45003    | Sin intentos disponibles | `INTENTOS_AGOTADOS`         |

## Transacciones

Los procedimientos no hacen `COMMIT`: quien llama abre y cierra la transacción. Así el API puede revertir todo si, por ejemplo, el código de verificación es incorrecto. Al llamarlos a mano usa siempre `START TRANSACTION`; sin ella, el bloqueo del cupo no dura hasta el final.

## Probarlos en MySQL Workbench

Con los datos de ejemplo de `pnpm db:reset`. El `ROLLBACK` final deja la base como estaba. Si Workbench se detiene en cada error, desmarca **Query > Stop Script Execution on Errors**.

```sql
USE escuela_digital;
SHOW PROCEDURE STATUS WHERE Db = 'escuela_digital';
SHOW CREATE PROCEDURE sp_matricular_estudiante;

START TRANSACTION;

-- ACAD-2D (curso 3) tiene 3 vacantes y 2 ocupadas: Ana (estudiante 1) toma la última.
CALL sp_matricular_estudiante(1, 3, FALSE, @matricula);
SELECT * FROM matriculas WHERE id_matricula = @matricula;

-- Error 45001: el curso alcanzó su capacidad máxima.
CALL sp_matricular_estudiante(4, 3, FALSE, @matricula2);

-- Error 45002: al estudiante 2 le falta aprobar BIM-1.
CALL sp_matricular_estudiante(2, 2, FALSE, @matricula2);

-- Suspender funciona; pasar de SUSPENDIDA a RETIRADA da error 45000.
CALL sp_cambiar_estado_matricula(4, 'SUSPENDIDA');
CALL sp_cambiar_estado_matricula(4, 'RETIRADA');

-- La nota aprobatoria de BIM-2 es 12.
CALL sp_finalizar_matricula(5, 15, @resultado);
SELECT @resultado;

ROLLBACK;
```

El usuario de la base necesita `CREATE ROUTINE`, `ALTER ROUTINE` y `EXECUTE`; `GRANT ALL PRIVILEGES ON escuela_digital.*` los incluye.
