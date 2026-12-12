import type { CodigoError } from '@escuela/shared'

export class ApiError extends Error {
  constructor(
    public status: number,
    public codigo: CodigoError,
    mensaje: string,
    public detalles?: Record<string, string[]>,
  ) {
    super(mensaje)
    this.name = 'ApiError'
  }
}
