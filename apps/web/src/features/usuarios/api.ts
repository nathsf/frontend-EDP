import type { CrearUsuarioInput, EstadoUsuario, Usuario } from '@escuela/shared'
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { http } from '@/lib/api-client'

export interface ResumenAdmin {
  usuarios: number
  estudiantes: number
  docentes: number
  cursosPublicados: number
  cursosBorrador: number
  matriculasActivas: number
  certificadosEmitidos: number
  aprobados: number
  desaprobados: number
  porCurso: {
    codigo: string
    nombre: string
    estado: string
    matriculas: number
    capacidad: number
  }[]
}

export const usuariosQuery = (filtros: { buscar?: string; rol?: string } = {}) => {
  const qs = new URLSearchParams(
    Object.entries(filtros).filter(([, v]) => !!v) as [string, string][],
  )
  return queryOptions({
    queryKey: ['usuarios', filtros],
    queryFn: () => http.get<Usuario[]>(`/usuarios?${qs}`),
  })
}
export const resumenAdminQuery = queryOptions({
  queryKey: ['admin', 'resumen'],
  queryFn: () => http.get<ResumenAdmin>('/admin/resumen'),
})

export function useCrearUsuario() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (d: CrearUsuarioInput) => http.post<Usuario>('/usuarios', d),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['usuarios'] })
      qc.invalidateQueries({ queryKey: ['docentes'] })
    },
  })
}
export function useCambiarEstadoUsuario() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ idUsuario, estado }: { idUsuario: number; estado: EstadoUsuario }) =>
      http.patch<Usuario>(`/usuarios/${idUsuario}/estado`, { estado }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['usuarios'] }),
  })
}
