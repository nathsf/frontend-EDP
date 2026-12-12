import type { Rol } from '@escuela/shared'
import { type ParsedLocation, redirect } from '@tanstack/react-router'
import { sesion } from '@/features/auth/sesion'
import { inicioDe } from './permisos'

/** beforeLoad para layouts protegidos: exige sesión y el rol indicado. */
export function exigirRol(rol: Rol) {
  return ({ location }: { location: ParsedLocation }) => {
    const usuario = sesion.usuario
    if (!usuario) {
      throw redirect({ to: '/login', search: { redirect: location.href } })
    }
    if (!usuario.roles.includes(rol)) {
      throw redirect({ to: inicioDe(usuario) })
    }
    return { usuario }
  }
}

/** beforeLoad para login y registro: si ya hay sesión, ir al panel. */
export function soloInvitados() {
  const usuario = sesion.usuario
  if (usuario) throw redirect({ to: inicioDe(usuario) })
}
