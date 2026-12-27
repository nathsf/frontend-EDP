import type { CodigoError } from '@escuela/shared'

/** Error de dominio: el filtro global lo convierte en `{ codigo, mensaje }` con su estado HTTP. */
export class ErrorApi extends Error {
  constructor(
    public readonly status: number,
    public readonly codigo: CodigoError,
    mensaje: string,
    public readonly detalles?: Record<string, string[]>,
  ) {
    super(mensaje)
    this.name = 'ErrorApi'
  }
}

export const noEncontrado = (mensaje: string) => new ErrorApi(404, 'NO_ENCONTRADO', mensaje)
export const sinPermiso = (mensaje = 'No tienes permiso para esta acción') =>
  new ErrorApi(403, 'SIN_PERMISO', mensaje)
export const reglaNegocio = (mensaje: string) => new ErrorApi(409, 'REGLA_NEGOCIO', mensaje)
/** `campo`: el dato repetido, para que el formulario sepa cuál corregir. */
export const duplicado = (mensaje: string, campo?: string) =>
  new ErrorApi(409, 'DUPLICADO', mensaje, campo ? { [campo]: [mensaje] } : undefined)
export const validacion = (mensaje: string) => new ErrorApi(422, 'VALIDACION', mensaje)

/** Traduce los errores de MySQL (sección 8.5 del análisis) a errores del API. */
export function desdeErrorMysql(error: unknown): ErrorApi | null {
  const e = buscarErrorMysql(error)
  if (!e) return null
  switch (e.errno) {
    case 1062:
      return new ErrorApi(409, 'DUPLICADO', 'Ya existe un registro con esos datos')
    case 1451:
      return new ErrorApi(409, 'REGLA_NEGOCIO', 'El registro está en uso y no se puede eliminar')
    case 1452:
      return new ErrorApi(
        422,
        'REFERENCIA_INVALIDA',
        'Se hace referencia a un registro que no existe',
      )
    case 3819:
      return new ErrorApi(422, 'RESTRICCION', 'Los datos no cumplen una restricción de la base')
    case 1644:
      return desdeSignal(e)
    default:
      return null
  }
}

/** SQLSTATE que usan los procedimientos almacenados al rechazar una regla (SIGNAL). */
const POR_SQLSTATE: Record<string, [status: number, codigo: CodigoError]> = {
  '45404': [404, 'NO_ENCONTRADO'],
  '45409': [409, 'DUPLICADO'],
  '45001': [409, 'CUPO_LLENO'],
  '45002': [409, 'PRERREQUISITOS_PENDIENTES'],
  '45003': [409, 'INTENTOS_AGOTADOS'],
}
function desdeSignal(e: ErrorMysql) {
  const [status, codigo] = POR_SQLSTATE[e.sqlState ?? ''] ?? [409, 'REGLA_NEGOCIO']
  return new ErrorApi(status, codigo, e.sqlMessage ?? 'Regla de negocio')
}

interface ErrorMysql {
  errno: number
  sqlState?: string
  sqlMessage?: string
}
function buscarErrorMysql(error: unknown, profundidad = 0): ErrorMysql | null {
  if (!error || typeof error !== 'object' || profundidad > 3) return null
  const e = error as { errno?: unknown; sqlMessage?: string; cause?: unknown }
  if (typeof e.errno === 'number' && 'sqlMessage' in e) return e as ErrorMysql
  return buscarErrorMysql(e.cause, profundidad + 1)
}
