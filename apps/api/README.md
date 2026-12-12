# @escuela/api

API REST bajo `/api/v1` con NestJS 12, Drizzle ORM sobre MySQL 8, JWT propio (`@nestjs/jwt` + argon2), Redis + BullMQ y archivos en S3/R2.

Todavía no está implementado. La estructura acordada (sección 8 del análisis) es:

```
src/
├── main.ts                # prefijo /api/v1, CORS, cookies
├── app.module.ts
├── config/                # variables de entorno validadas con Zod
├── database/              # mysql2 + Drizzle, schema/, db-error.mapper.ts
├── common/                # guards, decorators (@Roles, @UsuarioActual, @Publico), filters, interceptors
├── modules/               # auth, usuarios, docentes, estudiantes, cursos, contenido, matriculas,
│                          # sesiones, evaluaciones, intentos, certificados, anuncios, archivos
└── jobs/                  # correos, certificados, cierre-intentos, estados-por-fecha
```

## Contrato con el frontend

El frontend (`apps/web`) ya consume estas rutas. Mientras el API no exista, usa un API simulado en memoria
(`apps/web/src/mocks/`), que es la referencia de qué devuelve cada endpoint:

| Método y ruta                                                                                                      | Quién                                |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| `POST /auth/login`, `/auth/registro`, `/auth/refresh`, `/auth/logout`, `/auth/recuperar`                           | Público                              |
| `GET /auth/yo`, `PATCH /auth/perfil`                                                                               | Autenticado                          |
| `GET /tipos-documento`                                                                                             | Público                              |
| `GET /cursos`, `GET /cursos/:codigo`                                                                               | Público (solo publicados o en curso) |
| `GET /admin/cursos`, `POST /cursos`, `PATCH /cursos/:id`, `POST /cursos/:id/publicar`, `POST /cursos/:id/cancelar` | Admin                                |
| `PUT /cursos/:id/docentes`, `PUT /cursos/:id/prerrequisitos`                                                       | Admin                                |
| `GET /usuarios`, `POST /usuarios`, `PATCH /usuarios/:id/estado`, `GET /docentes`                                   | Admin                                |
| `GET /cursos/:id/modulos`                                                                                          | Matriculados y docentes del curso    |
| `POST /cursos/:id/modulos`, `POST /modulos/:id/lecciones`, `PATCH /modulos/:id/orden`, `DELETE /lecciones/:id`     | Docente del curso                    |
| `POST /matriculas`, `GET /mis-matriculas`, `PUT /matriculas/:id/progreso/:idLeccion`                               | Estudiante                           |
| `GET /matriculas`, `PATCH /matriculas/:id/estado`                                                                  | Admin                                |
| `GET /cursos/:id/matriculas`, `PATCH /matriculas/:id/finalizar`                                                    | Docente responsable                  |
| `GET /mis-cursos-docente`                                                                                          | Docente                              |
| `GET /cursos/:id/sesiones`, `POST /cursos/:id/sesiones`, `PATCH /sesiones/:id/grabacion`                           | Matriculados / docente               |
| `GET /sesiones/:id/asistencias`, `PUT /sesiones/:id/asistencias`                                                   | Docente del curso                    |
| `GET /cursos/:id/evaluaciones`, `POST /cursos/:id/evaluaciones`, `GET /evaluaciones/:id`                           | Matriculados / docente               |
| `POST /evaluaciones/:id/preguntas`, `DELETE /preguntas/:id`, `POST /evaluaciones/:id/publicar`                     | Docente del curso                    |
| `POST /evaluaciones/:id/intentos`, `PUT /intentos/:id/respuestas/:idPregunta`, `POST /intentos/:id/entregar`       | Estudiante                           |
| `GET /mis-intentos`                                                                                                | Estudiante                           |
| `GET /por-calificar`, `PATCH /respuestas/:id/calificacion`                                                         | Docente                              |
| `GET /mis-certificados`, `GET /certificados`, `POST /certificados/:id/anular`                                      | Estudiante / Admin                   |
| `GET /certificados/validar/:codigo`                                                                                | Público                              |
| `GET /cursos/:id/anuncios`, `POST /cursos/:id/anuncios`                                                            | Matriculados / docente o admin       |
| `GET /admin/tipos-documento`, `PATCH /tipos-documento/:id` (habilitar o inhabilitar)                               | Admin                                |
| `GET /consultas/:tipo/:numero` (DNI → RENIEC, RUC10/RUC20 → SUNAT; en el API real, con un proveedor y caché)       | Autenticado o registro               |
| `GET /programas`, `GET /admin/programas`, `POST /programas`, `PATCH /programas/:id`, `DELETE /programas/:id`       | Público / Admin                      |
| `GET /estudiantes`, `POST /cursos/:id/matriculas` (`{ idsEstudiantes }`, resultado por estudiante)                 | Admin                                |
| `POST /verificaciones` (envía un código de 6 dígitos al correo del admin, vence en 10 min)                         | Admin                                |
| `PATCH /lecciones/:id`, `POST /lecciones/:id/materiales`, `DELETE /materiales/:id`, `PATCH /preguntas/:id`         | Docente del curso                    |
| `GET /mi-agenda?desde=AAAA-MM-DD&hasta=AAAA-MM-DD` (clases y evaluaciones para el calendario)                      | Estudiante / Docente                 |
| `GET /admin/resumen`                                                                                               | Admin                                |

`PATCH /matriculas/:id/estado` exige `codigo` cuando un admin pasa una matrícula a SUSPENDIDA o RETIRADA. `GET /cursos` acepta `modalidad` y `programa`. Los certificados se generan hoy en el navegador (`apps/web/src/features/certificados/pdf.ts`); el API debe generarlos igual en un job y devolver `urlPdf`.

Errores: siempre `{ codigo, mensaje }` (ver `packages/shared/src/errores.ts`).
