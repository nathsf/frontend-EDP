import { Inject, Injectable, Logger } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import type {
  CambiarPasswordApiInput,
  LoginInput,
  PerfilInput,
  RegistroApiInput,
  RestablecerInput,
  SesionAuth,
  Usuario,
} from '@escuela/shared'
import * as argon2 from 'argon2'
import { and, eq, gt, ne } from 'drizzle-orm'
import type { UsuarioToken } from '../../common/decoradores'
import { ErrorApi, duplicado, validacion } from '../../common/errores'
import { ENTORNO, type Entorno } from '../../config/entorno'
import { DB, type Db } from '../../database/conexion'
import {
  estudiantes,
  tokensRecuperacion,
  tokensRefresco,
  usuarioRoles,
  usuarios,
} from '../../database/schema'
import { CorreoService } from '../../nucleo/correo.service'
import { DocumentosService } from '../../nucleo/documentos.service'
import { NucleoService } from '../../nucleo/nucleo.service'
import { sha256, tokenAleatorio } from './tokens'

export interface SesionEmitida extends SesionAuth {
  refresco: { token: string; expira: Date }
}

@Injectable()
export class AuthService {
  private readonly log = new Logger('Auth')

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENTORNO) private readonly env: Entorno,
    private readonly jwt: JwtService,
    private readonly nucleo: NucleoService,
    private readonly documentos: DocumentosService,
    private readonly correo: CorreoService,
  ) {}

  async login({ correo, password }: LoginInput): Promise<SesionEmitida> {
    const [u] = await this.db
      .select()
      .from(usuarios)
      .where(eq(usuarios.correo, correo.trim().toLowerCase()))
    // Se verifica el hash aunque no exista el usuario para no revelar qué correos existen.
    const ok = await argon2.verify(u?.passwordHash ?? HASH_FICTICIO, password).catch(() => false)
    if (!u || !ok) {
      throw new ErrorApi(401, 'CREDENCIALES_INVALIDAS', 'Correo o contraseña incorrectos')
    }
    if (u.estado !== 'ACTIVO') {
      throw new ErrorApi(
        403,
        'CUENTA_INACTIVA',
        `Tu cuenta está ${u.estado.toLowerCase()}. Comunícate con la escuela.`,
      )
    }
    await this.db
      .update(usuarios)
      .set({ ultimoAcceso: new Date() })
      .where(eq(usuarios.idUsuario, u.idUsuario))
    return this.emitirSesion(u.idUsuario)
  }

  async registro(d: RegistroApiInput): Promise<SesionEmitida> {
    const correo = d.correo.trim().toLowerCase()
    const idUsuario = await this.db.transaction(async (tx) => {
      const [existe] = await tx
        .select({ id: usuarios.idUsuario })
        .from(usuarios)
        .where(eq(usuarios.correo, correo))
      if (existe) throw duplicado('Ya existe una cuenta con ese correo')
      await this.documentos.validar(d.idTipoDocumento, d.numeroDocumento, undefined, tx)
      const [nuevo] = await tx
        .insert(usuarios)
        .values({
          nombres: d.nombres,
          apellidos: d.apellidos,
          correo,
          passwordHash: await argon2.hash(d.password),
          telefono: d.telefono || null,
          idTipoDocumento: d.idTipoDocumento ?? null,
          numeroDocumento: d.numeroDocumento || null,
          razonSocial: d.razonSocial || null,
          ultimoAcceso: new Date(),
        })
        .$returningId()
      const idUsuario = nuevo!.idUsuario
      // Quien se registra desde la web es estudiante: rol y perfil se crean juntos.
      await tx.insert(usuarioRoles).values({ idUsuario, rol: 'ESTUDIANTE' })
      await tx.insert(estudiantes).values({ idUsuario })
      return idUsuario
    })
    return this.emitirSesion(idUsuario)
  }

  async emitirSesion(idUsuario: number): Promise<SesionEmitida> {
    const usuario = await this.nucleo.usuarioPublico(idUsuario)
    return {
      accessToken: await this.tokenAcceso(usuario),
      usuario,
      refresco: await this.crearRefresco(idUsuario),
    }
  }

  private tokenAcceso(u: Usuario) {
    return this.jwt.signAsync(
      { sub: u.idUsuario, roles: u.roles },
      { expiresIn: this.env.JWT_ACCESO_MINUTOS * 60 },
    )
  }

  private async crearRefresco(idUsuario: number) {
    const token = tokenAleatorio()
    const expira = new Date(Date.now() + this.env.REFRESCO_DIAS * 86_400_000)
    await this.db.insert(tokensRefresco).values({ idUsuario, tokenHash: sha256(token), expira })
    return { token, expira }
  }

  /** Rota el token de refresco: el usado queda revocado y se emite uno nuevo. */
  async refrescar(token: string | undefined): Promise<SesionEmitida> {
    const fallo = new ErrorApi(401, 'NO_AUTENTICADO', 'Tu sesión expiró. Inicia sesión de nuevo.')
    if (!token) throw fallo
    const [fila] = await this.db
      .select()
      .from(tokensRefresco)
      .where(eq(tokensRefresco.tokenHash, sha256(token)))
    if (!fila || fila.expira < new Date()) throw fallo
    if (fila.revocado) {
      // Reuso de un token ya rotado: posible robo. Se cierran todas las sesiones del usuario.
      await this.db
        .update(tokensRefresco)
        .set({ revocado: true })
        .where(eq(tokensRefresco.idUsuario, fila.idUsuario))
      throw fallo
    }
    const [u] = await this.db
      .select({ estado: usuarios.estado })
      .from(usuarios)
      .where(eq(usuarios.idUsuario, fila.idUsuario))
    if (u?.estado !== 'ACTIVO') throw fallo
    await this.db
      .update(tokensRefresco)
      .set({ revocado: true })
      .where(eq(tokensRefresco.idToken, fila.idToken))
    return this.emitirSesion(fila.idUsuario)
  }

  async logout(token: string | undefined) {
    if (!token) return
    await this.db
      .update(tokensRefresco)
      .set({ revocado: true })
      .where(eq(tokensRefresco.tokenHash, sha256(token)))
  }

  /** Siempre responde lo mismo, exista o no el correo. */
  async recuperar(correo: string) {
    const [u] = await this.db
      .select()
      .from(usuarios)
      .where(and(eq(usuarios.correo, correo.trim().toLowerCase()), eq(usuarios.estado, 'ACTIVO')))
    if (!u) return
    const token = tokenAleatorio()
    await this.db.insert(tokensRecuperacion).values({
      idUsuario: u.idUsuario,
      tokenHash: sha256(token),
      expira: new Date(Date.now() + 60 * 60_000),
    })
    // No se revela al usuario si el envío falló: la respuesta es la misma siempre.
    await this.correo
      .enviar({
        para: u.correo,
        asunto: 'Restablece tu contraseña',
        texto: `Hola ${u.nombres}: para crear una nueva contraseña entra a ${this.urlFrontend()}/restablecer?token=${token} (vence en 1 hora).`,
      })
      .catch((e: Error) => this.log.error(`No se pudo enviar la recuperación: ${e.message}`))
  }

  async restablecer({ token, password }: RestablecerInput) {
    const [fila] = await this.db
      .select()
      .from(tokensRecuperacion)
      .where(
        and(
          eq(tokensRecuperacion.tokenHash, sha256(token)),
          eq(tokensRecuperacion.usado, false),
          gt(tokensRecuperacion.expira, new Date()),
        ),
      )
    if (!fila) throw validacion('El enlace no es válido o ya venció. Pide uno nuevo.')
    await this.db.transaction(async (tx) => {
      await tx
        .update(tokensRecuperacion)
        .set({ usado: true })
        .where(eq(tokensRecuperacion.idToken, fila.idToken))
      await tx
        .update(usuarios)
        .set({ passwordHash: await argon2.hash(password) })
        .where(eq(usuarios.idUsuario, fila.idUsuario))
      // Cambiar la contraseña cierra las demás sesiones.
      await tx
        .update(tokensRefresco)
        .set({ revocado: true })
        .where(eq(tokensRefresco.idUsuario, fila.idUsuario))
    })
  }

  /**
   * Cambia la contraseña del usuario conectado. Exige la actual y cierra las demás sesiones,
   * pero conserva la del dispositivo desde el que se hizo el cambio.
   */
  async cambiarPassword(
    usr: UsuarioToken,
    { passwordActual, password }: CambiarPasswordApiInput,
    tokenActual: string | undefined,
  ) {
    const [u] = await this.db
      .select({ passwordHash: usuarios.passwordHash })
      .from(usuarios)
      .where(eq(usuarios.idUsuario, usr.idUsuario))
    const ok = u ? await argon2.verify(u.passwordHash, passwordActual).catch(() => false) : false
    if (!ok) throw validacion('La contraseña actual no es correcta')
    await this.db.transaction(async (tx) => {
      await tx
        .update(usuarios)
        .set({ passwordHash: await argon2.hash(password) })
        .where(eq(usuarios.idUsuario, usr.idUsuario))
      await tx
        .update(tokensRefresco)
        .set({ revocado: true })
        .where(
          and(
            eq(tokensRefresco.idUsuario, usr.idUsuario),
            ...(tokenActual ? [ne(tokensRefresco.tokenHash, sha256(tokenActual))] : []),
          ),
        )
    })
  }

  async perfil(usr: UsuarioToken, d: PerfilInput): Promise<Usuario> {
    await this.documentos.validar(d.idTipoDocumento, d.numeroDocumento, usr.idUsuario)
    await this.db
      .update(usuarios)
      .set({
        nombres: d.nombres,
        apellidos: d.apellidos,
        telefono: d.telefono || null,
        idTipoDocumento: d.idTipoDocumento ?? null,
        numeroDocumento: d.numeroDocumento || null,
        razonSocial: d.razonSocial || null,
      })
      .where(eq(usuarios.idUsuario, usr.idUsuario))
    return this.nucleo.usuarioPublico(usr.idUsuario)
  }

  private urlFrontend() {
    return this.env.CORS_ORIGEN.split(',')[0]!.trim()
  }
}

/** Hash argon2 de una clave al azar: iguala el tiempo de respuesta cuando el correo no existe. */
const HASH_FICTICIO =
  '$argon2id$v=19$m=65536,t=3,p=4$PBVxdbO91LbXvNVZ42X6sg$QlylBP2pXDmO9Fx8f17u6neG1vBxNX5/1fhqrwADDWY'
