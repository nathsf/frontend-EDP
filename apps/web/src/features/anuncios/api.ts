import type { Anuncio, AnuncioFormInput } from '@escuela/shared'
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { http } from '@/lib/api-client'

export const anunciosQuery = (idCurso: number) =>
  queryOptions({
    queryKey: ['anuncios', idCurso],
    queryFn: () => http.get<Anuncio[]>(`/cursos/${idCurso}/anuncios`),
  })

export function useCrearAnuncio(idCurso: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (d: AnuncioFormInput) => http.post<Anuncio>(`/cursos/${idCurso}/anuncios`, d),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['anuncios', idCurso] }),
  })
}
