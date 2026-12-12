import { z } from 'zod'
import { ESTADOS_EVALUACION, ESTADOS_INTENTO, TIPOS_EVALUACION, TIPOS_PREGUNTA } from './enums'

export const alternativaSchema = z.object({
  idAlternativa: z.number().int(),
  texto: z.string(),
  /** Nunca se envía al estudiante mientras rinde. */
  esCorrecta: z.boolean().optional(),
  orden: z.number().int(),
})
export type Alternativa = z.infer<typeof alternativaSchema>

export const preguntaSchema = z.object({
  idPregunta: z.number().int(),
  enunciado: z.string(),
  tipo: z.enum(TIPOS_PREGUNTA),
  puntaje: z.number(),
  orden: z.number().int(),
  alternativas: z.array(alternativaSchema),
})
export type Pregunta = z.infer<typeof preguntaSchema>

export const evaluacionSchema = z.object({
  idEvaluacion: z.number().int(),
  idCurso: z.number().int(),
  titulo: z.string(),
  descripcion: z.string().nullable(),
  tipo: z.enum(TIPOS_EVALUACION),
  fechaInicio: z.string(),
  fechaFin: z.string(),
  duracionMinutos: z.number().int().nullable(),
  puntajeMaximo: z.number(),
  notaMinima: z.number(),
  intentosPermitidos: z.number().int(),
  estado: z.enum(ESTADOS_EVALUACION),
  preguntas: z.array(preguntaSchema),
})
export type Evaluacion = z.infer<typeof evaluacionSchema>

export const evaluacionFormSchema = z
  .object({
    titulo: z.string().trim().min(3).max(150),
    descripcion: z.string().trim().max(2000).optional(),
    tipo: z.enum(TIPOS_EVALUACION),
    fechaInicio: z.string().min(1, 'Requerido'),
    fechaFin: z.string().min(1, 'Requerido'),
    duracionMinutos: z.number().int().positive().optional(),
    puntajeMaximo: z.number().positive(),
    notaMinima: z.number().min(0),
    intentosPermitidos: z.number().int().min(1).max(10),
  })
  .refine((v) => v.fechaFin > v.fechaInicio, {
    path: ['fechaFin'],
    message: 'El fin debe ser posterior al inicio',
  })
  .refine((v) => v.notaMinima <= v.puntajeMaximo, {
    path: ['notaMinima'],
    message: 'No puede superar el puntaje máximo',
  })
export type EvaluacionFormInput = z.infer<typeof evaluacionFormSchema>

export const preguntaFormSchema = z
  .object({
    enunciado: z.string().trim().min(3),
    tipo: z.enum(TIPOS_PREGUNTA),
    puntaje: z.number().positive('Debe ser mayor a 0'),
    alternativas: z.array(
      z.object({ texto: z.string().trim().min(1, 'Requerido'), esCorrecta: z.boolean() }),
    ),
  })
  .superRefine((v, ctx) => {
    if (v.tipo === 'ABIERTA') return
    if (v.alternativas.length < 2) {
      ctx.addIssue({
        code: 'custom',
        path: ['alternativas'],
        message: 'Agrega al menos 2 alternativas',
      })
    }
    const correctas = v.alternativas.filter((a) => a.esCorrecta).length
    if (v.tipo === 'OPCION_UNICA' && correctas !== 1) {
      ctx.addIssue({
        code: 'custom',
        path: ['alternativas'],
        message: 'Marca exactamente una correcta',
      })
    }
    if (v.tipo === 'OPCION_MULTIPLE' && correctas < 1) {
      ctx.addIssue({
        code: 'custom',
        path: ['alternativas'],
        message: 'Marca al menos una correcta',
      })
    }
  })
export type PreguntaFormInput = z.infer<typeof preguntaFormSchema>

/** Regla [App] antes de publicar: la suma de puntajes debe ser igual al máximo. */
export function validarPuntajes(
  ev: Pick<Evaluacion, 'puntajeMaximo' | 'preguntas'>,
): string | null {
  if (ev.preguntas.length === 0) return 'La evaluación no tiene preguntas'
  const suma = ev.preguntas.reduce((acc, p) => acc + p.puntaje, 0)
  if (Math.abs(suma - ev.puntajeMaximo) > 0.001) {
    return `Los puntajes suman ${suma} y el máximo es ${ev.puntajeMaximo}`
  }
  return null
}

export const intentoSchema = z.object({
  idIntento: z.number().int(),
  idEvaluacion: z.number().int(),
  idMatricula: z.number().int(),
  estudiante: z.string(),
  numeroIntento: z.number().int(),
  fechaInicio: z.string(),
  fechaEntrega: z.string().nullable(),
  puntajeObtenido: z.number().nullable(),
  estado: z.enum(ESTADOS_INTENTO),
})
export type Intento = z.infer<typeof intentoSchema>

export const respuestaInputSchema = z.object({
  idsAlternativas: z.array(z.number().int()).optional(),
  textoRespuesta: z.string().optional(),
})
export type RespuestaInput = z.infer<typeof respuestaInputSchema>

export const respuestaPorCalificarSchema = z.object({
  idRespuesta: z.number().int(),
  idIntento: z.number().int(),
  estudiante: z.string(),
  evaluacion: z.string(),
  curso: z.string(),
  enunciado: z.string(),
  puntajeMaximo: z.number(),
  textoRespuesta: z.string(),
  fechaEntrega: z.string(),
})
export type RespuestaPorCalificar = z.infer<typeof respuestaPorCalificarSchema>

export const calificarRespuestaSchema = z.object({
  puntaje: z.number().min(0),
  observacion: z.string().max(1000).optional(),
})
export type CalificarRespuestaInput = z.infer<typeof calificarRespuestaSchema>
