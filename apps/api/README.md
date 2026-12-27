# @escuela/api

API REST bajo `/api/v1` con NestJS 12 y Drizzle ORM sobre MySQL 8. Implementa el mismo contrato que el API simulado del frontend (`apps/web/src/mocks/servidor.ts`), con las mismas reglas de negocio.

## Arrancar en local

```bash
docker compose up -d mysql                       # o un MySQL 8 propio
cp apps/api/.env.example apps/api/.env           # ajusta DATABASE_URL si hace falta
pnpm db:reset                                    # tablas + datos de prueba (cuentas demo, clave Escuela2026)
pnpm dev:api                                     # http://localhost:3000/api/v1
```

Para que el frontend use este API: `apps/web/.env.local` con `VITE_API_MOCK=false` y `pnpm dev` (Vite redirige `/api` al puerto 3000).

## Comandos

| Comando (en `apps/api`) | Qué hace                                                    |
| ----------------------- | ----------------------------------------------------------- |
| `pnpm dev`              | Compila con Vite al guardar y reinicia el servidor          |
| `pnpm build`            | Genera `dist/main.js` (incluye `@escuela/shared`)           |
| `pnpm start`            | Corre la versión compilada                                  |
| `pnpm test`             | Pruebas e2e contra MySQL (necesitan `DATABASE_URL_PRUEBAS`) |
| `pnpm db:generate`      | Nueva migración desde `src/database/schema.ts`              |
| `pnpm db:migrate`       | Aplica migraciones pendientes                               |
| `pnpm db:reset`         | Borra la base, migra y siembra (solo desarrollo)            |

Las pruebas e2e borran la base que indiques: usa una exclusiva, por ejemplo
`DATABASE_URL_PRUEBAS=mysql://escuela:escuela@localhost:3306/escuela_digital_test pnpm test`.
Sin esa variable se omiten. En GitHub Actions corren con un MySQL 8.4 de servicio.

## Estructura

```
src/
├── main.ts, aplicacion.ts   # prefijo /api/v1, CORS con cookies, filtro de errores
├── config/                  # variables de entorno validadas con Zod
├── database/                # schema.ts (Drizzle), procedimientos.ts, conexión, migrar.ts, semilla.ts
├── common/                  # @Publico, @Roles, @UsuarioActual, ZodPipe, errores { codigo, mensaje }
├── nucleo/                  # acceso a cursos, armado de respuestas, documentos, códigos, correo
└── modulos/                 # auth, catalogos (tipos de documento, RENIEC/SUNAT, programas), cursos,
                             # usuarios, matriculas, contenido, sesiones, evaluaciones, agenda,
                             # anuncios, certificados, pagos
test/                        # e2e: api.e2e, identidad.e2e (apiperu simulado), correo.e2e (SMTP local),
                             # procedimientos.e2e y pagos.e2e
```

## Decisiones

- **Autenticación**: token de acceso JWT de 15 min en memoria del navegador y token de refresco en cookie `httpOnly` (7 días), guardado como hash y rotado en cada uso. Si alguien reusa un token ya rotado, se cierran todas las sesiones de ese usuario. Contraseñas con argon2id.
- **Roles y estado se leen de la base en cada petición**: bloquear una cuenta la saca de inmediato.
- **Validación**: los mismos esquemas Zod de `@escuela/shared` que usa el frontend.
- **Errores**: siempre `{ codigo, mensaje, detalles? }`; los errores de MySQL (1062, 1452, 3819…) se traducen en el filtro global.
- **Reglas de matrícula, cupo, estados e intentos en procedimientos almacenados** ([guía](../../db/procedimientos.md)): el API abre la transacción, los llama desde `database/procedimientos.ts` y traduce sus errores. El cupo bloquea la fila del curso (probado con matrículas simultáneas) y los intentos bloquean la matrícula.
- **Evaluaciones**: el alumno nunca recibe `esCorrecta`; el servidor controla el tiempo (duración y cierre, con 1 min de gracia) y entrega solo el intento vencido.
- **DNI y RUC (RENIEC/SUNAT)** con [apiperu.pe](https://apiperu.pe): basta poner el token en `APIPERU_TOKEN` del `.env` (nunca en el repositorio). Sin token se usa el padrón simulado. Cada respuesta se guarda en `consultas_identidad` y se reutiliza 30 días (`IDENTIDAD_CACHE_DIAS`), así un mismo documento no gasta cuota dos veces; las consultas nuevas se limitan a 15 por hora por IP porque la ruta es pública (registro). Si apiperu falla o se acaba la cuota, el API responde 503 con un mensaje para completar los datos a mano. Para probar sin gastar consultas: DNI `46789012` y RUC `20601234565` existen en el simulado (con `PROVEEDOR_IDENTIDAD=simulado`).
- **Pagos** (`modulos/pagos`): se cobra por programa completo o por curso suelto. Cada uno puede tener un plan (matrícula, precio, número de cuotas, cada 15 días o cada mes). El cronograma se genera solo al matricular, en la misma transacción y con el primer pago ese día: usa el plan del curso y, si no tiene, el de su programa. El administrador lo genera a mano para quien ya estaba matriculado; quien ya paga un programa no puede recibir otro cronograma por uno de sus cursos. Los montos se congelan al generarlo. El estado de una cuota (pendiente, en revisión, pagada, vencida) no se guarda: se calcula con sus pagos y la fecha de Lima (`packages/shared/src/pagos.ts`). El estudiante informa su pago y el administrador lo verifica o lo rechaza con un motivo. Un atraso solo muestra avisos: el administrador deshabilita o habilita a mano el curso, o todos los del programa (`cursos_deshabilitados`), y eso cierra contenido, clases y evaluaciones sin tocar la matrícula, el avance ni las notas.
- **Códigos de verificación**: 6 dígitos, guardados como hash, vencen en 10 min y se invalidan tras 5 fallos. `EXPONER_CODIGOS=true` los devuelve en la respuesta para probar sin correo (prohibido en producción).
- **Correos por SMTP** (nodemailer): con `SMTP_HOST`, `SMTP_USUARIO` y `SMTP_CLAVE` en el `.env` los códigos llegan al correo de la cuenta y ya no se devuelven en la respuesta, aunque `EXPONER_CODIGOS` esté activo. Con Gmail: `SMTP_HOST=smtp.gmail.com`, tu Gmail en `SMTP_USUARIO` y una [contraseña de aplicación](https://myaccount.google.com/apppasswords) en `SMTP_CLAVE` (requiere verificación en dos pasos). Si el envío falla, el API responde 503. Sin `SMTP_HOST` los correos solo se escriben en el log.

## Pendiente (siguientes fases)

- Cola de correos con BullMQ + Redis (hoy se envían en la misma petición).
- PDF del certificado generado en un job y subido a S3/R2 (`urlPdf`); hoy lo genera el navegador.
- Subida de archivos (imágenes de anuncios, materiales) a S3/R2; hoy se guardan URLs o una data URL reducida.
- Acceso oficial a RENIEC/SUNAT cuando la escuela lo tenga (hoy apiperu.pe, que lo reemplaza detrás de la misma interfaz `ProveedorIdentidad`).
- Job de estados por fecha (PUBLICADO → EN_CURSO) y límite de peticiones en login.
