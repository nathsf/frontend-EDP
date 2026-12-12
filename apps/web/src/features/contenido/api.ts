import type {
  LeccionFormInput,
  Material,
  MaterialFormInput,
  Modulo,
  ModuloFormInput,
} from '@escuela/shared'
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { http } from '@/lib/api-client'

export const modulosQuery = (idCurso: number) =>
  queryOptions({
    queryKey: ['modulos', idCurso],
    queryFn: () => http.get<Modulo[]>(`/cursos/${idCurso}/modulos`),
  })
export const materialesQuery = (idCurso: number) =>
  queryOptions({
    queryKey: ['materiales', idCurso],
    queryFn: () => http.get<Material[]>(`/cursos/${idCurso}/materiales`),
  })

/** Todas las mutaciones del editor devuelven los módulos actualizados. */
export function useEditorContenido(idCurso: number) {
  const qc = useQueryClient()
  const opciones = {
    onSuccess: (modulos: Modulo[]) => qc.setQueryData(modulosQuery(idCurso).queryKey, modulos),
  }
  return {
    crearModulo: useMutation({
      mutationFn: (d: ModuloFormInput) => http.post<Modulo[]>(`/cursos/${idCurso}/modulos`, d),
      ...opciones,
    }),
    editarModulo: useMutation({
      mutationFn: ({ idModulo, ...d }: ModuloFormInput & { idModulo: number }) =>
        http.patch<Modulo[]>(`/modulos/${idModulo}`, d),
      ...opciones,
    }),
    eliminarModulo: useMutation({
      mutationFn: (idModulo: number) => http.delete<Modulo[]>(`/modulos/${idModulo}`),
      ...opciones,
    }),
    ordenarModulos: useMutation({
      mutationFn: (ids: number[]) =>
        http.patch<Modulo[]>(`/cursos/${idCurso}/modulos/orden`, { ids }),
      ...opciones,
    }),
    crearLeccion: useMutation({
      mutationFn: ({ idModulo, ...d }: LeccionFormInput & { idModulo: number }) =>
        http.post<Modulo[]>(`/modulos/${idModulo}/lecciones`, d),
      ...opciones,
    }),
    ordenarLecciones: useMutation({
      mutationFn: ({ idModulo, ids }: { idModulo: number; ids: number[] }) =>
        http.patch<Modulo[]>(`/modulos/${idModulo}/lecciones/orden`, { ids }),
      ...opciones,
    }),
    editarLeccion: useMutation({
      mutationFn: ({ idLeccion, ...d }: LeccionFormInput & { idLeccion: number }) =>
        http.patch<Modulo[]>(`/lecciones/${idLeccion}`, d),
      ...opciones,
    }),
    agregarMaterial: useMutation({
      mutationFn: ({ idLeccion, ...d }: MaterialFormInput & { idLeccion: number }) =>
        http.post<Material>(`/lecciones/${idLeccion}/materiales`, d),
      onSuccess: () => qc.invalidateQueries({ queryKey: materialesQuery(idCurso).queryKey }),
    }),
    eliminarMaterial: useMutation({
      mutationFn: (idMaterial: number) => http.delete(`/materiales/${idMaterial}`),
      onSuccess: () => qc.invalidateQueries({ queryKey: materialesQuery(idCurso).queryKey }),
    }),
    eliminarLeccion: useMutation({
      mutationFn: (idLeccion: number) => http.delete<Modulo[]>(`/lecciones/${idLeccion}`),
      ...opciones,
    }),
  }
}
