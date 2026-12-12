import type { ApiErrorBody } from '@escuela/shared'
import { ApiError } from './api-error'
import { manejarPeticionMock } from '@/mocks/servidor'

export const USAR_MOCK = (import.meta.env.VITE_API_MOCK ?? 'true') !== 'false'
export { ApiError }

const BASE_URL = import.meta.env.VITE_API_URL ?? '/api/v1'

type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

let accessToken: string | null = null
let renovando: Promise<boolean> | null = null
let alExpirarSesion: (() => void) | null = null

export function setAccessToken(token: string | null) {
  accessToken = token
}
export function onSesionExpirada(cb: () => void) {
  alExpirarSesion = cb
}

async function peticionReal(metodo: Metodo, ruta: string, cuerpo?: unknown): Promise<Response> {
  return fetch(`${BASE_URL}${ruta}`, {
    method: metodo,
    credentials: 'include', // token de refresco en cookie httpOnly
    headers: {
      ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
  })
}

async function renovarToken(): Promise<boolean> {
  renovando ??= (async () => {
    try {
      const res = await fetch(`${BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      })
      if (!res.ok) return false
      const data = (await res.json()) as { accessToken: string }
      accessToken = data.accessToken
      return true
    } catch {
      return false
    } finally {
      setTimeout(() => (renovando = null), 0)
    }
  })()
  return renovando
}

async function aError(res: Response): Promise<ApiError> {
  let body: Partial<ApiErrorBody> = {}
  try {
    body = (await res.json()) as ApiErrorBody
  } catch {
    /* sin cuerpo */
  }
  return new ApiError(
    res.status,
    body.codigo ?? (res.status >= 500 ? 'ERROR_INTERNO' : 'VALIDACION'),
    body.mensaje ?? 'Ocurrió un error inesperado. Intenta de nuevo.',
    body.detalles,
  )
}

/**
 * Cliente HTTP único. Agrega el token, lo renueva una vez si expira (401)
 * y convierte la respuesta de error { codigo, mensaje } en ApiError.
 */
export async function api<T>(metodo: Metodo, ruta: string, cuerpo?: unknown): Promise<T> {
  if (USAR_MOCK) {
    return manejarPeticionMock<T>(metodo, ruta, cuerpo, accessToken)
  }
  let res = await peticionReal(metodo, ruta, cuerpo)
  if (res.status === 401 && !ruta.startsWith('/auth/')) {
    if (await renovarToken()) {
      res = await peticionReal(metodo, ruta, cuerpo)
    } else {
      alExpirarSesion?.()
    }
  }
  if (!res.ok) throw await aError(res)
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

export const http = {
  get: <T>(ruta: string) => api<T>('GET', ruta),
  post: <T>(ruta: string, cuerpo?: unknown) => api<T>('POST', ruta, cuerpo ?? {}),
  put: <T>(ruta: string, cuerpo?: unknown) => api<T>('PUT', ruta, cuerpo ?? {}),
  patch: <T>(ruta: string, cuerpo?: unknown) => api<T>('PATCH', ruta, cuerpo ?? {}),
  delete: <T>(ruta: string) => api<T>('DELETE', ruta),
}

export function mensajeDeError(error: unknown): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return 'Ocurrió un error inesperado.'
}
