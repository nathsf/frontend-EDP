import type { Rol, Usuario } from '@escuela/shared'

/** Página de inicio de cada rol después de iniciar sesión. */
export const INICIO_POR_ROL: Record<Rol, string> = {
  ADMIN: '/admin',
  DOCENTE: '/docente',
  ESTUDIANTE: '/estudiante',
}

/** Si alguien tiene varios roles, se prioriza el de más permisos. */
const PRIORIDAD: Rol[] = ['ADMIN', 'DOCENTE', 'ESTUDIANTE']

export function rolPrincipal(usuario: Pick<Usuario, 'roles'>): Rol {
  return PRIORIDAD.find((r) => usuario.roles.includes(r)) ?? 'ESTUDIANTE'
}

export function inicioDe(usuario: Pick<Usuario, 'roles'>): string {
  return INICIO_POR_ROL[rolPrincipal(usuario)]
}

export function tieneRol(usuario: Pick<Usuario, 'roles'> | null | undefined, rol: Rol): boolean {
  return !!usuario?.roles.includes(rol)
}
