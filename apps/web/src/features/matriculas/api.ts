import type { EstadoMatricula, Matricula } from '@escuela/shared'
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { http } from '@/lib/api-client'

export const misMatriculasQuery = queryOptions({
  queryKey: ['matriculas', 'mias'],
  queryFn: () => http.get<Matricula[]>('/mis-matriculas'),
})
export const matriculasAdminQuery = (filtros: { idCurso?: number; estado?: string } = {}) => {
  const qs = new URLSearchParams()
  if (filtros.idCurso) qs.set('idCurso', String(filtros.idCurso))
  if (filtros.estado) qs.set('estado', filtros.estado)
  return queryOptions({
    queryKey: ['matriculas', 'admin', filtros],
    queryFn: () => http.get<Matricula[]>(`/matriculas?${qs}`),
  })
}
export const matriculasCursoQuery = (idCurso: number) =>
  queryOptions({
    queryKey: ['matriculas', 'curso', idCurso],
    queryFn: () => http.get<Matricula[]>(`/cursos/${idCurso}/matriculas`),
  })
export const progresoQuery = (idMatricula: number) =>
  queryOptions({
    queryKey: ['progreso', idMatricula],
    queryFn: () => http.get<number[]>(`/matriculas/${idMatricula}/progreso`),
  })

export function useMatricularse() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (idCurso: number) => http.post<Matricula>('/matriculas', { idCurso }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['matriculas'] })
      qc.invalidateQueries({ queryKey: ['cursos'] })
      qc.invalidateQueries({ queryKey: ['pagos'] })
    },
  })
}
export function useCambiarEstadoMatricula() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      idMatricula,
      estado,
      codigo,
    }: {
      idMatricula: number
      estado: EstadoMatricula
      codigo?: string
    }) => http.patch<Matricula>(`/matriculas/${idMatricula}/estado`, { estado, codigo }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['matriculas'] }),
  })
}
export function useFinalizarMatricula() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ idMatricula, notaFinal }: { idMatricula: number; notaFinal: number }) =>
      http.patch<Matricula>(`/matriculas/${idMatricula}/finalizar`, { notaFinal }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['matriculas'] })
      qc.invalidateQueries({ queryKey: ['certificados'] })
    },
  })
}
export function useMarcarLeccion(idMatricula: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ idLeccion, completada }: { idLeccion: number; completada: boolean }) =>
      http.put<{ porcentajeAvance: number }>(`/matriculas/${idMatricula}/progreso/${idLeccion}`, {
        completada,
      }),
    onMutate: async ({ idLeccion, completada }) => {
      const key = progresoQuery(idMatricula).queryKey
      await qc.cancelQueries({ queryKey: key })
      const previo = qc.getQueryData(key)
      qc.setQueryData(key, (ids = []) =>
        completada ? [...new Set([...ids, idLeccion])] : ids.filter((x) => x !== idLeccion),
      )
      return { previo }
    },
    onError: (_e, _v, ctx) => qc.setQueryData(progresoQuery(idMatricula).queryKey, ctx?.previo),
    onSettled: () => qc.invalidateQueries({ queryKey: ['matriculas', 'mias'] }),
  })
}

export interface CodigoEnviado {
  enviadoA: string
  expiraEnMinutos: number
  /** Solo lo devuelve el API simulado, para poder probar sin correo real. */
  codigoSimulado?: string
}
export function useSolicitarCodigo() {
  return useMutation({
    mutationFn: (accion: string) => http.post<CodigoEnviado>('/verificaciones', { accion }),
  })
}
