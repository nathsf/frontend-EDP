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
  estado: z.enum(ESTADOS_ASISTENCIA),
})
export type Asistencia = z.infer<typeof asistenciaSchema>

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
