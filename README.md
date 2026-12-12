# Escuela Digital LMS

Plataforma de aprendizaje de la **Escuela de Construcción Digital E.I.R.L.**: cursos BIM con clases en vivo, grabaciones, evaluaciones, notas y certificados verificables.

Monorepo TypeScript con pnpm:

```
apps/
├── web/        React 19 + Vite, TanStack Router y Query, Tailwind v4 + componentes estilo shadcn/ui, React Hook Form + Zod
└── api/        NestJS 12 + Drizzle (MySQL 8) + BullMQ. Pendiente: hoy solo describe el contrato
packages/
└── shared/     Esquemas Zod, tipos y enums compartidos por web y api
db/
├── migrations/ 0001_inicial.sql (escuela_digital_v2_corregido.sql) y siguientes
└── seeds/
docker-compose.yml   MySQL 8 + Redis para desarrollo
```

## Empezar

Requisitos: Node 22 o superior y pnpm 10 (`corepack enable`).

```bash
pnpm install
pnpm dev            # http://localhost:5173
```

Mientras no exista el backend, el frontend usa un **API simulado en memoria** (`apps/web/src/mocks/`) que responde las mismas rutas de `/api/v1` y aplica las reglas que hoy garantizan los triggers de MySQL: cupo, prerrequisitos, resultado APROBADO/DESAPROBADO, emisión y anulación de certificados, intentos por evaluación, etc. Los datos se guardan en `localStorage`; para empezar de cero, borra el almacenamiento del sitio.

Cuentas de prueba (contraseña `Escuela2026`):

| Rol                           | Correo                         |
| ----------------------------- | ------------------------------ |
| Estudiante                    | `estudiante@escueladigital.pe` |
| Estudiante sin BIM 1 aprobado | `jorge.huanca@correo.pe`       |
| Docente responsable           | `docente@escueladigital.pe`    |
| Administrador                 | `admin@escueladigital.pe`      |

Para usar el API real cuando exista, crea `apps/web/.env.local` con `VITE_API_MOCK=false`; Vite redirige `/api` a `http://localhost:3000`.

## Comandos

| Comando                | Qué hace                           |
| ---------------------- | ---------------------------------- |
| `pnpm dev`             | Levanta el frontend                |
| `pnpm typecheck`       | Revisa tipos en todos los paquetes |
| `pnpm test`            | Pruebas con Vitest                 |
| `pnpm build`           | Compila todo                       |
| `docker compose up -d` | MySQL 8 y Redis para el backend    |

## Pantallas

| Rol        | Rutas                                                                                                                                                                                                                                                 |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Público    | `/` catálogo · `/cursos/:codigo` detalle y matrícula · `/validar-certificado` · `/login` · `/registro` · `/recuperar`                                                                                                                                 |
| Estudiante | `/estudiante` mis cursos · `/estudiante/cursos/:id` aula (contenido, clases y grabaciones, evaluaciones, anuncios) · `/estudiante/evaluaciones/:id` rendir con temporizador · notas · certificados · perfil y documento                               |
| Docente    | `/docente` mis cursos · `/docente/cursos/:id` editor de contenido (arrastrar para reordenar), sesiones y asistencia, grabaciones, evaluaciones, notas finales y cierre, anuncios · `/docente/evaluaciones/:id` constructor · `/docente/por-calificar` |
| Admin      | `/admin` panel y ocupación · usuarios y docentes · cursos (crear, docentes, prerrequisitos, publicar) · matrículas (suspender, reactivar) · certificados (emitir, anular) · tipos de documento                                                        |

Las áreas privadas usan rutas con prefijo (`/estudiante`, `/docente`, `/admin`) en lugar de layouts sin ruta, para que un mismo camino como `/cursos/:id` no choque entre roles. Cada layout exige su rol en `beforeLoad`.

## Organización del frontend

```
apps/web/src/
├── routes/          una ruta por archivo (TanStack Router); solo arman la página
├── features/        una carpeta por área: auth, cursos, contenido, matriculas, sesiones,
│                    evaluaciones, certificados, anuncios, usuarios (api.ts con hooks de TanStack Query + components/)
├── components/      ui/ (botones, tablas, diálogos…) y layout/ (encabezado público, barra lateral por rol)
├── lib/             api-client (token + renovación), query-client, fechas (UTC a hora de Lima), permisos, guards
├── mocks/           API simulado y datos de ejemplo
└── styles/          tema visual de la escuela
```

Identidad visual tomada del sitio de la escuela: fondo negro con líneas de circuito turquesa, marcos negros con borde blanco fino, botones con contorno turquesa, píldoras blancas y títulos en Montserrat.

## Plan por fases

El frontend de cada fase ya está hecho contra el API simulado; falta el backend de cada una.

0. Base: monorepo, Docker, migración inicial, CI
1. Autenticación y roles
2. Catálogo, cursos y prerrequisitos
3. Matrícula
4. Contenido y progreso
5. Evaluaciones e intentos
6. Clases en vivo y asistencia
7. Cierre, notas y certificados
8. Anuncios, reportes y producción
