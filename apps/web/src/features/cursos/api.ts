import type { AsignarDocentesInput, Curso, CursoFormInput, DocenteResumen } from '@escuela/shared'
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { http } from '@/lib/api-client'

export const catalogoQuery = (filtros: { buscar?: string; nivel?: string } = {}) => {
  const qs = new URLSearchParams(
    Object.entries(filtros).filter(([, v]) => !!v) as [string, string][],
  ).toString()
  return queryOptions({
    queryKey: ['cursos', 'catalogo', filtros],
    queryFn: () => http.get<Curso[]>(`/cursos${qs ? `?${qs}` : ''}`),
  })
}
export const cursoPorCodigoQuery = (codigo: string) =>
  queryOptions({
    queryKey: ['cursos', 'codigo', codigo],
    queryFn: () => http.get<Curso>(`/cursos/codigo/${encodeURIComponent(codigo)}`),
  })
export const cursoQuery = (idCurso: number) =>
  queryOptions({
    queryKey: ['cursos', idCurso],
    queryFn: () => http.get<Curso>(`/cursos/${idCurso}`),
  })
export const cursosAdminQuery = queryOptions({
  queryKey: ['cursos', 'admin'],
  queryFn: () => http.get<Curso[]>('/admin/cursos'),
})
export const misCursosDocenteQuery = queryOptions({
  queryKey: ['cursos', 'docente'],
  queryFn: () => http.get<Curso[]>('/mis-cursos-docente'),
})
export const docentesQuery = queryOptions({
  queryKey: ['docentes'],
  queryFn: () => http.get<DocenteResumen[]>('/docentes'),
})

function useInvalidarCursos() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['cursos'] })
}

export function useGuardarCurso(idCurso?: number) {
  const invalidar = useInvalidarCursos()
  return useMutation({
    mutationFn: (datos: CursoFormInput) =>
      idCurso ? http.patch<Curso>(`/cursos/${idCurso}`, datos) : http.post<Curso>('/cursos', datos),
    onSuccess: invalidar,
  })
}
export function useCambiarEstadoCurso() {
  const invalidar = useInvalidarCursos()
  return useMutation({
    mutationFn: ({ idCurso, accion }: { idCurso: number; accion: 'publicar' | 'cancelar' }) =>
      http.post<Curso>(`/cursos/${idCurso}/${accion}`),
    onSuccess: invalidar,
  })
}
export function useAsignarDocentes(idCurso: number) {
  const invalidar = useInvalidarCursos()
  return useMutation({
    mutationFn: (datos: AsignarDocentesInput) =>
      http.put<Curso>(`/cursos/${idCurso}/docentes`, datos),
    onSuccess: invalidar,
  })
}
export function useGuardarPrerrequisitos(idCurso: number) {
  const invalidar = useInvalidarCursos()
  return useMutation({
    mutationFn: (idsCursos: number[]) =>
      http.put<Curso>(`/cursos/${idCurso}/prerrequisitos`, { idsCursos }),
    onSuccess: invalidar,
  })
}
