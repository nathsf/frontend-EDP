import type { ConsultaDocumento } from '@escuela/shared'
import { consultarReniec, consultarSunat } from './padron-simulado'

/** Fuente de datos de RENIEC (DNI) y SUNAT (RUC). `null` = el documento no existe. */
export interface ProveedorIdentidad {
  readonly nombre: string
  dni(numero: string): Promise<ConsultaDocumento | null>
  ruc(numero: string): Promise<ConsultaDocumento | null>
}

/** El servicio externo falló (caído, token inválido, cuota agotada…). */
export class ProveedorNoDisponible extends Error {
  constructor(
    mensaje: string,
    readonly status?: number,
  ) {
    super(mensaje)
    this.name = 'ProveedorNoDisponible'
  }
}

export class ProveedorSimulado implements ProveedorIdentidad {
  readonly nombre = 'simulado'
  async dni(numero: string) {
    return consultarReniec(numero)
  }
  async ruc(numero: string) {
    return consultarSunat(numero)
  }
}

/** "JOSE PEDRO" → "Jose Pedro" (respeta tildes y Ñ). */
export function nombrePropio(texto: string | null | undefined): string | null {
  const t = texto?.trim()
  if (!t) return null
  return t
    .toLocaleLowerCase('es-PE')
    .replace(
      /(^|[\s'-])(\p{L})/gu,
      (_, sep: string, letra: string) => sep + letra.toLocaleUpperCase('es-PE'),
    )
}

interface RespuestaApiPeru<T> {
  success?: boolean
  message?: string
  data?: T
}
interface DatosDni {
  numero?: string
  nombres?: string
  apellido_paterno?: string
  apellido_materno?: string
}
interface DatosRuc {
  ruc?: string
  nombre_o_razon_social?: string
  estado?: string
  condicion?: string
}

/**
 * https://apiperu.pe — POST {APIPERU_URL}/dni { dni } y /ruc { ruc }, con
 * `Authorization: Bearer <token>`. Contrato tomado de docs.apiperu.pe/openapi.json.
 */
export class ProveedorApiPeru implements ProveedorIdentidad {
  readonly nombre = 'apiperu'

  constructor(
    private readonly token: string,
    private readonly url = 'https://api.apiperu.pe',
    private readonly fetchFn: typeof fetch = fetch,
    private readonly timeoutMs = 8000,
  ) {}

  async dni(numero: string): Promise<ConsultaDocumento | null> {
    const d = await this.pedir<DatosDni>('dni', { dni: numero })
    if (!d) return null
    const apellidos = [d.apellido_paterno, d.apellido_materno].filter(Boolean).join(' ')
    return {
      fuente: 'RENIEC',
      numero: d.numero ?? numero,
      nombres: nombrePropio(d.nombres),
      apellidos: nombrePropio(apellidos),
      razonSocial: null,
      estado: null,
      condicion: null,
    }
  }

  async ruc(numero: string): Promise<ConsultaDocumento | null> {
    const d = await this.pedir<DatosRuc>('ruc', { ruc: numero })
    if (!d) return null
    return {
      fuente: 'SUNAT',
      numero: d.ruc ?? numero,
      nombres: null,
      apellidos: null,
      razonSocial: d.nombre_o_razon_social?.trim() || null,
      estado: d.estado?.trim() || null,
      condicion: d.condicion?.trim() || null,
    }
  }

  private async pedir<T>(ruta: 'dni' | 'ruc', cuerpo: Record<string, string>): Promise<T | null> {
    let res: Response
    try {
      res = await this.fetchFn(`${this.url.replace(/\/$/, '')}/${ruta}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.token}`,
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(cuerpo),
        signal: AbortSignal.timeout(this.timeoutMs),
      })
    } catch (e) {
      throw new ProveedorNoDisponible(`apiperu.pe no respondió: ${(e as Error).message}`)
    }
    const body = (await res.json().catch(() => ({}))) as RespuestaApiPeru<T>
    if (res.ok && body.success !== false && body.data) return body.data
    // apiperu responde 404 tanto si el documento no existe como si el token es inválido;
    // solo el mensaje "No se encontró …" significa que el documento no existe.
    if (/no se encontr/i.test(body.message ?? '')) return null
    throw new ProveedorNoDisponible(
      `apiperu.pe respondió ${res.status}: ${body.message ?? 'sin mensaje'}`,
      res.status,
    )
  }
}
