import { z } from 'zod'
import {
  ESTADOS_ASISTENCIA,
  ESTADOS_CERTIFICADO,
  ESTADOS_EVALUACION,
  ESTADOS_MATRICULA,
  ESTADOS_SESION,
  PLATAFORMAS_SESION,
  RESULTADOS_MATRICULA,
  TIPOS_EVALUACION,
  type EstadoAsistencia,
  type EstadoSesion,
} from './enums'

export const matriculaSchema = z.object({
  idMatricula: z.number().int(),
  idCurso: z.number().int(),
  idEstudiante: z.number().int(),
  estudiante: z.string(),
  curso: z.object({ codigo: z.string(), nombre: z.string() }),
  fechaMatricula: z.string(),
  estado: z.enum(ESTADOS_MATRICULA),
  notaFinal: z.number().nullable(),
  resultado: z.enum(RESULTADOS_MATRICULA),
  fechaFinalizacion: z.string().nullable(),
  porcentajeAvance: z.number(),
  /** El administrador deshabilitó los cursos de la especialidad por pagos pendientes. */
  deshabilitadaPorPago: z.boolean(),
})
export type Matricula = z.infer<typeof matriculaSchema>

export const crearMatriculaSchema = z.object({ idCurso: z.number().int() })
export type CrearMatriculaInput = z.infer<typeof crearMatriculaSchema>

export const finalizarMatriculaSchema = z.object({
  notaFinal: z.number().min(0, 'Mínimo 0').max(20, 'Máximo 20'),
})
export type FinalizarMatriculaInput = z.infer<typeof finalizarMatriculaSchema>

/** Suspender o retirar exige el código que se envió al correo del admin. */
export const cambioEstadoMatriculaSchema = z.object({
  estado: z.enum(ESTADOS_MATRICULA),
  codigo: z
    .string()
    .regex(/^\d{6}$/, 'El código tiene 6 dígitos')
    .optional(),
})
export type CambioEstadoMatriculaInput = z.infer<typeof cambioEstadoMatriculaSchema>

// ---- Sesiones en vivo ----

export const sesionSchema = z.object({
  idSesion: z.number().int(),
  idCurso: z.number().int(),
  titulo: z.string(),
  docente: z.string(),
  plataforma: z.enum(PLATAFORMAS_SESION),
  enlace: z.string(),
  fechaInicio: z.string(),
  fechaFin: z.string(),
  estado: z.enum(ESTADOS_SESION),
  urlGrabacion: z.string().nullable(),
  grabacionVisible: z.boolean(),
})
export type Sesion = z.infer<typeof sesionSchema>

export const sesionFormSchema = z
  .object({
    titulo: z.string().trim().min(3).max(150),
    plataforma: z.enum(PLATAFORMAS_SESION),
    enlace: z.url('URL no válida'),
    fechaInicio: z.string().min(1, 'Requerido'),
    fechaFin: z.string().min(1, 'Requerido'),
  })
  // CHECK chk_sesion_fechas
  .refine((v) => v.fechaFin > v.fechaInicio, {
    path: ['fechaFin'],
    message: 'El fin debe ser posterior al inicio',
  })
export type SesionFormInput = z.infer<typeof sesionFormSchema>

export const grabacionFormSchema = z
  .object({
    urlGrabacion: z.union([z.url('URL no válida'), z.literal('')]),
    grabacionVisible: z.boolean(),
  })
  // CHECK chk_sesion_grabacion
  .refine((v) => !v.grabacionVisible || !!v.urlGrabacion, {
    path: ['urlGrabacion'],
    message: 'Para hacerla visible necesitas la URL',
  })
export type GrabacionFormInput = z.infer<typeof grabacionFormSchema>

export const asistenciaSchema = z.object({
  idMatricula: z.number().int(),
  estudiante: z.string(),
  /** null: el docente todavía no la marcó. */
  estado: z.enum(ESTADOS_ASISTENCIA).nullable(),
})
export type Asistencia = z.infer<typeof asistenciaSchema>

export const guardarAsistenciasSchema = z.object({
  asistencias: z
    .array(
      z.object({ idMatricula: z.number().int().positive(), estado: z.enum(ESTADOS_ASISTENCIA) }),
    )
    .max(500),
})
export type GuardarAsistenciasInput = z.infer<typeof guardarAsistenciasSchema>

/** Se pasa lista desde que la clase empieza: por hora de inicio o porque el docente la inició. */
export function puedePasarLista(
  s: { estado: EstadoSesion; fechaInicio: string | Date },
  ahora: Date = new Date(),
): boolean {
  if (s.estado === 'CANCELADA') return false
  return s.estado !== 'PROGRAMADA' || new Date(s.fechaInicio) <= ahora
}

export const resumenAsistenciaSchema = z.object({
  presentes: z.number().int(),
  tardanzas: z.number().int(),
  ausentes: z.number().int(),
  justificados: z.number().int(),
  /** Entero de 0 a 100, o null si no hay marcas que cuenten. */
  porcentaje: z.number().int().nullable(),
})
export type ResumenAsistencia = z.infer<typeof resumenAsistenciaSchema>

/** La tardanza cuenta como asistencia; la falta justificada no suma ni resta. */
export function resumirAsistencia(estados: readonly EstadoAsistencia[]): ResumenAsistencia {
  const n = (e: EstadoAsistencia) => estados.filter((x) => x === e).length
  const presentes = n('PRESENTE')
  const tardanzas = n('TARDANZA')
  const ausentes = n('AUSENTE')
  const cuentan = presentes + tardanzas + ausentes
  return {
    presentes,
    tardanzas,
    ausentes,
    justificados: n('JUSTIFICADO'),
    porcentaje: cuentan ? Math.round((100 * (presentes + tardanzas)) / cuentan) : null,
  }
}

/** Registro de asistencia de un curso: sus clases ya empezadas por sus estudiantes. */
export const registroAsistenciaSchema = z.object({
  sesiones: z.array(
    z.object({
      idSesion: z.number().int(),
      titulo: z.string(),
      fechaInicio: z.string(),
      fechaFin: z.string(),
      estado: z.enum(ESTADOS_SESION),
      /** Estudiantes activos que faltan marcar (0 si la clase ya finalizó). */
      sinMarcar: z.number().int(),
    }),
  ),
  estudiantes: z.array(
    z.object({
      idMatricula: z.number().int(),
      estudiante: z.string(),
      estadoMatricula: z.enum(ESTADOS_MATRICULA),
      marcas: z.array(z.object({ idSesion: z.number().int(), estado: z.enum(ESTADOS_ASISTENCIA) })),
    }),
  ),
})
export type RegistroAsistencia = z.infer<typeof registroAsistenciaSchema>

/** Clase ya empezada, con su resumen, para la consulta del administrador. */
export const asistenciaSesionSchema = z.object({
  idSesion: z.number().int(),
  titulo: z.string(),
  fechaInicio: z.string(),
  fechaFin: z.string(),
  estado: z.enum(ESTADOS_SESION),
  idCurso: z.number().int(),
  codigoCurso: z.string(),
  curso: z.string(),
  idDocente: z.number().int(),
  docente: z.string(),
  resumen: resumenAsistenciaSchema,
  /** Estudiantes activos que faltan marcar (0 si la clase ya finalizó). */
  sinMarcar: z.number().int(),
})
export type AsistenciaSesion = z.infer<typeof asistenciaSesionSchema>

export const filtroAsistenciasSchema = z.object({
  idCurso: z.coerce.number().int().positive().optional(),
  idDocente: z.coerce.number().int().positive().optional(),
})
export type FiltroAsistencias = z.infer<typeof filtroAsistenciasSchema>

// ---- Certificados ----

export const certificadoSchema = z.object({
  idCertificado: z.number().int(),
  idMatricula: z.number().int(),
  codigoValidacion: z.string(),
  nombreEstudiante: z.string(),
  tipoDocumento: z.string(),
  numeroDocumento: z.string(),
  curso: z.string(),
  notaFinal: z.number(),
  fechaEmision: z.string(),
  estado: z.enum(ESTADOS_CERTIFICADO),
  urlPdf: z.string().nullable(),
})
export type Certificado = z.infer<typeof certificadoSchema>

export const validarCertificadoSchema = z.object({
  codigo: z.string().trim().min(6, 'Ingresa el código completo').max(40),
})

// ---- Agenda (calendario de clases y evaluaciones) ----

const eventoBase = {
  id: z.number().int(),
  idCurso: z.number().int(),
  codigoCurso: z.string(),
  curso: z.string(),
  titulo: z.string(),
  inicio: z.string(),
  fin: z.string(),
}
export const eventoAgendaSchema = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('CLASE'),
    ...eventoBase,
    estado: z.enum(ESTADOS_SESION),
    enlace: z.string(),
    urlGrabacion: z.string().nullable(),
  }),
  z.object({
    tipo: z.literal('EVALUACION'),
    ...eventoBase,
    tipoEvaluacion: z.enum(TIPOS_EVALUACION),
    estado: z.enum(ESTADOS_EVALUACION),
    duracionMinutos: z.number().int().nullable(),
    intentosPermitidos: z.number().int(),
    /** Estudiante: intentos ya usados. */
    intentosUsados: z.number().int().nullable(),
    /** Estudiante: fecha de su última entrega; null si aún no envía ningún intento. */
    fechaEntrega: z.string().nullable(),
    /** Estudiante: puede rendirla ahora (publicada, dentro de horario, con intentos). */
    disponible: z.boolean(),
    /** Docente: respuestas abiertas entregadas sin calificar. */
    porCalificar: z.number().int().nullable(),
  }),
])
export type EventoAgenda = z.infer<typeof eventoAgendaSchema>
