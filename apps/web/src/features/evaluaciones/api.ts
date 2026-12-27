import type {
  CalificarRespuestaInput,
  Evaluacion,
  EvaluacionFormInput,
  Intento,
  PreguntaFormInput,
  RespuestaInput,
  RespuestaPorCalificar,
} from '@escuela/shared'
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { http } from '@/lib/api-client'

export type IntentoConDetalle = Intento & {
  evaluacion: string
  curso: string
  puntajeMaximo: number
  notaMinima: number
}

export const evaluacionesCursoQuery = (idCurso: number) =>
  queryOptions({
    queryKey: ['evaluaciones', 'curso', idCurso],
    queryFn: () => http.get<Evaluacion[]>(`/cursos/${idCurso}/evaluaciones`),
  })
export const evaluacionQuery = (idEvaluacion: number) =>
  queryOptions({
    queryKey: ['evaluaciones', idEvaluacion],
    queryFn: () => http.get<Evaluacion>(`/evaluaciones/${idEvaluacion}`),
  })
export const misIntentosEvaluacionQuery = (idEvaluacion: number) =>
  queryOptions({
    queryKey: ['intentos', 'evaluacion', idEvaluacion],
    queryFn: () => http.get<Intento[]>(`/evaluaciones/${idEvaluacion}/mis-intentos`),
  })
export const misIntentosQuery = queryOptions({
  queryKey: ['intentos', 'mios'],
  queryFn: () => http.get<IntentoConDetalle[]>('/mis-intentos'),
})
export const respuestasIntentoQuery = (idIntento: number) =>
  queryOptions({
    queryKey: ['intentos', idIntento, 'respuestas'],
    queryFn: () =>
      http.get<({ idPregunta: number } & RespuestaInput)[]>(`/intentos/${idIntento}/respuestas`),
  })
export const porCalificarQuery = queryOptions({
  queryKey: ['por-calificar'],
  queryFn: () => http.get<RespuestaPorCalificar[]>('/por-calificar'),
})

export function useConstructorEvaluaciones(idCurso: number) {
  const qc = useQueryClient()
  const actualizar = (ev: Evaluacion) => {
    qc.setQueryData(evaluacionQuery(ev.idEvaluacion).queryKey, ev)
    qc.invalidateQueries({ queryKey: ['evaluaciones', 'curso', idCurso] })
    qc.invalidateQueries({ queryKey: ['agenda'] })
  }
  return {
    crear: useMutation({
      mutationFn: (d: EvaluacionFormInput) =>
        http.post<Evaluacion>(`/cursos/${idCurso}/evaluaciones`, d),
      onSuccess: actualizar,
    }),
    agregarPregunta: useMutation({
      mutationFn: ({ idEvaluacion, ...d }: PreguntaFormInput & { idEvaluacion: number }) =>
        http.post<Evaluacion>(`/evaluaciones/${idEvaluacion}/preguntas`, d),
      onSuccess: actualizar,
    }),
    editarPregunta: useMutation({
      mutationFn: ({ idPregunta, ...d }: PreguntaFormInput & { idPregunta: number }) =>
        http.patch<Evaluacion>(`/preguntas/${idPregunta}`, d),
      onSuccess: actualizar,
    }),
    eliminarPregunta: useMutation({
      mutationFn: (idPregunta: number) => http.delete<Evaluacion>(`/preguntas/${idPregunta}`),
      onSuccess: actualizar,
    }),
    publicar: useMutation({
      mutationFn: (idEvaluacion: number) =>
        http.post<Evaluacion>(`/evaluaciones/${idEvaluacion}/publicar`),
      onSuccess: actualizar,
    }),
    cerrar: useMutation({
      mutationFn: (idEvaluacion: number) =>
        http.post<Evaluacion>(`/evaluaciones/${idEvaluacion}/cerrar`),
      onSuccess: actualizar,
    }),
  }
}

export function useRendicion() {
  const qc = useQueryClient()
  // El calendario muestra los intentos usados y el check de enviado.
  const actualizar = () => {
    qc.invalidateQueries({ queryKey: ['intentos'] })
    qc.invalidateQueries({ queryKey: ['agenda'] })
  }
  return {
    iniciar: useMutation({
      mutationFn: (idEvaluacion: number) =>
        http.post<Intento>(`/evaluaciones/${idEvaluacion}/intentos`),
      onSuccess: actualizar,
    }),
    responder: useMutation({
      mutationFn: ({
        idIntento,
        idPregunta,
        ...d
      }: RespuestaInput & { idIntento: number; idPregunta: number }) =>
        http.put(`/intentos/${idIntento}/respuestas/${idPregunta}`, d),
    }),
    entregar: useMutation({
      mutationFn: (idIntento: number) => http.post<Intento>(`/intentos/${idIntento}/entregar`),
      onSuccess: actualizar,
    }),
  }
}

export function useCalificar() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ idRespuesta, ...d }: CalificarRespuestaInput & { idRespuesta: number }) =>
      http.patch<Intento>(`/respuestas/${idRespuesta}/calificacion`, d),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['por-calificar'] })
      qc.invalidateQueries({ queryKey: ['agenda'] })
    },
  })
}
