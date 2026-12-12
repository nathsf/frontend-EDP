import type { SesionAuth, Usuario } from '@escuela/shared'
import { useSyncExternalStore } from 'react'
import { USAR_MOCK, http, onSesionExpirada, setAccessToken } from '@/lib/api-client'

/**
 * Estado de sesión. El token de acceso vive solo en memoria; el de refresco,
 * en una cookie httpOnly que maneja el API. Con el API simulado se guarda
 * el token en localStorage para no perder la sesión al recargar.
 */
const CLAVE_MOCK = 'escuela-digital-token'

let usuario: Usuario | null = null
const oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach((f) => f())

export const sesion = {
  get usuario() {
    return usuario
  },
  suscribir(f: () => void) {
    oyentes.add(f)
    return () => oyentes.delete(f)
  },
  iniciar(datos: SesionAuth) {
    setAccessToken(datos.accessToken)
    if (USAR_MOCK) localStorage.setItem(CLAVE_MOCK, datos.accessToken)
    usuario = datos.usuario
    avisar()
  },
  actualizarUsuario(u: Usuario) {
    usuario = u
    avisar()
  },
  async cerrar() {
    try {
      await http.post('/auth/logout')
    } catch {
      /* igual cerramos localmente */
    }
    this.limpiar()
  },
  limpiar() {
    setAccessToken(null)
    if (USAR_MOCK) localStorage.removeItem(CLAVE_MOCK)
    usuario = null
    avisar()
  },
  /** Restaura la sesión al abrir la app. */
  async restaurar() {
    try {
      if (USAR_MOCK) {
        const token = localStorage.getItem(CLAVE_MOCK)
        if (!token) return
        setAccessToken(token)
      } else {
        const { accessToken } = await http.post<{ accessToken: string }>('/auth/refresh')
        setAccessToken(accessToken)
      }
      usuario = await http.get<Usuario>('/auth/yo')
    } catch {
      this.limpiar()
    }
  },
}

onSesionExpirada(() => sesion.limpiar())

export function useUsuario() {
  return useSyncExternalStore(sesion.suscribir, () => usuario)
}
