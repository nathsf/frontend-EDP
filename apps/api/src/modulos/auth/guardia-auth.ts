import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { JwtService } from '@nestjs/jwt'
import type { Rol } from '@escuela/shared'
import { eq } from 'drizzle-orm'
import type { Request } from 'express'
import { CLAVE_PUBLICO, CLAVE_ROLES, type UsuarioToken } from '../../common/decoradores'
import { ErrorApi, sinPermiso } from '../../common/errores'
import { DB, type Db } from '../../database/conexion'
import { usuarios } from '../../database/schema'
import { NucleoService } from '../../nucleo/nucleo.service'

/**
 * Guardia global: toda ruta exige token salvo las marcadas con @Publico().
 * El estado y los roles se leen de la base en cada petición, así bloquear a un
 * usuario o quitarle un rol surte efecto de inmediato (no al vencer el token).
 */
@Injectable()
export class GuardiaAuth implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    @Inject(DB) private readonly db: Db,
    private readonly nucleo: NucleoService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const objetivos = [ctx.getHandler(), ctx.getClass()]
    const publico = this.reflector.getAllAndOverride<boolean>(CLAVE_PUBLICO, objetivos)
    const req = ctx.switchToHttp().getRequest<Request & { usuario?: UsuarioToken }>()
    const usuario = await this.usuarioDelToken(req).catch((e: unknown) => {
      if (publico) return null
      throw e
    })
    if (usuario) req.usuario = usuario
    if (publico) return true
    if (!usuario) throw new ErrorApi(401, 'NO_AUTENTICADO', 'Inicia sesión para continuar')

    const roles = this.reflector.getAllAndOverride<Rol[] | undefined>(CLAVE_ROLES, objetivos)
    if (roles?.length && !roles.some((r) => usuario.roles.includes(r))) throw sinPermiso()
    return true
  }

  private async usuarioDelToken(req: Request): Promise<UsuarioToken | null> {
    const [tipo, token] = (req.headers.authorization ?? '').split(' ')
    if (tipo !== 'Bearer' || !token) return null
    let idUsuario: number
    try {
      const datos = await this.jwt.verifyAsync<{ sub: number }>(token)
      idUsuario = Number(datos.sub)
    } catch {
      throw new ErrorApi(401, 'NO_AUTENTICADO', 'Tu sesión expiró. Inicia sesión de nuevo.')
    }
    const [u] = await this.db
      .select({ estado: usuarios.estado })
      .from(usuarios)
      .where(eq(usuarios.idUsuario, idUsuario))
    if (u?.estado !== 'ACTIVO') {
      throw new ErrorApi(401, 'NO_AUTENTICADO', 'Tu cuenta no está activa')
    }
    return { idUsuario, roles: await this.nucleo.rolesDe(idUsuario) }
  }
}
