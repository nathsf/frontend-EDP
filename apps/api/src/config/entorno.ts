import { z } from 'zod'

/** Variables de entorno validadas al arrancar. Si falta algo, el API no inicia. */
const esquema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(3000),
  DATABASE_URL: z.string().startsWith('mysql://'),
  CORS_ORIGEN: z.string().default('http://localhost:5173'),
  JWT_SECRETO: z.string().min(32, 'JWT_SECRETO debe tener al menos 32 caracteres'),
  JWT_ACCESO_MINUTOS: z.coerce.number().int().positive().default(15),
  REFRESCO_DIAS: z.coerce.number().int().positive().default(7),
  EXPONER_CODIGOS: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  PROVEEDOR_IDENTIDAD: z.enum(['simulado']).default('simulado'),
})
export type Entorno = z.infer<typeof esquema>

export function cargarArchivoEnv() {
  try {
    process.loadEnvFile()
  } catch {
    /* sin .env: se usan las variables del sistema */
  }
}

export function leerEntorno(fuente: NodeJS.ProcessEnv = process.env): Entorno {
  const r = esquema.safeParse(fuente)
  if (!r.success) {
    const detalle = r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n  ')
    throw new Error(`Configuración inválida:\n  ${detalle}`)
  }
  const env = r.data
  if (env.NODE_ENV === 'production' && env.EXPONER_CODIGOS) {
    throw new Error('EXPONER_CODIGOS no puede estar activo en producción')
  }
  return env
}

export const ENTORNO = Symbol('ENTORNO')
