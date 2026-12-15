import { Inject, Injectable, Logger } from '@nestjs/common'
import { type ConsultaDocumento, esDniValido, esRucValido } from '@escuela/shared'
import { and, eq } from 'drizzle-orm'
import { ErrorApi, noEncontrado, validacion } from '../../common/errores'
import { ENTORNO, type Entorno } from '../../config/entorno'
import { DB, type Db } from '../../database/conexion'
import { consultasIdentidad } from '../../database/schema'
import {
  ProveedorApiPeru,
  ProveedorNoDisponible,
  type ProveedorIdentidad,
  ProveedorSimulado,
} from './proveedores'

/** Consultas nuevas (que gastan cuota) permitidas por IP en una hora. */
const LIMITE_POR_HORA = 15

export const PROVEEDOR_IDENTIDAD = Symbol('PROVEEDOR_IDENTIDAD')

export function crearProveedor(env: Entorno): ProveedorIdentidad {
  const usarApiPeru =
    env.PROVEEDOR_IDENTIDAD === 'apiperu' ||
    (env.PROVEEDOR_IDENTIDAD === 'auto' && !!env.APIPERU_TOKEN)
  return usarApiPeru
    ? new ProveedorApiPeru(env.APIPERU_TOKEN!, env.APIPERU_URL)
    : new ProveedorSimulado()
}

/**
 * Consulta de identidad: RENIEC para DNI y SUNAT para RUC, a través del proveedor
 * configurado. Las respuestas se guardan en la base (consultas_identidad) para no
 * gastar cuota en documentos ya consultados.
 */
@Injectable()
export class IdentidadService {
  private readonly log = new Logger('Identidad')
  private readonly usoPorIp = new Map<string, number[]>()

  constructor(
    @Inject(ENTORNO) private readonly env: Entorno,
    @Inject(DB) private readonly db: Db,
    @Inject(PROVEEDOR_IDENTIDAD) private readonly proveedor: ProveedorIdentidad,
  ) {
    this.log.log(`Proveedor de DNI/RUC: ${proveedor.nombre}`)
  }

  async consultar(tipoTexto: string, numero: string, ip = '?'): Promise<ConsultaDocumento> {
    const tipo = tipoTexto.toUpperCase()
    if (tipo === 'DNI') {
      if (!esDniValido(numero)) throw validacion('El DNI tiene 8 dígitos')
      const r = await this.conCache('DNI', numero, ip)
      if (!r) throw noEncontrado('RENIEC no encontró ese DNI')
      return r
    }
    if (tipo === 'RUC10' || tipo === 'RUC20') {
      if (!esRucValido(numero)) {
        throw validacion('El RUC no es válido (revisa el dígito verificador)')
      }
      if (!numero.startsWith(tipo.slice(3))) {
        throw validacion(`Un ${tipo} empieza con ${tipo.slice(3)}`)
      }
      const r = await this.conCache('RUC', numero, ip)
      if (!r) throw noEncontrado('SUNAT no encontró ese RUC')
      // RUC10: el titular es la persona del DNI que lleva dentro (posiciones 3 a 10).
      if (tipo === 'RUC10' && !r.nombres) {
        const persona = await this.conCache('DNI', numero.slice(2, 10), ip).catch(() => null)
        if (persona) return { ...r, nombres: persona.nombres, apellidos: persona.apellidos }
      }
      return r
    }
    throw validacion('Solo se consultan DNI (RENIEC) y RUC (SUNAT)')
  }

  private async conCache(
    tipo: 'DNI' | 'RUC',
    numero: string,
    ip: string,
  ): Promise<ConsultaDocumento | null> {
    const simulado = this.proveedor.nombre === 'simulado'
    if (!simulado) {
      const [guardada] = await this.db
        .select()
        .from(consultasIdentidad)
        .where(and(eq(consultasIdentidad.tipo, tipo), eq(consultasIdentidad.numero, numero)))
      const vigencia = this.env.IDENTIDAD_CACHE_DIAS * 86_400_000
      if (guardada && Date.now() - guardada.fechaConsulta.getTime() < vigencia) {
        return guardada.respuesta as ConsultaDocumento
      }
      this.controlarUso(ip)
    }
    let r: ConsultaDocumento | null
    try {
      r = tipo === 'DNI' ? await this.proveedor.dni(numero) : await this.proveedor.ruc(numero)
    } catch (e) {
      if (!(e instanceof ProveedorNoDisponible)) throw e
      this.log.warn(e.message)
      throw new ErrorApi(
        503,
        'ERROR_INTERNO',
        `No pudimos consultar ${tipo === 'DNI' ? 'RENIEC' : 'SUNAT'} en este momento. Completa los datos a mano o inténtalo más tarde.`,
      )
    }
    if (r && !simulado) {
      const valores = { proveedor: this.proveedor.nombre, respuesta: r, fechaConsulta: new Date() }
      await this.db
        .insert(consultasIdentidad)
        .values({ tipo, numero, ...valores })
        .onDuplicateKeyUpdate({ set: valores })
    }
    return r
  }

  /** La consulta es pública (registro): se limita por IP para que nadie agote la cuota. */
  private controlarUso(ip: string) {
    const hace1h = Date.now() - 3_600_000
    const usos = (this.usoPorIp.get(ip) ?? []).filter((t) => t > hace1h)
    if (usos.length >= LIMITE_POR_HORA) {
      throw new ErrorApi(
        429,
        'VALIDACION',
        'Hiciste muchas consultas seguidas. Espera un momento o completa los datos a mano.',
      )
    }
    usos.push(Date.now())
    this.usoPorIp.set(ip, usos)
    if (this.usoPorIp.size > 5000) this.usoPorIp.clear()
  }
}
