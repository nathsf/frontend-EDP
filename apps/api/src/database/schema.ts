/**
 * Esquema de la base escuela_digital (MySQL 8) en Drizzle.
 * Las migraciones SQL se generan desde aquí con `pnpm --filter @escuela/api db:generate`
 * y quedan en db/migrations. Las reglas de cupo, prerrequisitos, estados e intentos están
 * en procedimientos almacenados (db/procedimientos.md); los certificados los emite el API.
 */
import {
  ESTADOS_ASISTENCIA,
  ESTADOS_CERTIFICADO,
  ESTADOS_CRONOGRAMA,
  ESTADOS_CURSO,
  ESTADOS_EVALUACION,
  ESTADOS_INTENTO,
  ESTADOS_MATRICULA,
  ESTADOS_PAGO,
  FRECUENCIAS_PAGO,
  ESTADOS_SESION,
  ESTADOS_USUARIO,
  MEDIOS_PAGO,
  MODALIDADES_CURSO,
  NIVELES_CURSO,
  PLATAFORMAS_SESION,
  RESULTADOS_MATRICULA,
  ROLES,
  TIPOS_EVALUACION,
  TIPOS_LECCION,
  TIPOS_PREGUNTA,
} from '@escuela/shared'
import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  date,
  datetime,
  decimal,
  foreignKey,
  index,
  int,
  json,
  mediumtext,
  mysqlEnum,
  mysqlTable,
  primaryKey,
  smallint,
  text,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core'

const ahora = () => sql`CURRENT_TIMESTAMP(3)`
const fechaHora = (nombre: string) => datetime(nombre, { mode: 'date', fsp: 3 })
const nota = (nombre: string) => decimal(nombre, { precision: 5, scale: 2, mode: 'number' })
const monto = (nombre: string) => decimal(nombre, { precision: 10, scale: 2, mode: 'number' })
const idRef = (nombre: string) => int(nombre, { unsigned: true })
const id = (nombre: string) => int(nombre, { unsigned: true }).autoincrement().primaryKey()

// ---------- Identidad ----------

export const tiposDocumento = mysqlTable('tipos_documento', {
  idTipoDocumento: id('id_tipo_documento'),
  codigo: varchar('codigo', { length: 10 }).notNull().unique(),
  nombre: varchar('nombre', { length: 100 }).notNull(),
  longitudMaxima: smallint('longitud_maxima', { unsigned: true }).notNull(),
  activo: boolean('activo').notNull().default(true),
})

export const usuarios = mysqlTable(
  'usuarios',
  {
    idUsuario: id('id_usuario'),
    nombres: varchar('nombres', { length: 100 }).notNull(),
    apellidos: varchar('apellidos', { length: 100 }).notNull(),
    correo: varchar('correo', { length: 150 }).notNull(),
    passwordHash: varchar('password_hash', { length: 255 }).notNull(),
    telefono: varchar('telefono', { length: 20 }),
    idTipoDocumento: idRef('id_tipo_documento').references(() => tiposDocumento.idTipoDocumento),
    numeroDocumento: varchar('numero_documento', { length: 20 }),
    razonSocial: varchar('razon_social', { length: 200 }),
    fotoUrl: varchar('foto_url', { length: 500 }),
    estado: mysqlEnum('estado', ESTADOS_USUARIO).notNull().default('ACTIVO'),
    ultimoAcceso: fechaHora('ultimo_acceso'),
    fechaCreacion: fechaHora('fecha_creacion').notNull().default(ahora()),
  },
  (t) => [
    uniqueIndex('uq_usuario_correo').on(t.correo),
    uniqueIndex('uq_usuario_documento').on(t.idTipoDocumento, t.numeroDocumento),
    check(
      'chk_usuario_documento',
      sql`(${t.idTipoDocumento} IS NULL) = (${t.numeroDocumento} IS NULL)`,
    ),
  ],
)

export const usuarioRoles = mysqlTable(
  'usuario_roles',
  {
    idUsuario: idRef('id_usuario')
      .notNull()
      .references(() => usuarios.idUsuario, { onDelete: 'cascade' }),
    rol: mysqlEnum('rol', ROLES).notNull(),
  },
  (t) => [primaryKey({ columns: [t.idUsuario, t.rol] })],
)

export const docentes = mysqlTable('docentes', {
  idDocente: id('id_docente'),
  idUsuario: idRef('id_usuario')
    .notNull()
    .unique()
    .references(() => usuarios.idUsuario),
  especialidad: varchar('especialidad', { length: 150 }),
})

export const estudiantes = mysqlTable('estudiantes', {
  idEstudiante: id('id_estudiante'),
  idUsuario: idRef('id_usuario')
    .notNull()
    .unique()
    .references(() => usuarios.idUsuario),
})

export const tokensRefresco = mysqlTable(
  'tokens_refresco',
  {
    idToken: id('id_token'),
    idUsuario: idRef('id_usuario')
      .notNull()
      .references(() => usuarios.idUsuario, { onDelete: 'cascade' }),
    /** SHA-256 del token; el token en claro solo vive en la cookie. */
    tokenHash: varchar('token_hash', { length: 64 }).notNull().unique(),
    expira: fechaHora('expira').notNull(),
    revocado: boolean('revocado').notNull().default(false),
    fechaCreacion: fechaHora('fecha_creacion').notNull().default(ahora()),
  },
  (t) => [index('ix_refresco_usuario').on(t.idUsuario)],
)

export const tokensRecuperacion = mysqlTable('tokens_recuperacion', {
  idToken: id('id_token'),
  idUsuario: idRef('id_usuario')
    .notNull()
    .references(() => usuarios.idUsuario, { onDelete: 'cascade' }),
  tokenHash: varchar('token_hash', { length: 64 }).notNull().unique(),
  expira: fechaHora('expira').notNull(),
  usado: boolean('usado').notNull().default(false),
})

/** Códigos de 6 dígitos que se envían al correo del admin para acciones sensibles. */
export const codigosVerificacion = mysqlTable(
  'codigos_verificacion',
  {
    idCodigo: id('id_codigo'),
    idUsuario: idRef('id_usuario')
      .notNull()
      .references(() => usuarios.idUsuario, { onDelete: 'cascade' }),
    codigoHash: varchar('codigo_hash', { length: 64 }).notNull(),
    accion: varchar('accion', { length: 50 }).notNull(),
    expira: fechaHora('expira').notNull(),
    usado: boolean('usado').notNull().default(false),
    intentosFallidos: smallint('intentos_fallidos', { unsigned: true }).notNull().default(0),
  },
  (t) => [index('ix_codigo_usuario').on(t.idUsuario)],
)

// ---------- Cursos ----------

export const programas = mysqlTable('programas', {
  idPrograma: id('id_programa'),
  nombre: varchar('nombre', { length: 150 }).notNull().unique(),
  descripcion: varchar('descripcion', { length: 1000 }),
  orden: smallint('orden', { unsigned: true }).notNull(),
})

export const cursos = mysqlTable(
  'cursos',
  {
    idCurso: id('id_curso'),
    codigo: varchar('codigo', { length: 20 }).notNull().unique(),
    nombre: varchar('nombre', { length: 150 }).notNull(),
    descripcion: text('descripcion'),
    nivel: mysqlEnum('nivel', NIVELES_CURSO).notNull(),
    modalidad: mysqlEnum('modalidad', MODALIDADES_CURSO).notNull(),
    duracionHoras: smallint('duracion_horas', { unsigned: true }).notNull(),
    capacidadMaxima: smallint('capacidad_maxima', { unsigned: true }).notNull(),
    notaAprobatoria: nota('nota_aprobatoria').notNull(),
    fechaInicio: date('fecha_inicio', { mode: 'string' }).notNull(),
    fechaFin: date('fecha_fin', { mode: 'string' }).notNull(),
    estado: mysqlEnum('estado', ESTADOS_CURSO).notNull().default('BORRADOR'),
    imagenUrl: varchar('imagen_url', { length: 500 }),
    idPrograma: idRef('id_programa').references(() => programas.idPrograma),
  },
  (t) => [
    check('chk_curso_fechas', sql`${t.fechaFin} >= ${t.fechaInicio}`),
    check('chk_curso_capacidad', sql`${t.capacidadMaxima} > 0`),
    check('chk_curso_nota', sql`${t.notaAprobatoria} BETWEEN 0 AND 20`),
  ],
)

export const cursoDocentes = mysqlTable(
  'curso_docentes',
  {
    idCurso: idRef('id_curso')
      .notNull()
      .references(() => cursos.idCurso, { onDelete: 'cascade' }),
    idDocente: idRef('id_docente')
      .notNull()
      .references(() => docentes.idDocente),
    esResponsable: boolean('es_responsable').notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.idCurso, t.idDocente] })],
)

export const cursoPrerrequisitos = mysqlTable(
  'curso_prerrequisitos',
  {
    idCurso: idRef('id_curso')
      .notNull()
      .references(() => cursos.idCurso, { onDelete: 'cascade' }),
    idCursoRequisito: idRef('id_curso_requisito')
      .notNull()
      .references(() => cursos.idCurso),
  },
  // Sin CHECK id_curso <> id_curso_requisito: MySQL no permite CHECK sobre columnas con ON DELETE.
  (t) => [primaryKey({ columns: [t.idCurso, t.idCursoRequisito] })],
)

// ---------- Contenido ----------

export const modulos = mysqlTable(
  'modulos',
  {
    idModulo: id('id_modulo'),
    idCurso: idRef('id_curso')
      .notNull()
      .references(() => cursos.idCurso, { onDelete: 'cascade' }),
    titulo: varchar('titulo', { length: 150 }).notNull(),
    descripcion: varchar('descripcion', { length: 1000 }),
    orden: smallint('orden', { unsigned: true }).notNull(),
  },
  (t) => [index('ix_modulo_curso').on(t.idCurso, t.orden)],
)

export const lecciones = mysqlTable(
  'lecciones',
  {
    idLeccion: id('id_leccion'),
    idModulo: idRef('id_modulo')
      .notNull()
      .references(() => modulos.idModulo, { onDelete: 'cascade' }),
    titulo: varchar('titulo', { length: 150 }).notNull(),
    tipo: mysqlEnum('tipo', TIPOS_LECCION).notNull(),
    contenido: text('contenido'),
    urlContenido: varchar('url_contenido', { length: 500 }),
    duracionMinutos: smallint('duracion_minutos', { unsigned: true }),
    orden: smallint('orden', { unsigned: true }).notNull(),
  },
  (t) => [index('ix_leccion_modulo').on(t.idModulo, t.orden)],
)

export const sesiones = mysqlTable(
  'sesiones',
  {
    idSesion: id('id_sesion'),
    idCurso: idRef('id_curso')
      .notNull()
      .references(() => cursos.idCurso, { onDelete: 'cascade' }),
    idDocente: idRef('id_docente')
      .notNull()
      .references(() => docentes.idDocente),
    titulo: varchar('titulo', { length: 150 }).notNull(),
    plataforma: mysqlEnum('plataforma', PLATAFORMAS_SESION).notNull(),
    enlace: varchar('enlace', { length: 500 }).notNull(),
    fechaInicio: fechaHora('fecha_inicio').notNull(),
    fechaFin: fechaHora('fecha_fin').notNull(),
    estado: mysqlEnum('estado', ESTADOS_SESION).notNull().default('PROGRAMADA'),
    urlGrabacion: varchar('url_grabacion', { length: 500 }),
    grabacionVisible: boolean('grabacion_visible').notNull().default(false),
  },
  (t) => [
    index('ix_sesion_curso_fecha').on(t.idCurso, t.fechaInicio),
    check('chk_sesion_fechas', sql`${t.fechaFin} > ${t.fechaInicio}`),
    check(
      'chk_sesion_grabacion',
      sql`${t.grabacionVisible} = FALSE OR ${t.urlGrabacion} IS NOT NULL`,
    ),
  ],
)

export const materiales = mysqlTable('materiales', {
  idMaterial: id('id_material'),
  idCurso: idRef('id_curso')
    .notNull()
    .references(() => cursos.idCurso, { onDelete: 'cascade' }),
  idLeccion: idRef('id_leccion').references(() => lecciones.idLeccion, { onDelete: 'cascade' }),
  idSesion: idRef('id_sesion').references(() => sesiones.idSesion, { onDelete: 'cascade' }),
  titulo: varchar('titulo', { length: 150 }).notNull(),
  url: varchar('url', { length: 500 }).notNull(),
  tipoArchivo: varchar('tipo_archivo', { length: 10 }),
})

// ---------- Matrícula y avance ----------

export const matriculas = mysqlTable(
  'matriculas',
  {
    idMatricula: id('id_matricula'),
    idCurso: idRef('id_curso')
      .notNull()
      .references(() => cursos.idCurso),
    idEstudiante: idRef('id_estudiante')
      .notNull()
      .references(() => estudiantes.idEstudiante),
    fechaMatricula: fechaHora('fecha_matricula').notNull().default(ahora()),
    estado: mysqlEnum('estado', ESTADOS_MATRICULA).notNull().default('ACTIVA'),
    notaFinal: nota('nota_final'),
    resultado: mysqlEnum('resultado', RESULTADOS_MATRICULA).notNull().default('PENDIENTE'),
    fechaFinalizacion: fechaHora('fecha_finalizacion'),
  },
  (t) => [
    uniqueIndex('uq_matricula').on(t.idEstudiante, t.idCurso),
    index('ix_matricula_curso_estado').on(t.idCurso, t.estado),
    check('chk_matricula_nota', sql`${t.notaFinal} IS NULL OR ${t.notaFinal} BETWEEN 0 AND 20`),
  ],
)

export const progresoLecciones = mysqlTable(
  'progreso_lecciones',
  {
    idMatricula: idRef('id_matricula')
      .notNull()
      .references(() => matriculas.idMatricula, { onDelete: 'cascade' }),
    idLeccion: idRef('id_leccion')
      .notNull()
      .references(() => lecciones.idLeccion, { onDelete: 'cascade' }),
    completada: boolean('completada').notNull().default(false),
    fechaCompletado: fechaHora('fecha_completado'),
  },
  (t) => [primaryKey({ columns: [t.idMatricula, t.idLeccion] })],
)

export const asistencias = mysqlTable(
  'asistencias',
  {
    idSesion: idRef('id_sesion')
      .notNull()
      .references(() => sesiones.idSesion, { onDelete: 'cascade' }),
    idMatricula: idRef('id_matricula')
      .notNull()
      .references(() => matriculas.idMatricula, { onDelete: 'cascade' }),
    estado: mysqlEnum('estado', ESTADOS_ASISTENCIA).notNull(),
  },
  (t) => [primaryKey({ columns: [t.idSesion, t.idMatricula] })],
)

// ---------- Evaluaciones ----------

export const evaluaciones = mysqlTable(
  'evaluaciones',
  {
    idEvaluacion: id('id_evaluacion'),
    idCurso: idRef('id_curso')
      .notNull()
      .references(() => cursos.idCurso, { onDelete: 'cascade' }),
    titulo: varchar('titulo', { length: 150 }).notNull(),
    descripcion: text('descripcion'),
    tipo: mysqlEnum('tipo', TIPOS_EVALUACION).notNull(),
    fechaInicio: fechaHora('fecha_inicio').notNull(),
    fechaFin: fechaHora('fecha_fin').notNull(),
    duracionMinutos: smallint('duracion_minutos', { unsigned: true }),
    puntajeMaximo: nota('puntaje_maximo').notNull(),
    notaMinima: nota('nota_minima').notNull(),
    intentosPermitidos: smallint('intentos_permitidos', { unsigned: true }).notNull().default(1),
    estado: mysqlEnum('estado', ESTADOS_EVALUACION).notNull().default('BORRADOR'),
  },
  (t) => [
    index('ix_evaluacion_curso').on(t.idCurso),
    check('chk_evaluacion_fechas', sql`${t.fechaFin} > ${t.fechaInicio}`),
    check('chk_evaluacion_nota', sql`${t.notaMinima} <= ${t.puntajeMaximo}`),
  ],
)

export const preguntas = mysqlTable('preguntas', {
  idPregunta: id('id_pregunta'),
  idEvaluacion: idRef('id_evaluacion')
    .notNull()
    .references(() => evaluaciones.idEvaluacion, { onDelete: 'cascade' }),
  enunciado: text('enunciado').notNull(),
  tipo: mysqlEnum('tipo', TIPOS_PREGUNTA).notNull(),
  puntaje: nota('puntaje').notNull(),
  orden: smallint('orden', { unsigned: true }).notNull(),
})

export const alternativas = mysqlTable('alternativas', {
  idAlternativa: id('id_alternativa'),
  idPregunta: idRef('id_pregunta')
    .notNull()
    .references(() => preguntas.idPregunta, { onDelete: 'cascade' }),
  texto: varchar('texto', { length: 500 }).notNull(),
  esCorrecta: boolean('es_correcta').notNull().default(false),
  orden: smallint('orden', { unsigned: true }).notNull(),
})

export const intentos = mysqlTable(
  'intentos',
  {
    idIntento: id('id_intento'),
    idEvaluacion: idRef('id_evaluacion')
      .notNull()
      .references(() => evaluaciones.idEvaluacion),
    idMatricula: idRef('id_matricula')
      .notNull()
      .references(() => matriculas.idMatricula),
    numeroIntento: smallint('numero_intento', { unsigned: true }).notNull(),
    fechaInicio: fechaHora('fecha_inicio').notNull().default(ahora()),
    fechaEntrega: fechaHora('fecha_entrega'),
    puntajeObtenido: nota('puntaje_obtenido'),
    estado: mysqlEnum('estado', ESTADOS_INTENTO).notNull().default('EN_CURSO'),
    calificadoPor: idRef('calificado_por').references(() => usuarios.idUsuario),
    fechaCalificacion: fechaHora('fecha_calificacion'),
  },
  (t) => [uniqueIndex('uq_intento').on(t.idEvaluacion, t.idMatricula, t.numeroIntento)],
)

export const respuestas = mysqlTable(
  'respuestas',
  {
    idRespuesta: id('id_respuesta'),
    idIntento: idRef('id_intento')
      .notNull()
      .references(() => intentos.idIntento, { onDelete: 'cascade' }),
    idPregunta: idRef('id_pregunta')
      .notNull()
      .references(() => preguntas.idPregunta, { onDelete: 'cascade' }),
    textoRespuesta: text('texto_respuesta'),
    puntaje: nota('puntaje'),
    observacion: varchar('observacion', { length: 1000 }),
  },
  (t) => [uniqueIndex('uq_respuesta').on(t.idIntento, t.idPregunta)],
)

export const respuestaAlternativas = mysqlTable(
  'respuesta_alternativas',
  {
    idRespuesta: idRef('id_respuesta')
      .notNull()
      .references(() => respuestas.idRespuesta, { onDelete: 'cascade' }),
    idAlternativa: idRef('id_alternativa').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.idRespuesta, t.idAlternativa] }),
    // Nombre explícito: el generado pasa los 64 caracteres que permite MySQL.
    foreignKey({
      name: 'fk_resp_alt_alternativa',
      columns: [t.idAlternativa],
      foreignColumns: [alternativas.idAlternativa],
    }).onDelete('cascade'),
  ],
)

// ---------- Certificados y anuncios ----------

export const certificados = mysqlTable(
  'certificados',
  {
    idCertificado: id('id_certificado'),
    idMatricula: idRef('id_matricula')
      .notNull()
      .references(() => matriculas.idMatricula),
    codigoValidacion: varchar('codigo_validacion', { length: 40 }).notNull().unique(),
    /** Datos congelados al emitir: el certificado no cambia si el alumno edita su perfil. */
    nombreEstudiante: varchar('nombre_estudiante', { length: 200 }).notNull(),
    tipoDocumento: varchar('tipo_documento', { length: 10 }).notNull(),
    numeroDocumento: varchar('numero_documento', { length: 20 }).notNull(),
    fechaEmision: fechaHora('fecha_emision').notNull().default(ahora()),
    estado: mysqlEnum('estado', ESTADOS_CERTIFICADO).notNull().default('EMITIDO'),
    urlPdf: varchar('url_pdf', { length: 500 }),
  },
  (t) => [index('ix_certificado_matricula').on(t.idMatricula)],
)

export const anuncios = mysqlTable(
  'anuncios',
  {
    idAnuncio: id('id_anuncio'),
    idCurso: idRef('id_curso')
      .notNull()
      .references(() => cursos.idCurso, { onDelete: 'cascade' }),
    idUsuario: idRef('id_usuario')
      .notNull()
      .references(() => usuarios.idUsuario),
    titulo: varchar('titulo', { length: 150 }).notNull(),
    contenido: text('contenido').notNull(),
    /** URL en S3/R2. Mientras no haya subida de archivos, puede ser una data URL reducida. */
    imagenUrl: text('imagen_url'),
    fechaPublicacion: fechaHora('fecha_publicacion').notNull().default(ahora()),
    fechaExpiracion: fechaHora('fecha_expiracion'),
  },
  (t) => [index('ix_anuncio_curso_fecha').on(t.idCurso, t.fechaPublicacion)],
)

// ---------- Pagos de programas y cursos ----------

/** Plan de cobro vigente de un programa o de un curso. Los cronogramas ya generados no cambian con él. */
export const planesPago = mysqlTable(
  'planes_pago',
  {
    idPlan: id('id_plan'),
    idPrograma: idRef('id_programa').references(() => programas.idPrograma),
    idCurso: idRef('id_curso').references(() => cursos.idCurso),
    montoMatricula: monto('monto_matricula').notNull(),
    precio: monto('precio').notNull(),
    numeroCuotas: smallint('numero_cuotas', { unsigned: true }).notNull(),
    frecuencia: mysqlEnum('frecuencia', FRECUENCIAS_PAGO).notNull().default('MENSUAL'),
  },
  (t) => [
    uniqueIndex('uq_plan_programa').on(t.idPrograma),
    uniqueIndex('uq_plan_curso').on(t.idCurso),
    check('chk_plan_concepto', sql`(${t.idPrograma} IS NULL) <> (${t.idCurso} IS NULL)`),
    check('chk_plan_montos', sql`${t.montoMatricula} >= 0 AND ${t.precio} > 0`),
    check('chk_plan_cuotas', sql`${t.numeroCuotas} BETWEEN 1 AND 36`),
  ],
)

/** A lo más uno VIGENTE por estudiante y programa o curso: lo asegura el API bloqueando al estudiante. */
export const cronogramasPago = mysqlTable(
  'cronogramas_pago',
  {
    idCronograma: id('id_cronograma'),
    idPrograma: idRef('id_programa').references(() => programas.idPrograma),
    idCurso: idRef('id_curso').references(() => cursos.idCurso),
    idEstudiante: idRef('id_estudiante')
      .notNull()
      .references(() => estudiantes.idEstudiante),
    estado: mysqlEnum('estado', ESTADOS_CRONOGRAMA).notNull().default('VIGENTE'),
    /** El administrador cerró el acceso al curso, o a todos los del programa, por pagos pendientes. */
    cursosDeshabilitados: boolean('cursos_deshabilitados').notNull().default(false),
    fechaCreacion: fechaHora('fecha_creacion').notNull().default(ahora()),
  },
  (t) => [
    index('ix_cronograma_estudiante').on(t.idEstudiante, t.idPrograma),
    check('chk_cronograma_concepto', sql`(${t.idPrograma} IS NULL) <> (${t.idCurso} IS NULL)`),
  ],
)

/** PENDIENTE, VENCIDA, EN_REVISION y PAGADA no se guardan: salen de los pagos y la fecha. */
export const cuotas = mysqlTable(
  'cuotas',
  {
    idCuota: id('id_cuota'),
    idCronograma: idRef('id_cronograma')
      .notNull()
      .references(() => cronogramasPago.idCronograma, { onDelete: 'cascade' }),
    /** 0 es la matrícula. */
    numero: smallint('numero', { unsigned: true }).notNull(),
    monto: monto('monto').notNull(),
    fechaVencimiento: date('fecha_vencimiento', { mode: 'string' }).notNull(),
  },
  (t) => [
    uniqueIndex('uq_cuota').on(t.idCronograma, t.numero),
    check('chk_cuota_monto', sql`${t.monto} > 0`),
  ],
)

export const pagos = mysqlTable(
  'pagos',
  {
    idPago: id('id_pago'),
    idCuota: idRef('id_cuota')
      .notNull()
      .references(() => cuotas.idCuota),
    monto: monto('monto').notNull(),
    medio: mysqlEnum('medio', MEDIOS_PAGO).notNull(),
    numeroOperacion: varchar('numero_operacion', { length: 40 }),
    fechaPago: date('fecha_pago', { mode: 'string' }).notNull(),
    /** URL en S3/R2. Mientras no haya subida de archivos, puede ser una data URL reducida. */
    comprobanteUrl: mediumtext('comprobante_url'),
    estado: mysqlEnum('estado', ESTADOS_PAGO).notNull().default('POR_VERIFICAR'),
    observacion: varchar('observacion', { length: 300 }),
    registradoPor: idRef('registrado_por')
      .notNull()
      .references(() => usuarios.idUsuario),
    fechaRegistro: fechaHora('fecha_registro').notNull().default(ahora()),
    revisadoPor: idRef('revisado_por').references(() => usuarios.idUsuario),
    fechaRevision: fechaHora('fecha_revision'),
  },
  (t) => [
    index('ix_pago_cuota').on(t.idCuota),
    index('ix_pago_operacion').on(t.medio, t.numeroOperacion),
  ],
)

export const auditoria = mysqlTable(
  'auditoria',
  {
    idAuditoria: id('id_auditoria'),
    idUsuario: idRef('id_usuario').references(() => usuarios.idUsuario),
    accion: varchar('accion', { length: 60 }).notNull(),
    entidad: varchar('entidad', { length: 40 }).notNull(),
    idEntidad: idRef('id_entidad'),
    detalle: text('detalle'),
    fecha: fechaHora('fecha').notNull().default(ahora()),
  },
  (t) => [index('ix_auditoria_entidad').on(t.entidad, t.idEntidad)],
)

/** Respuestas de RENIEC/SUNAT ya consultadas: ahorran cuota del proveedor externo. */
export const consultasIdentidad = mysqlTable(
  'consultas_identidad',
  {
    tipo: varchar('tipo', { length: 10 }).notNull(), // DNI o RUC
    numero: varchar('numero', { length: 11 }).notNull(),
    proveedor: varchar('proveedor', { length: 20 }).notNull(),
    respuesta: json('respuesta').notNull(),
    fechaConsulta: fechaHora('fecha_consulta').notNull().default(ahora()),
  },
  (t) => [primaryKey({ columns: [t.tipo, t.numero] })],
)
