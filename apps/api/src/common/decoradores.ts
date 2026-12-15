import { type ExecutionContext, SetMetadata, createParamDecorator } from '@nestjs/common'
import type { Rol } from '@escuela/shared'
import type { Request } from 'express'

export interface UsuarioToken {
  idUsuario: number
  roles: Rol[]
}

export const CLAVE_PUBLICO = 'publico'
export const CLAVE_ROLES = 'roles'

/** Ruta sin token. */
export const Publico = () => SetMetadata(CLAVE_PUBLICO, true)
/** Exige al menos uno de los roles (además de estar autenticado). */
export const Roles = (...roles: Rol[]) => SetMetadata(CLAVE_ROLES, roles)

export const UsuarioActual = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): UsuarioToken =>
    ctx.switchToHttp().getRequest<Request & { usuario: UsuarioToken }>().usuario,
)
