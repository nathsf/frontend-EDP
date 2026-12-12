import type { Certificado } from '@escuela/shared'
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { http } from '@/lib/api-client'

export const misCertificadosQuery = queryOptions({
  queryKey: ['certificados', 'mios'],
  queryFn: () => http.get<Certificado[]>('/mis-certificados'),
})
export const certificadosAdminQuery = queryOptions({
  queryKey: ['certificados', 'admin'],
  queryFn: () => http.get<Certificado[]>('/certificados'),
})
export const validarCertificadoQuery = (codigo: string) =>
  queryOptions({
    queryKey: ['certificados', 'validar', codigo],
    queryFn: () => http.get<Certificado>(`/certificados/validar/${encodeURIComponent(codigo)}`),
    enabled: !!codigo,
  })

export function useAccionesCertificado() {
  const qc = useQueryClient()
  const invalidar = () => qc.invalidateQueries({ queryKey: ['certificados'] })
  return {
    anular: useMutation({
      mutationFn: (id: number) => http.post<Certificado>(`/certificados/${id}/anular`),
      onSuccess: invalidar,
    }),
    emitir: useMutation({
      mutationFn: (idMatricula: number) =>
        http.post<Certificado>(`/matriculas/${idMatricula}/certificado`),
      onSuccess: invalidar,
    }),
  }
}
