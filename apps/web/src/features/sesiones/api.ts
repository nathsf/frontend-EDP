import type {
  Asistencia,
  AsistenciaSesion,
  EstadoAsistencia,
  EventoAgenda,
  EstadoSesion,
  FiltroAsistencias,
  GrabacionFormInput,
  GuardarAsistenciasInput,
  RegistroAsistencia,
  Sesion,
  SesionFormInput,
} from '@escuela/shared'
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { http } from '@/lib/api-client'

export const sesionesCursoQuery = (idCurso: number) =>
  queryOptions({
    queryKey: ['sesiones', 'curso', idCurso],
    queryFn: () => http.get<Sesion[]>(`/cursos/${idCurso}/sesiones`),
  })
export const misSesionesQuery = queryOptions({
  queryKey: ['sesiones', 'mias'],
  queryFn: () => http.get<(Sesion & { curso: string })[]>('/mis-sesiones'),
})
/** Clases y evaluaciones del usuario entre dos días (AAAA-MM-DD, hora de Lima). */
export const agendaQuery = (desde: string, hasta: string) =>
  queryOptions({
    queryKey: ['agenda', desde, hasta],
    queryFn: () => http.get<EventoAgenda[]>(`/mi-agenda?desde=${desde}&hasta=${hasta}`),
    refetchInterval: 60_000,
  })
export const asistenciasQuery = (idSesion: number) =>
  queryOptions({
    queryKey: ['asistencias', idSesion],
    queryFn: () => http.get<Asistencia[]>(`/sesiones/${idSesion}/asistencias`),
  })
export const registroAsistenciaQuery = (idCurso: number) =>
  queryOptions({
    queryKey: ['asistencias', 'curso', idCurso],
    queryFn: () => http.get<RegistroAsistencia>(`/cursos/${idCurso}/asistencias`),
  })
export const asistenciasAdminQuery = (filtro: FiltroAsistencias) => {
  const qs = new URLSearchParams()
  if (filtro.idCurso) qs.set('idCurso', String(filtro.idCurso))
  if (filtro.idDocente) qs.set('idDocente', String(filtro.idDocente))
  return queryOptions({
    queryKey: ['asistencias', 'admin', filtro.idCurso ?? null, filtro.idDocente ?? null],
    queryFn: () => http.get<AsistenciaSesion[]>(`/admin/asistencias?${qs}`),
  })
}
export const misAsistenciasQuery = (idCurso: number) =>
  queryOptions({
    queryKey: ['asistencias', 'mias', idCurso],
    queryFn: () =>
      http.get<{ idSesion: number; estado: EstadoAsistencia }[]>(`/mis-asistencias/${idCurso}`),
  })

export function useSesionesDocente(idCurso: number) {
  const qc = useQueryClient()
  const invalidar = () => qc.invalidateQueries({ queryKey: ['sesiones'] })
  return {
    crear: useMutation({
      mutationFn: (d: SesionFormInput) => http.post<Sesion>(`/cursos/${idCurso}/sesiones`, d),
      onSuccess: invalidar,
    }),
    cambiarEstado: useMutation({
      mutationFn: ({ idSesion, estado }: { idSesion: number; estado: EstadoSesion }) =>
        http.patch<Sesion>(`/sesiones/${idSesion}/estado`, { estado }),
      onSuccess: () => {
        invalidar()
        qc.invalidateQueries({ queryKey: ['asistencias'] })
      },
    }),
    guardarGrabacion: useMutation({
      mutationFn: ({ idSesion, ...d }: GrabacionFormInput & { idSesion: number }) =>
        http.patch<Sesion>(`/sesiones/${idSesion}/grabacion`, d),
      onSuccess: invalidar,
    }),
    guardarAsistencia: useMutation({
      mutationFn: ({ idSesion, asistencias }: GuardarAsistenciasInput & { idSesion: number }) =>
        http.put(`/sesiones/${idSesion}/asistencias`, { asistencias }),
      onSuccess: () => qc.invalidateQueries({ queryKey: ['asistencias'] }),
    }),
  }
}
