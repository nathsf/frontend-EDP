import { Inject, Injectable } from '@nestjs/common'
import { type ConsultaDocumento, esDniValido, esRucValido } from '@escuela/shared'
import { noEncontrado, validacion } from '../../common/errores'
import { ENTORNO, type Entorno } from '../../config/entorno'
import { consultarReniec, consultarSunat } from './padron-simulado'

/**
 * Consulta de identidad: RENIEC para DNI y SUNAT para RUC. Hoy solo existe el proveedor
 * simulado; el real (proveedor autorizado con token y caché) entra detrás de esta misma clase.
 */
@Injectable()
export class IdentidadService {
  constructor(@Inject(ENTORNO) private readonly env: Entorno) {}

  async consultar(tipoTexto: string, numero: string): Promise<ConsultaDocumento> {
    const tipo = tipoTexto.toUpperCase()
    if (tipo === 'DNI') {
      if (!esDniValido(numero)) throw validacion('El DNI tiene 8 dígitos')
      const r = this.proveedor().reniec(numero)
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
      const r = this.proveedor().sunat(numero)
      if (!r) throw noEncontrado('SUNAT no encontró ese RUC')
      return r
    }
    throw validacion('Solo se consultan DNI (RENIEC) y RUC (SUNAT)')
  }

  private proveedor() {
    switch (this.env.PROVEEDOR_IDENTIDAD) {
      case 'simulado':
        return { reniec: consultarReniec, sunat: consultarSunat }
    }
  }
}
