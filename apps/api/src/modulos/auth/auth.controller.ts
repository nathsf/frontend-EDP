import { Body, Controller, Get, HttpCode, Patch, Post, Req, Res } from '@nestjs/common'
import {
  cambiarPasswordApiSchema,
  loginSchema,
  perfilSchema,
  recuperarSchema,
  registroApiSchema,
  restablecerSchema,
  type CambiarPasswordApiInput,
  type LoginInput,
  type PerfilInput,
  type RecuperarInput,
  type RegistroApiInput,
  type RestablecerInput,
} from '@escuela/shared'
import type { CookieOptions, Request, Response } from 'express'
import { Inject } from '@nestjs/common'
import { Publico, UsuarioActual, type UsuarioToken } from '../../common/decoradores'
import { cuerpo } from '../../common/zod.pipe'
import { ENTORNO, type Entorno } from '../../config/entorno'
import { NucleoService } from '../../nucleo/nucleo.service'
import { AuthService, type SesionEmitida } from './auth.service'
import { COOKIE_REFRESCO } from './tokens'

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly nucleo: NucleoService,
    @Inject(ENTORNO) private readonly env: Entorno,
  ) {}

  @Publico()
  @Post('login')
  @HttpCode(200)
  async login(@Body(cuerpo(loginSchema)) d: LoginInput, @Res({ passthrough: true }) res: Response) {
    return this.responder(await this.auth.login(d), res)
  }

  @Publico()
  @Post('registro')
  async registro(
    @Body(cuerpo(registroApiSchema)) d: RegistroApiInput,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.responder(await this.auth.registro(d), res)
  }

  /** Lee el token de refresco de la cookie httpOnly y devuelve un token de acceso nuevo. */
  @Publico()
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    try {
      const sesion = await this.auth.refrescar(req.cookies?.[COOKIE_REFRESCO])
      return { accessToken: this.responder(sesion, res).accessToken }
    } catch (e) {
      res.clearCookie(COOKIE_REFRESCO, this.opcionesCookie())
      throw e
    }
  }

  @Publico()
  @Post('logout')
  @HttpCode(200)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(req.cookies?.[COOKIE_REFRESCO])
    res.clearCookie(COOKIE_REFRESCO, this.opcionesCookie())
    return { ok: true }
  }

  @Publico()
  @Post('recuperar')
  @HttpCode(200)
  async recuperar(@Body(cuerpo(recuperarSchema)) d: RecuperarInput) {
    await this.auth.recuperar(d.correo)
    return { ok: true }
  }

  @Publico()
  @Post('restablecer')
  @HttpCode(200)
  async restablecer(@Body(cuerpo(restablecerSchema)) d: RestablecerInput) {
    await this.auth.restablecer(d)
    return { ok: true }
  }

  @Get('yo')
  yo(@UsuarioActual() usr: UsuarioToken) {
    return this.nucleo.usuarioPublico(usr.idUsuario)
  }

  @Patch('perfil')
  perfil(@UsuarioActual() usr: UsuarioToken, @Body(cuerpo(perfilSchema)) d: PerfilInput) {
    return this.auth.perfil(usr, d)
  }

  @Post('cambiar-password')
  @HttpCode(200)
  async cambiarPassword(
    @UsuarioActual() usr: UsuarioToken,
    @Body(cuerpo(cambiarPasswordApiSchema)) d: CambiarPasswordApiInput,
    @Req() req: Request,
  ) {
    await this.auth.cambiarPassword(usr, d, req.cookies?.[COOKIE_REFRESCO])
    return { ok: true }
  }

  private responder({ refresco, ...sesion }: SesionEmitida, res: Response) {
    res.cookie(COOKIE_REFRESCO, refresco.token, {
      ...this.opcionesCookie(),
      expires: refresco.expira,
    })
    return sesion
  }

  private opcionesCookie(): CookieOptions {
    return {
      httpOnly: true,
      secure: this.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/api/v1/auth',
    }
  }
}
