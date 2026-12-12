import { z } from 'zod'

/**
 * Forma única de error que devuelve el API (sección 8.5 del análisis).
 * El filtro de excepciones del backend traduce los errores de MySQL a estos códigos.
 */
export const CODIGOS_ERROR = [
  'NO_AUTENTICADO',
  'SIN_PERMISO',
  'NO_ENCONTRADO',
  'VALIDACION',
  'DUPLICADO', // 1062
  'REFERENCIA_INVALIDA', // 1452
  'RESTRICCION', // 3819 CHECK
  'REGLA_NEGOCIO', // SIGNAL 45000 de un trigger
  'CUPO_LLENO',
  'PRERREQUISITOS_PENDIENTES',
  'INTENTOS_AGOTADOS',
  'CREDENCIALES_INVALIDAS',
  'CUENTA_INACTIVA',
  'ERROR_INTERNO',
] as const
export type CodigoError = (typeof CODIGOS_ERROR)[number]

export const apiErrorSchema = z.object({
  codigo: z.enum(CODIGOS_ERROR),
  mensaje: z.string(),
  detalles: z.record(z.string(), z.array(z.string())).optional(),
})
export type ApiErrorBody = z.infer<typeof apiErrorSchema>

export const paginaSchema = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    total: z.number().int(),
    pagina: z.number().int(),
    porPagina: z.number().int(),
  })
