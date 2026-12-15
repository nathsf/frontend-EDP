import { type PipeTransform } from '@nestjs/common'
import { ErrorApi } from './errores'

/** Parámetro de ruta numérico positivo; si no lo es, 404 (igual que un id inexistente). */
export class IdPipe implements PipeTransform<string, number> {
  transform(valor: string): number {
    const n = Number(valor)
    if (!Number.isInteger(n) || n <= 0 || n > 4_294_967_295) {
      throw new ErrorApi(404, 'NO_ENCONTRADO', 'Recurso no encontrado')
    }
    return n
  }
}
