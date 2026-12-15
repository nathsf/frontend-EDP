import { Inject, Injectable } from '@nestjs/common'
import { randomInt, timingSafeEqual } from 'node:crypto'
import { and, desc, eq, sql } from 'drizzle-orm'
import { validacion } from '../common/errores'
import { ENTORNO, type Entorno } from '../config/entorno'
import { DB, type Db, type DbOTx } from '../database/conexion'
import { codigosVerificacion, usuarios } from '../database/schema'
import { sha256 } from '../modulos/auth/tokens'
import { CorreoService } from './correo.service'

const MINUTOS_VIGENCIA = 10
const MAX_FALLOS = 5

export function enmascararCorreo(correo: string) {
  const [u = '', d = ''] = correo.split('@')
  return `${u.slice(0, 2)}${'•'.repeat(Math.max(1, u.length - 2))}@${d}`
}

/** Códigos de 6 dígitos al correo del admin para acciones sensibles (suspender, retirar). */
@Injectable()
export class VerificacionesService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENTORNO) private readonly env: Entorno,
    private readonly correo: CorreoService,
  ) {}

  async enviar(idUsuario: number, accion: string) {
    const [u] = await this.db.select().from(usuarios).where(eq(usuarios.idUsuario, idUsuario))
    const codigo = String(randomInt(100000, 1_000_000))
    await this.db.transaction(async (tx) => {
      // Un código nuevo invalida los anteriores.
      await tx
        .update(codigosVerificacion)
        .set({ usado: true })
        .where(
          and(eq(codigosVerificacion.idUsuario, idUsuario), eq(codigosVerificacion.usado, false)),
        )
      await tx.insert(codigosVerificacion).values({
        idUsuario,
        codigoHash: sha256(codigo),
        accion: accion.slice(0, 50),
        expira: new Date(Date.now() + MINUTOS_VIGENCIA * 60_000),
      })
    })
    await this.correo.enviar({
      para: u!.correo,
      asunto: 'Código de verificación',
      texto: `Tu código es ${codigo}. Vence en ${MINUTOS_VIGENCIA} minutos.`,
    })
    return {
      enviadoA: enmascararCorreo(u!.correo),
      expiraEnMinutos: MINUTOS_VIGENCIA,
      // Solo en desarrollo, como el API simulado, para poder probar sin correo.
      ...(this.env.EXPONER_CODIGOS ? { codigoSimulado: codigo } : {}),
    }
  }

  /** Valida y gasta el código vigente. Tras 5 fallos el código deja de servir. */
  async consumir(idUsuario: number, codigo: string | undefined, db: DbOTx = this.db) {
    const [c] = await db
      .select()
      .from(codigosVerificacion)
      .where(
        and(eq(codigosVerificacion.idUsuario, idUsuario), eq(codigosVerificacion.usado, false)),
      )
      .orderBy(desc(codigosVerificacion.idCodigo))
      .limit(1)
    const incorrecto = validacion('El código de verificación no es correcto')
    if (!codigo || !c) throw incorrecto
    if (c.expira < new Date()) throw validacion('El código venció. Pide uno nuevo.')
    const ok = timingSafeEqual(Buffer.from(c.codigoHash), Buffer.from(sha256(codigo)))
    if (!ok) {
      // Fuera de la transacción del llamador: el fallo debe contar aunque esta se revierta.
      await this.db
        .update(codigosVerificacion)
        .set({
          intentosFallidos: sql`${codigosVerificacion.intentosFallidos} + 1`,
          usado: c.intentosFallidos + 1 >= MAX_FALLOS,
        })
        .where(eq(codigosVerificacion.idCodigo, c.idCodigo))
      throw incorrecto
    }
    await db
      .update(codigosVerificacion)
      .set({ usado: true })
      .where(eq(codigosVerificacion.idCodigo, c.idCodigo))
  }
}
