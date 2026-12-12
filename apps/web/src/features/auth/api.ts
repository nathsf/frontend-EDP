import type {
  LoginInput,
  PerfilInput,
  RegistroInput,
  SesionAuth,
  TipoDocumento,
  Usuario,
} from '@escuela/shared'
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { http } from '@/lib/api-client'
import { sesion } from './sesion'

export const tiposDocumentoQuery = queryOptions({
  queryKey: ['tipos-documento'],
  queryFn: () => http.get<TipoDocumento[]>('/tipos-documento'),
  staleTime: Infinity,
})

export function useLogin() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (datos: LoginInput) => http.post<SesionAuth>('/auth/login', datos),
    onSuccess: (datos) => {
      qc.clear()
      sesion.iniciar(datos)
    },
  })
}

export function useRegistro() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ confirmarPassword: _c, ...datos }: RegistroInput) =>
      http.post<SesionAuth>('/auth/registro', datos),
    onSuccess: (datos) => {
      qc.clear()
      sesion.iniciar(datos)
    },
  })
}

export function useRecuperar() {
  return useMutation({
    mutationFn: (datos: { correo: string }) => http.post('/auth/recuperar', datos),
  })
}

export function useActualizarPerfil() {
  return useMutation({
    mutationFn: (datos: PerfilInput) => http.patch<Usuario>('/auth/perfil', datos),
    onSuccess: (u) => sesion.actualizarUsuario(u),
  })
}
