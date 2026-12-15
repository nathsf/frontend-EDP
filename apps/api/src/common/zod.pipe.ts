import { type PipeTransform } from '@nestjs/common'
import type { z } from 'zod'
import { ErrorApi } from './errores'

/** Valida el cuerpo con un esquema Zod (los mismos de @escuela/shared que usa el frontend). */
export class ZodPipe<T extends z.ZodType> implements PipeTransform<unknown, z.infer<T>> {
  constructor(private readonly esquema: T) {}

  transform(valor: unknown): z.infer<T> {
    const r = this.esquema.safeParse(valor ?? {})
    if (r.success) return r.data
    const detalles: Record<string, string[]> = {}
    for (const issue of r.error.issues) {
      const campo = issue.path.join('.') || '_'
      ;(detalles[campo] ??= []).push(issue.message)
    }
    const primero = r.error.issues[0]
    const mensaje = primero
      ? `${primero.path.length ? `${primero.path.join('.')}: ` : ''}${primero.message}`
      : 'Datos no válidos'
    throw new ErrorApi(422, 'VALIDACION', mensaje, detalles)
  }
}

/** Atajo: `@Body(cuerpo(esquema)) datos`. */
export const cuerpo = <T extends z.ZodType>(esquema: T) => new ZodPipe(esquema)
