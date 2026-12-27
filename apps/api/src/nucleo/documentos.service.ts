import { Inject, Injectable } from '@nestjs/common'
import { esDniValido, esRucValido } from '@escuela/shared'
import { and, eq, ne } from 'drizzle-orm'
import { ErrorApi, duplicado, validacion } from '../common/errores'
import { DB, type Db, type DbOTx } from '../database/conexion'
import { tiposDocumento, usuarios } from '../database/schema'

/** Reglas de tipo y número de documento (DNI, CE, PAS, PTP, RUC10, RUC20). */
@Injectable()
export class DocumentosService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async validar(
    idTipo: number | null | undefined,
    numero: string | null | undefined,
    excepto?: number,
    db: DbOTx = this.db,
  ) {
    if (!idTipo || !numero) return
    const [tipo] = await db
      .select()
      .from(tiposDocumento)
      .where(eq(tiposDocumento.idTipoDocumento, idTipo))
    if (!tipo) throw new ErrorApi(422, 'REFERENCIA_INVALIDA', 'Tipo de documento no válido')
    if (!tipo.activo) {
      // Quien ya tenía ese tipo puede conservarlo aunque el admin lo haya inhabilitado.
      const [previo] = excepto
        ? await db
            .select({ idTipoDocumento: usuarios.idTipoDocumento })
            .from(usuarios)
            .where(eq(usuarios.idUsuario, excepto))
        : []
      if (previo?.idTipoDocumento !== idTipo) {
        throw validacion(`El tipo de documento ${tipo.codigo} no está habilitado`)
      }
    }
    if (tipo.codigo === 'DNI' && !esDniValido(numero)) throw validacion('El DNI tiene 8 dígitos')
    if (tipo.codigo.startsWith('RUC')) {
      if (!esRucValido(numero)) throw validacion('El RUC no es válido')
      const prefijo = tipo.codigo.slice(3)
      if (!numero.startsWith(prefijo)) throw validacion(`Un ${tipo.codigo} empieza con ${prefijo}`)
    }
    if (numero.length > tipo.longitudMaxima) {
      throw validacion(`El ${tipo.codigo} tiene como máximo ${tipo.longitudMaxima} caracteres`)
    }
    const [otro] = await db
      .select({ id: usuarios.idUsuario })
      .from(usuarios)
      .where(
        and(
          eq(usuarios.idTipoDocumento, idTipo),
          eq(usuarios.numeroDocumento, numero),
          excepto ? ne(usuarios.idUsuario, excepto) : undefined,
        ),
      )
    if (otro) throw duplicado('Ya existe un usuario con ese documento', 'numeroDocumento')
  }
}
