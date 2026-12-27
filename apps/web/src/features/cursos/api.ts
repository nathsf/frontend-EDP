import type {
  AsignarDocentesInput,
  Curso,
  CursoCatalogo,
  CursoFormInput,
  DocenteResumen,
  Programa,
  ProgramaFormInput,
} from '@escuela/shared'
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { http } from '@/lib/api-client'

export const catalogoQuery = (
  filtros: { buscar?: string; nivel?: string; modalidad?: string; programa?: number } = {},
) => {
  const qs = new URLSearchParams(
    Object.entries(filtros)
      .filter(([, v]) => v !== undefined && v !== '')
      .map(([k, v]) => [k, String(v)]),
  ).toString()
  return queryOptions({
    queryKey: ['cursos', 'catalogo', filtros],
    queryFn: () => http.get<CursoCatalogo[]>(`/cursos${qs ? `?${qs}` : ''}`),
  })
}
export const cursoPorCodigoQuery = (codigo: string) =>
  queryOptions({
    queryKey: ['cursos', 'codigo', codigo],
    queryFn: () => http.get<CursoCatalogo>(`/cursos/codigo/${encodeURIComponent(codigo)}`),
  })
/** Curso de las áreas privadas. Al estudiante el API no le envía las cifras de cupos. */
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

export interface EstudianteResumen {
  idEstudiante: number
  nombreCompleto: string
  correo: string
  numeroDocumento: string | null
}
export interface ResultadoMatriculaMasiva {
  idEstudiante: number
  estudiante: string
  ok: boolean
  mensaje: string
}

export const programasQuery = queryOptions({
  queryKey: ['programas', 'publico'],
  queryFn: () => http.get<Programa[]>('/programas'),
})
export const programasAdminQuery = queryOptions({
  queryKey: ['programas', 'admin'],
  queryFn: () => http.get<Programa[]>('/admin/programas'),
})
export const estudiantesQuery = (buscar = '') =>
  queryOptions({
    queryKey: ['estudiantes', buscar],
    queryFn: () =>
      http.get<EstudianteResumen[]>(`/estudiantes?buscar=${encodeURIComponent(buscar)}`),
  })

export function useProgramas() {
  const qc = useQueryClient()
  const invalidar = () => {
    qc.invalidateQueries({ queryKey: ['programas'] })
    qc.invalidateQueries({ queryKey: ['cursos'] })
  }
  return {
    crear: useMutation({
      mutationFn: (d: ProgramaFormInput) => http.post<Programa>('/programas', d),
      onSuccess: invalidar,
    }),
    editar: useMutation({
      mutationFn: ({ idPrograma, ...d }: ProgramaFormInput & { idPrograma: number }) =>
        http.patch<Programa>(`/programas/${idPrograma}`, d),
      onSuccess: invalidar,
    }),
    eliminar: useMutation({
      mutationFn: (idPrograma: number) => http.delete(`/programas/${idPrograma}`),
      onSuccess: invalidar,
    }),
  }
}

export function useMatricularEstudiantes() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ idCurso, idsEstudiantes }: { idCurso: number; idsEstudiantes: number[] }) =>
      http.post<ResultadoMatriculaMasiva[]>(`/cursos/${idCurso}/matriculas`, { idsEstudiantes }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['matriculas'] })
      qc.invalidateQueries({ queryKey: ['cursos'] })
      qc.invalidateQueries({ queryKey: ['pagos'] })
    },
  })
}
